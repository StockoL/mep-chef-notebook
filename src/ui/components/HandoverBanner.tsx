import { useEffect, useState } from 'preact/hooks';
import { getHandover, onHandoverChange, unlockThisCopy } from '../../data/handover';
import { paths } from '../router';
import { showMessage } from './UndoBar';

/**
 * Shown on every screen while this copy has been handed to another device
 * (DECISION 71): when it moved, how to take it back, and a way out.
 */
export function HandoverBanner() {
  const [handover, setHandover] = useState(getHandover);
  useEffect(() => onHandoverChange(() => setHandover(getHandover())), []);
  if (!handover) return null;

  const when = new Date(handover.movedAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  function useAnyway() {
    // Unlocking without importing makes two live copies: the one time to confirm (UX rule 3).
    if (!confirm('Use this copy anyway? Anything changed on the other device won’t come back here, and the two copies will drift apart.')) return;
    unlockThisCopy();
    showMessage('This copy is live again.');
  }

  return (
    <div class="handover-banner" role="status">
      <p>
        <strong>Read-only.</strong> Your notebook moved to another device on {when}. To bring it back, move it from there and{' '}
        <a href={paths.settings}>import it here</a>.
      </p>
      <button class="button" type="button" data-variant="ghost" onClick={useAnyway}>
        Use this copy anyway
      </button>
    </div>
  );
}
