import { useState } from 'react';
import { LoaderCircle, Plus, Scissors } from 'lucide-react';
import type { AddMemoryInput } from '@elsewhere/contracts';
import { MicButton, StudioModal } from '../studio-ui';

type Draft = { memory: AddMemoryInput; include: boolean };

/** Write or dictate everything at once; it is split into memories the user reviews before anything is saved. */
export function QuickCapture({
  splitting,
  adding,
  onSplit,
  onAdd,
  onClose,
}: {
  splitting: boolean;
  adding: boolean;
  onSplit: (text: string) => Promise<AddMemoryInput[]>;
  onAdd: (memories: AddMemoryInput[]) => Promise<void>;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const chosen = drafts?.filter((draft) => draft.include) ?? [];

  async function split() {
    const result = await onSplit(text.trim()).catch(() => null);
    if (result) setDrafts(result.map((memory) => ({ memory, include: true })));
  }

  function update(index: number, change: { include?: boolean; title?: string }) {
    setDrafts(
      (current) =>
        current?.map((draft, position) =>
          position === index
            ? { include: change.include ?? draft.include, memory: change.title === undefined ? draft.memory : { ...draft.memory, title: change.title } }
            : draft,
        ) ?? null,
    );
  }

  return (
    <StudioModal title={drafts ? 'Check the memories' : 'Tell it all at once'} eyebrow="Quick capture">
      {drafts ? (
        <div className="space-y-4">
          <p className="text-sm leading-6 text-[var(--haze-soft)]">
            Each card is one memory, in your own words. Fix a title, untick anything you do not want, then add them to the timeline.
          </p>
          {drafts.map((draft, index) => (
            <article key={index} className={`rounded-2xl border p-4 ${draft.include ? 'border-[var(--haze-line)] bg-[var(--haze-card)]' : 'border-[var(--haze-line)] opacity-50'}`}>
              <div className="flex items-center gap-3">
                <input type="checkbox" className="size-4 accent-[var(--haze-accent)]" checked={draft.include} onChange={(event) => update(index, { include: event.target.checked })} aria-label={`Include ${draft.memory.title}`} />
                <input className="studio-input !py-2 font-serif text-base" value={draft.memory.title} maxLength={140} onChange={(event) => update(index, { title: event.target.value })} aria-label="Memory title" />
              </div>
              <p className="mt-3 whitespace-pre-line pl-7 text-sm leading-6 text-[var(--haze-soft)]">{draft.memory.sourceText}</p>
              {[draft.memory.location, draft.memory.timeLabel, draft.memory.occurredOn, draft.memory.people.join(', ')].some(Boolean) ? (
                <p className="mt-2 pl-7 text-xs text-[var(--haze-soft)]">{[draft.memory.location, draft.memory.timeLabel, draft.memory.occurredOn, draft.memory.people.join(', ')].filter(Boolean).join(' · ')}</p>
              ) : null}
            </article>
          ))}
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => setDrafts(null)} className="studio-button">Back to the text</button>
            <button
              type="button"
              disabled={adding || !chosen.length || chosen.some((draft) => draft.memory.title.trim().length < 2)}
              onClick={() => void onAdd(chosen.map((draft) => ({ ...draft.memory, title: draft.memory.title.trim() }))).catch(() => undefined)}
              className="studio-button studio-button-gold"
            >
              {adding ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />}
              {adding ? 'Adding…' : `Add ${chosen.length} ${chosen.length === 1 ? 'memory' : 'memories'}`}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm leading-6 text-[var(--haze-soft)]">
            Write or say everything that comes to mind, in any order and in your own words. It will be split into separate memories for you to check. Nothing is saved until you add them.
          </p>
          <textarea
            className="studio-input min-h-64 resize-y font-serif text-lg leading-7"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={20_000}
            placeholder="That summer we drove to the coast. The car broke down outside town…"
            aria-label="Everything you remember"
          />
          <MicButton value={text} onChange={setText} />
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={onClose} className="studio-button">Cancel</button>
            <button type="button" disabled={splitting || text.trim().length < 3} onClick={() => void split()} className="studio-button studio-button-gold">
              {splitting ? <LoaderCircle size={15} className="animate-spin" /> : <Scissors size={15} />}
              {splitting ? 'Splitting into memories…' : 'Split into memories'}
            </button>
          </div>
        </div>
      )}
    </StudioModal>
  );
}
