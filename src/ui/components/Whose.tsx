import { getMedia } from '../../data/notes';
import type { Id, WorkplaceMark } from '../../data/types';
import { setMediaWorkplace } from '../../data/workplace';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { trackSave } from '../saveStatus';
import { Segmented } from './Controls';

type WhoseChoice = 'unknown' | 'mine' | 'workplace';
const toChoice = (mark: WorkplaceMark): WhoseChoice => (mark === null ? 'unknown' : mark ? 'workplace' : 'mine');
const toMark = (choice: WhoseChoice): WorkplaceMark => (choice === 'unknown' ? null : choice === 'workplace');

/**
 * "Whose is it? Not known / Mine / The kitchen's" (DECISION 76). Never asked
 * at capture; changed whenever the chef likes. "Not known" is a proper
 * answer and is kept back from anything leaving the device, like workplace
 * material. `note` replaces the usual hint (e.g. when something else keeps
 * it restricted).
 */
export function WhoseControl({ mark, onChange, label = 'Whose is it?', note }: { mark: WorkplaceMark; onChange: (mark: WorkplaceMark) => void; label?: string; note?: string }) {
  return (
    <div class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
      <p class="label">{label}</p>
      <Segmented<WhoseChoice>
        label={label}
        choices={[
          { value: 'unknown', label: 'Not known' },
          { value: 'mine', label: 'Mine' },
          { value: 'workplace', label: 'The kitchen’s' },
        ]}
        value={toChoice(mark)}
        onChange={(choice) => onChange(toMark(choice))}
      />
      <p class="field__hint">
        {note ??
          (mark === false
            ? 'Marking it yours doesn’t change who owns what’s in it.'
            : 'Kept on this device and in your own backups; not shared until you say it’s yours.')}
      </p>
    </div>
  );
}

/** The same control for a photo or video on a technique or a dish (edit mode). */
export function MediaWhose({ mediaId, restrictedBy }: { mediaId: Id; restrictedBy?: string }) {
  const media = useLiveQuery(() => getMedia(mediaId), [mediaId]);
  if (!media) return null;
  return (
    <WhoseControl
      label="Whose is this photo?"
      mark={media.workplace}
      onChange={(mark) => void trackSave(setMediaWorkplace(mediaId, mark).then(() => undefined))}
      note={restrictedBy && media.workplace === false ? restrictedBy : undefined}
    />
  );
}
