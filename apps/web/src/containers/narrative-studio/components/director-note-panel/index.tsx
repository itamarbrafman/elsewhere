import { useState, type FormEvent } from 'react';
import { LoaderCircle, Send, Sparkles, X } from 'lucide-react';
import { type DirectorNote, type MemoryAlbum } from '@elsewhere/contracts';

export function DirectorNotePanel({
  album,
  note,
  directing,
  answering,
  dismissing,
  onDirect,
  onAnswer,
  onDismiss,
}: {
  album: MemoryAlbum;
  note: DirectorNote | null;
  directing: boolean;
  answering: boolean;
  dismissing: boolean;
  onDirect: () => void;
  onAnswer: (noteId: string, response: string) => void;
  onDismiss: (noteId: string) => void;
}) {
  const [response, setResponse] = useState('');
  const answeredNotes = album.directorNotes
    .filter((item) => item.status === 'answered' && item.response)
    .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt));
  const busy = directing || answering || dismissing;

  function relatedMemoryTitles(item: DirectorNote) {
    return item.relatedMemoryIds
      .map((id) => album.memories.find((memory) => memory.id === id)?.title)
      .filter((title): title is string => Boolean(title));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!note || response.trim().length < 2) return;
    onAnswer(note.id, response.trim());
  }

  return (
    <section
      className="mt-8 rounded-[2rem] border border-amber-100/12 bg-[linear-gradient(135deg,rgba(251,191,36,.07),rgba(17,21,29,.86)_42%)] p-6 md:p-8"
      aria-labelledby="director-note-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="max-w-2xl">
          <p className="eyebrow flex items-center gap-2"><Sparkles size={13} />Director’s note</p>
          <h2 id="director-note-heading" className="mt-3 font-serif text-2xl text-white/92">
            One detail the current cut may be missing
          </h2>
          <p className="mt-3 text-sm leading-6 text-white/42">
            The director reads the ordered timeline and asks one focused question. Your answer becomes source material for the next screenplay build; it does not reorder or replace any memory.
          </p>
        </div>
        <div className="text-right">
          <button
            type="button"
            onClick={onDirect}
            disabled={busy}
            className="studio-button"
            aria-describedby="director-review-help"
          >
            {directing ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />}
            {directing ? 'Reviewing timeline…' : note ? 'Review again' : 'Review timeline'}
          </button>
          <p id="director-review-help" className="mt-2 max-w-56 text-[0.67rem] leading-4 text-white/27">
            {note ? 'Reviewing again replaces this unanswered note. Saved answers remain.' : 'Looks for one narrative gap in the current order.'}
          </p>
        </div>
      </div>

      {note ? (
        <form onSubmit={submit} className="mt-7 rounded-3xl border border-white/9 bg-black/15 p-5 md:p-6">
          {note.observation ? (
            <div className="mb-5 border-l border-amber-100/20 pl-4">
              <p className="text-[0.65rem] uppercase tracking-[0.14em] text-amber-50/35">What the director noticed</p>
              <p className="mt-2 text-sm leading-6 text-white/50">{note.observation}</p>
            </div>
          ) : null}

          <p className="font-serif text-xl leading-8 text-white/90 md:text-2xl">{note.question}</p>
          {note.whyItMatters ? (
            <p className="mt-3 text-sm leading-6 text-white/38">
              <span className="text-white/55">Why it helps:</span> {note.whyItMatters}
            </p>
          ) : null}
          {relatedMemoryTitles(note).length ? (
            <div className="mt-4 flex flex-wrap gap-2" aria-label="Related memories">
              {relatedMemoryTitles(note).map((title) => (
                <span key={title} className="rounded-full border border-white/8 bg-white/[0.03] px-3 py-1 text-xs text-white/38">
                  {title}
                </span>
              ))}
            </div>
          ) : null}

          <label htmlFor={`director-answer-${note.id}`} className="mt-6 block text-xs uppercase tracking-[0.12em] text-white/38">
            Add what you remember
          </label>
          <textarea
            id={`director-answer-${note.id}`}
            className="studio-input mt-2 min-h-28 resize-y font-serif text-lg leading-7"
            value={response}
            onChange={(event) => setResponse(event.target.value)}
            disabled={busy}
            maxLength={2_000}
            placeholder="Stay with what you know. It is fine to say that you do not remember."
          />
          <div className="mt-4 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => onDismiss(note.id)}
              disabled={busy}
              className="studio-button"
            >
              {dismissing ? <LoaderCircle size={15} className="animate-spin" /> : <X size={15} />}
              {dismissing ? 'Dismissing…' : 'Dismiss'}
            </button>
            <button
              type="submit"
              disabled={busy || response.trim().length < 2}
              className="studio-button studio-button-gold"
            >
              {answering ? <LoaderCircle size={15} className="animate-spin" /> : <Send size={15} />}
              {answering ? 'Adding source detail…' : 'Add as source detail'}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-7 rounded-3xl border border-dashed border-white/10 bg-black/10 px-5 py-7 text-center">
          <p className="font-serif text-lg text-white/70">No open question</p>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-white/35">
            You can build from the timeline now, or ask the director to look for one missing image, transition, or piece of context.
          </p>
        </div>
      )}

      {answeredNotes.length ? (
        <div className="mt-7 border-t border-white/8 pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-serif text-lg text-white/78">Source clarifications</h3>
            <p className="text-xs text-white/30">{answeredNotes.length} included in the next screenplay build</p>
          </div>
          <div className="mt-4 space-y-3">
            {answeredNotes.map((answeredNote) => {
              const titles = relatedMemoryTitles(answeredNote);
              return (
                <article key={answeredNote.id} className="rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                  <p className="text-xs leading-5 text-white/35">{answeredNote.question}</p>
                  <p className="mt-2 whitespace-pre-line font-serif text-base leading-6 text-white/68">{answeredNote.response}</p>
                  {titles.length ? <p className="mt-3 text-[0.68rem] uppercase tracking-[0.1em] text-white/24">Attached to {titles.join(' · ')}</p> : null}
                </article>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
