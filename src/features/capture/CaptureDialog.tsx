/**
 * Capture: the central action (D104), reachable from every screen. In S0 it
 * opens and says what it will do; capturing itself arrives in S3. A native
 * <dialog>: Escape closes it, focus returns to the Capture button, and nothing
 * the chef has written is ever discarded by Escape (there's nothing to lose yet).
 */

import { useEffect, useRef } from 'preact/hooks';

export function CaptureDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} class="modal capture-dialog" aria-labelledby="capture-heading" onClose={onClose}>
      <div class="flow">
        <h2 id="capture-heading">Capture</h2>
        <p>Capture will keep whatever you meet on shift: a photo, a voice note, a few typed words. Each stays as you captured it until you sort it.</p>
        <p class="text-muted">Capturing arrives in a later stage of the rebuild.</p>
        <div class="cluster">
          <button type="button" class="button" onClick={onClose} autofocus>
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}
