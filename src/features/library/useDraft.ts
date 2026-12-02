/**
 * The editor's hold on a formulation's draft (S2; GUS §45, §94). The content
 * being edited lives here; it's written to the draft (never adopted):
 * - shortly after each change (a pause of 400 ms);
 * - at once when the page is hidden or left (switching app, locking the phone,
 *   closing the tab) and when the editor is left in the app;
 * - one save at a time, in order, so a slow save never overtakes a later one.
 * The draft is created on the first change: opening the editor to look writes
 * nothing. The status is one of the states the chef can tell apart (§94):
 * unchanged (nothing to save), saving, saved (a draft, not adopted), failed
 * (kept on screen, not saved), gone (adopted or discarded elsewhere).
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { notebook } from '../../app/notebook';
import { beginDraft, DraftError, saveDraft } from '../../data/drafts';
import type { FormulationContent, RevisionYield } from '../../domain/culinary/types';

export type SaveStatus = 'unchanged' | 'saving' | 'saved' | 'failed' | 'gone';

export interface Working {
  content: FormulationContent;
  yield: RevisionYield | null;
}

export function useDraft(formulationId: string, initial: Working, options: { baseRevisionId: string | null; hasDraft: boolean }) {
  const [working, setWorking] = useState<Working>(initial);
  const [status, setStatus] = useState<SaveStatus>(options.hasDraft ? 'saved' : 'unchanged');
  const [error, setError] = useState<string | null>(null);
  /** The newest content, for changes made between renders (several quick edits). */
  const latest = useRef<Working>(initial);
  const hasDraft = useRef(options.hasDraft);
  const base = useRef(options.baseRevisionId);
  const pending = useRef<Working | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<number | undefined>(undefined);

  const flush = (): Promise<void> => {
    window.clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return chain.current;
    pending.current = null;
    chain.current = chain.current.then(async () => {
      try {
        if (!hasDraft.current) {
          await beginDraft(notebook, formulationId, base.current, next.content, next.yield);
          hasDraft.current = true;
        }
        await saveDraft(notebook, formulationId, next);
        setError(null);
        if (!pending.current) setStatus('saved');
      } catch (e) {
        // Keep the unsaved content so the next attempt has it.
        pending.current ??= next;
        if (e instanceof DraftError && e.reason === 'no-draft') setStatus('gone');
        else {
          setStatus('failed');
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    });
    return chain.current;
  };

  /** A change: shown at once, saved after a pause. */
  const update = (next: Working) => {
    latest.current = next;
    pending.current = next;
    setWorking(next);
    setStatus('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 400);
  };

  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    const leaving = () => void flush();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', leaving);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', leaving);
      void flush();
    };
  }, [formulationId]);

  /** After an explicit discard, undo or adoption: the editor starts over from `next`. */
  const reset = (next: Working, draft: { exists: boolean; baseRevisionId: string | null }) => {
    window.clearTimeout(timer.current);
    pending.current = null;
    latest.current = next;
    hasDraft.current = draft.exists;
    base.current = draft.baseRevisionId;
    setWorking(next);
    setStatus(draft.exists ? 'saved' : 'unchanged');
    setError(null);
  };

  /** The draft went (adopted or discarded elsewhere): keep what's on screen as a new draft on `baseRevisionId`. */
  const restart = (baseRevisionId: string | null) => {
    hasDraft.current = false;
    base.current = baseRevisionId;
    pending.current = latest.current;
    setStatus('saving');
    void flush();
  };

  /** Throws away what hasn't been saved yet (only before an explicit discard). */
  const forget = () => {
    window.clearTimeout(timer.current);
    pending.current = null;
  };

  return { working, latest, status, error, update, flush, reset, restart, forget, retry: () => void flush() };
}
