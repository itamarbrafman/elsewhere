import { useState, type FormEvent } from 'react';
import type { MemoryNotebook, NotebookLine, UpdateNotebookPersonInput } from '@elsewhere/contracts';
import type { NotebookLineAction } from '@/services/album-service';

const CERTAINTY_LABEL: Record<NotebookLine['certainty'], string> = {
  remembered: 'remembered',
  hazy: 'hazy, you were not sure',
  imagined: 'imagined, added to connect things',
};

const DISSOLVE_MS = 900;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function NotebookPage({
  notebook,
  behind,
  pending,
  telling,
  rewriting,
  onLine,
  onAnswerNotQuite,
  onPerson,
  onTellStory,
  onRewrite,
  onKeepRemembering,
}: {
  notebook: MemoryNotebook;
  behind: boolean;
  pending: boolean;
  telling: boolean;
  rewriting: boolean;
  onLine: (lineId: string, action: NotebookLineAction) => Promise<unknown>;
  onAnswerNotQuite: (lineId: string, response: string) => Promise<unknown>;
  onPerson: (input: UpdateNotebookPersonInput) => Promise<unknown>;
  onTellStory: () => void;
  onRewrite: () => void;
  onKeepRemembering: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [dissolving, setDissolving] = useState<string | null>(null);

  async function remove(lineId: string) {
    setDissolving(lineId);
    await new Promise((resolve) => setTimeout(resolve, prefersReducedMotion() ? 300 : DISSOLVE_MS));
    await onLine(lineId, 'remove').finally(() => setDissolving(null));
    setSelected(null);
  }

  return (
    <article className="mx-auto max-w-2xl px-5 pb-24 pt-10 md:pt-16">
      <h1 className="haze-in text-center font-serif text-4xl leading-tight md:text-6xl">{notebook.title}</h1>
      <PeopleStrip people={notebook.people} pending={pending} onPerson={onPerson} />

      {behind ? (
        <p className="haze-in mt-8 text-center text-sm text-[var(--haze-soft)]">
          You have remembered more since this was written.{' '}
          <button className="haze-link" onClick={onRewrite} disabled={rewriting}>{rewriting ? 'Writing it again…' : 'Write it again'}</button>
        </p>
      ) : null}

      <div className="mt-12 space-y-9">
        {notebook.moments.map((moment, index) => (
          <section key={moment.id} className="haze-in space-y-2" style={{ animationDelay: `${index * 180}ms` }} aria-label={`Moment ${index + 1}`}>
            {moment.lines.map((line) => (
              <NotebookLineView
                key={line.id}
                line={line}
                selected={selected === line.id}
                dissolving={dissolving === line.id}
                openQuestion={notebook.openQuestion?.lineId === line.id ? notebook.openQuestion.question : null}
                pending={pending}
                onSelect={() => setSelected(selected === line.id ? null : line.id)}
                onNotQuite={() => void onLine(line.id, 'not-quite').catch(() => undefined)}
                onRemove={() => void remove(line.id).catch(() => undefined)}
                onTrue={() => void onLine(line.id, 'true').then(() => setSelected(null)).catch(() => undefined)}
                onAnswer={(response) => onAnswerNotQuite(line.id, response).then(() => setSelected(null))}
              />
            ))}
          </section>
        ))}
      </div>

      <div className="mt-16 flex flex-col items-center gap-4">
        <button className="haze-button" onClick={onTellStory} disabled={telling || pending}>
          {telling ? 'Finding the words…' : 'Tell me the story'}
        </button>
        <button className="haze-link text-sm" onClick={onKeepRemembering}>Keep remembering</button>
      </div>
    </article>
  );
}

function NotebookLineView({
  line,
  selected,
  dissolving,
  openQuestion,
  pending,
  onSelect,
  onNotQuite,
  onRemove,
  onTrue,
  onAnswer,
}: {
  line: NotebookLine;
  selected: boolean;
  dissolving: boolean;
  openQuestion: string | null;
  pending: boolean;
  onSelect: () => void;
  onNotQuite: () => void;
  onRemove: () => void;
  onTrue: () => void;
  onAnswer: (response: string) => Promise<unknown>;
}) {
  const [answer, setAnswer] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    if (answer.trim().length < 2) return;
    void onAnswer(answer.trim()).then(() => setAnswer('')).catch(() => undefined);
  }

  return (
    <div className={dissolving ? 'nb-dissolving' : undefined}>
      <button
        type="button"
        onClick={onSelect}
        aria-expanded={selected}
        className={`nb-line nb-${line.certainty} ${line.review ? 'nb-reviewed' : ''} ${selected ? 'nb-selected' : ''}`}
      >
        {line.text}
        {' '}
        <span className="sr-only">({CERTAINTY_LABEL[line.certainty]})</span>
      </button>

      {selected && !openQuestion ? (
        <div className="haze-in mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Change this line">
          <button className="haze-chip" onClick={onNotQuite} disabled={pending}>Not quite</button>
          <button className="haze-chip" onClick={onRemove} disabled={pending}>Remove</button>
          {line.certainty === 'imagined' ? <button className="haze-chip haze-chip-quiet" onClick={onTrue} disabled={pending}>That&rsquo;s true</button> : null}
        </div>
      ) : null}

      {openQuestion ? (
        <form className="haze-in mt-3 border-l border-[var(--haze-accent)]/40 pl-4" onSubmit={submit}>
          <label className="block font-serif text-lg italic text-[var(--haze-soft)]" htmlFor={`answer-${line.id}`}>{openQuestion}</label>
          <textarea
            id={`answer-${line.id}`}
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            rows={2}
            className="haze-input mt-2"
            autoFocus
          />
          <button className="haze-chip mt-2" disabled={pending || answer.trim().length < 2}>{pending ? 'Keeping it…' : 'That’s it'}</button>
        </form>
      ) : null}
    </div>
  );
}

function PeopleStrip({ people, pending, onPerson }: { people: string[]; pending: boolean; onPerson: (input: UpdateNotebookPersonInput) => Promise<unknown> }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  if (!people.length) return null;

  function rename(event: FormEvent) {
    event.preventDefault();
    if (!editing || !name.trim() || name.trim() === editing) return;
    void onPerson({ action: 'rename', name: editing, to: name.trim() }).then(() => setEditing(null)).catch(() => undefined);
  }

  return (
    <div className="mt-5 text-center">
      <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs uppercase tracking-[0.2em] text-[var(--haze-soft)]">
        {people.map((person) => (
          <button
            key={person}
            className={`haze-name ${editing === person ? 'underline' : ''}`}
            onClick={() => {
              setEditing(editing === person ? null : person);
              setName(person);
            }}
            aria-expanded={editing === person}
          >
            {person}
          </button>
        ))}
      </p>
      {editing ? (
        <form className="haze-in mt-3 flex flex-wrap items-center justify-center gap-2" onSubmit={rename}>
          <label className="sr-only" htmlFor="person-name">Their name</label>
          <input id="person-name" value={name} onChange={(event) => setName(event.target.value)} className="haze-input !w-44 !py-1.5 text-center" />
          <button className="haze-chip" disabled={pending}>Fix</button>
          <button
            type="button"
            className="haze-chip"
            disabled={pending}
            onClick={() => void onPerson({ action: 'remove', name: editing }).then(() => setEditing(null)).catch(() => undefined)}
          >
            Remove
          </button>
        </form>
      ) : null}
    </div>
  );
}
