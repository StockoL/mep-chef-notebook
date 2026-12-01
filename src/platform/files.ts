/**
 * Saving files the chef keeps (backups, exports). On the desk, where the File
 * System Access API exists, a backup streams straight to disk; elsewhere (iOS)
 * it's collected into a Blob and handed to the browser as a download.
 * A started download isn't proof a backup exists (§8.6): verification re-reads it.
 */

export type ChunkWriter = { write: (chunk: Uint8Array) => Promise<void>; close: () => Promise<void>; abort: () => Promise<void> };

interface SaveFilePickerWindow {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{ createWritable: () => Promise<WritableStreamLike> }>;
}
interface WritableStreamLike {
  write: (data: Uint8Array) => Promise<void>;
  close: () => Promise<void>;
  abort: () => Promise<void>;
}

/** True where a file can be streamed to disk (desktop Chromium). */
export function canStreamToFile(): boolean {
  return typeof window !== 'undefined' && typeof (window as SaveFilePickerWindow).showSaveFilePicker === 'function';
}

/**
 * Asks where to save and returns a writer that streams there, or null if the
 * chef cancelled. Only call when canStreamToFile().
 */
export async function chooseFileToStream(suggestedName: string): Promise<ChunkWriter | null> {
  const picker = (window as SaveFilePickerWindow).showSaveFilePicker;
  if (!picker) return null;
  try {
    const handle = await picker({ suggestedName, types: [{ description: 'Gus backup', accept: { 'application/zip': ['.zip'] } }] });
    const writable = await handle.createWritable();
    return { write: (chunk) => writable.write(chunk), close: () => writable.close(), abort: () => writable.abort() };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
}

/** Hands a Blob to the browser as a download. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to start reading it before the URL is released.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
