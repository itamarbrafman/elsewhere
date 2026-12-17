import { useState, type FormEvent } from 'react';
import { Clapperboard } from 'lucide-react';
import { Field, StudioModal } from '../studio-ui';

/** Asked before a screenplay is written: an optional note on how this cut should feel, then the go-ahead. */
export function WriteScreenplayDialog({
  again,
  memoryCount,
  pending,
  error,
  onClose,
  onWrite,
}: {
  again: boolean;
  memoryCount: number;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onWrite: (directorIntent: string) => void;
}) {
  const [intent, setIntent] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault();
    onWrite(intent.trim());
  }
  return (
    <StudioModal title={again ? 'Write the screenplay again' : 'Write the screenplay'} eyebrow="Screenplay">
      <form onSubmit={submit} className="space-y-5">
        <p className="text-sm leading-6 text-[var(--haze-soft)]">
          It will be told from your {memoryCount} memories, in their timeline order.{again ? ' The current screenplay stays as an earlier cut.' : ''}
        </p>
        <Field label="How should it feel? (optional)">
          <textarea
            className="studio-input resize-y text-sm leading-6"
            rows={2}
            maxLength={1_000}
            value={intent}
            onChange={(event) => setIntent(event.target.value)}
            placeholder="For example: let it start as a comedy and end in quiet."
            aria-label="Director intention"
          />
        </Field>
        <p className="text-xs leading-5 text-[var(--haze-soft)]">This shapes tone and framing only. It never adds events that are not in your memories.</p>
        {error ? <p role="alert" className="haze-alert">{error}</p> : null}
        <div className="flex justify-center gap-3">
          <button type="button" onClick={onClose} className="studio-button">Cancel</button>
          <button disabled={pending} className="studio-button studio-button-gold">
            <Clapperboard size={15} />
            {pending ? 'Writing the screenplay…' : 'Write it'}
          </button>
        </div>
      </form>
    </StudioModal>
  );
}
