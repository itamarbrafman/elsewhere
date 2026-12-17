import { useState, type FormEvent } from 'react';
import { Clapperboard, LoaderCircle, MessageSquareText, Sparkles } from 'lucide-react';
import { isAlbumQuestion, type DirectorNote, type MemoryAlbum } from '@elsewhere/contracts';
import { MemoryPhoto, MicButton, PhotoPicker } from '../studio-ui';
import { Breadcrumbs } from '@/components/common/breadcrumbs';
import { SunriseTitle } from '@/components/common/sunrise-title';

export type SessionAnswer = { response: string; asMemoryTitle: string | null };

function openQuestions(album: MemoryAlbum): DirectorNote[] {
  return album.directorNotes
    .filter((note) => note.status === 'open' && isAlbumQuestion(note))
    .sort((left, right) => left.priority - right.priority || left.createdAt.localeCompare(right.createdAt));
}

function canBecomeMemory(note: DirectorNote) {
  return note.type === 'missing_scene' || note.approach === 'transition' || note.approach === 'photo';
}

export function SessionView({
  album,
  directing,
  answering,
  dismissing,
  generating,
  uploadingPhoto,
  onAskMore,
  onAnswer,
  onSkip,
  onTellMemory,
  onStartFromPhoto,
  onGenerate,
  onOpenAlbum,
}: {
  album: MemoryAlbum;
  directing: boolean;
  answering: boolean;
  dismissing: boolean;
  generating: boolean;
  uploadingPhoto: boolean;
  onAskMore: () => void;
  onAnswer: (noteId: string, answer: SessionAnswer) => void;
  onSkip: (noteId: string) => void;
  onTellMemory: () => void;
  onStartFromPhoto: (photo: File) => void;
  onGenerate: () => void;
  onOpenAlbum: () => void;
}) {
  const questions = openQuestions(album);
  const question = questions[0] ?? null;
  const answeredCount = album.directorNotes.filter((note) => note.status === 'answered' && isAlbumQuestion(note)).length;
  const ordered = [...album.memories].sort((left, right) => left.position - right.position);

  return (
    <div className="haze-in mx-auto max-w-2xl px-5 pb-24 pt-8">
      <Breadcrumbs crumbs={[{ label: album.title, onSelect: onOpenAlbum }, { label: 'Between the memories' }]} />
      <section className="mt-8 text-center">
        <p className="eyebrow flex items-center justify-center gap-2"><Sparkles size={13} />Between the memories</p>
        <SunriseTitle text={album.title} className="mt-3 font-serif text-3xl leading-tight md:text-5xl" />
        <p className="mt-3 text-sm text-[var(--haze-soft)]">
          {ordered.length} {ordered.length === 1 ? 'memory' : 'memories'} · {answeredCount} {answeredCount === 1 ? 'answer' : 'answers'} so far
        </p>
        <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-[var(--haze-soft)]">
          The director’s questions about how these memories connect. Questions about a single memory are asked in that memory’s remembering session.
        </p>
      </section>

      {ordered.length === 0 ? (
        <section className="mt-16 text-center">
          <h2 className="font-serif text-2xl text-[var(--haze-ink)] md:text-3xl">Start with one memory</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[var(--haze-soft)]">
            A single line is enough. Tell it, say it out loud, or start from a photo, and the director will ask you about it.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button onClick={onTellMemory} className="studio-button studio-button-gold"><MessageSquareText size={15} />Tell a memory</button>
            <PhotoPicker label="Start from a photo" uploading={uploadingPhoto} onPick={onStartFromPhoto} />
          </div>
        </section>
      ) : (
        <>
          <section className="mt-14" aria-live="polite">
            {directing ? (
              <div className="py-10 text-center">
                <LoaderCircle className="mx-auto animate-spin text-[var(--haze-accent)]" />
                <p className="haze-breathe mt-5 font-serif text-xl italic text-[var(--haze-soft)]">The director is reading your memories…</p>
                <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-[var(--haze-soft)]">With a local model this can take a couple of minutes. You can keep adding memories meanwhile.</p>
              </div>
            ) : question ? (
              <QuestionCard
                key={question.id}
                album={album}
                note={question}
                remaining={questions.length}
                busy={answering || dismissing}
                answering={answering}
                onAnswer={onAnswer}
                onSkip={onSkip}
              />
            ) : (
              <div className="py-8 text-center">
                <p className="font-serif text-2xl text-[var(--haze-ink)]">No open questions</p>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--haze-soft)]">Ask the director for the next few questions, or add another memory.</p>
                <button onClick={onAskMore} className="studio-button studio-button-gold mt-6"><Sparkles size={15} />Ask me something</button>
              </div>
            )}
          </section>

          <div className="mt-16 flex flex-wrap justify-center gap-3">
            <button onClick={onTellMemory} className="studio-button"><MessageSquareText size={15} />Tell another memory</button>
            <PhotoPicker label="Start from a photo" uploading={uploadingPhoto} onPick={onStartFromPhoto} />
            <button onClick={onGenerate} disabled={ordered.length < 2 || generating} className="studio-button" title={ordered.length < 2 ? 'Add at least two memories first.' : undefined}>
              {generating ? <LoaderCircle size={15} className="animate-spin" /> : <Clapperboard size={15} />}
              {generating ? 'Building the screenplay…' : album.screenplay ? 'Rebuild the screenplay' : 'Build the screenplay'}
            </button>
          </div>

          <section className="mt-16 text-center">
            <h2 className="eyebrow">What the director has so far</h2>
            {album.analysis ? (
              <>
                <p className="mx-auto mt-4 max-w-xl font-serif text-lg italic leading-7 text-[var(--haze-ink)]">“{album.analysis.thesis}”</p>
                <p className="mt-3 font-serif text-sm italic text-[var(--haze-soft)]">{album.analysis.motifs.join(' · ')}</p>
              </>
            ) : null}
            <ol className="mx-auto mt-8 max-w-md space-y-4">
              {ordered.map((memory, index) => {
                const growth = album.directorNotes.filter((note) => note.status === 'answered' && note.becameMemoryId === null && note.relatedMemoryIds.includes(memory.id)).length;
                return (
                  <li key={memory.id} className="flex items-center gap-4 text-left">
                    {memory.photoId ? (
                      <MemoryPhoto photoId={memory.photoId} className="size-11 shrink-0" />
                    ) : (
                      <span className="grid size-11 shrink-0 place-items-center font-serif text-lg italic text-[var(--haze-accent)]">{index + 1}</span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate font-serif text-base text-[var(--haze-ink)]">{memory.title}</span>
                      <span className="text-xs text-[var(--haze-soft)]">{growth ? `${growth} ${growth === 1 ? 'detail' : 'details'} added through questions` : 'No details added yet'}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}

function QuestionCard({
  album,
  note,
  remaining,
  busy,
  answering,
  onAnswer,
  onSkip,
}: {
  album: MemoryAlbum;
  note: DirectorNote;
  remaining: number;
  busy: boolean;
  answering: boolean;
  onAnswer: (noteId: string, answer: SessionAnswer) => void;
  onSkip: (noteId: string) => void;
}) {
  const [response, setResponse] = useState('');
  const [asMemory, setAsMemory] = useState(false);
  const [title, setTitle] = useState('');
  const related = note.relatedMemoryIds.map((id) => album.memories.find((memory) => memory.id === id)).filter((memory) => memory !== undefined);

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = response.trim();
    if (text.length < 2) return;
    onAnswer(note.id, { response: text, asMemoryTitle: asMemory ? title.trim() || text.split(/\s+/).slice(0, 5).join(' ') : null });
  }

  return (
    <form onSubmit={submit} className="haze-in text-center">
      {related.length ? <p className="font-serif text-base italic text-[var(--haze-soft)]">{related.map((memory) => memory.title).join(' · ')}</p> : null}
      <p className="mt-2 text-xs text-[var(--haze-soft)]">{remaining > 1 ? `${remaining} questions in this round` : 'Last question in this round'}</p>
      {related.some((memory) => memory.photoId) ? (
        <div className="mt-6 flex justify-center gap-3">
          {related.filter((memory) => memory.photoId).map((memory) => <MemoryPhoto key={memory.id} photoId={memory.photoId!} className="max-h-48 max-w-full" />)}
        </div>
      ) : null}
      <p className="mt-8 font-serif text-3xl leading-snug text-[var(--haze-ink)] md:text-4xl">{note.question}</p>
      {note.whyItMatters ? <p className="mx-auto mt-4 max-w-md text-sm italic leading-6 text-[var(--haze-soft)]">{note.whyItMatters}</p> : null}

      <textarea
        aria-label="Your answer"
        className="haze-input mt-8 text-center text-lg"
        value={response}
        onChange={(event) => setResponse(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
        disabled={busy}
        maxLength={2_000}
        placeholder="Stay with what you know. It is fine to say that you do not remember."
      />

      {canBecomeMemory(note) ? (
        <div className="mt-5">
          <label className="inline-flex items-center gap-3 text-sm text-[var(--haze-soft)]">
            <input type="checkbox" className="size-4 accent-[var(--haze-accent)]" checked={asMemory} onChange={(event) => setAsMemory(event.target.checked)} />
            This is a moment of its own. Add it to the timeline.
          </label>
          {asMemory ? (
            <input className="haze-input mx-auto mt-3 block max-w-sm text-center" value={title} maxLength={140} onChange={(event) => setTitle(event.target.value)} placeholder="Give it a short title (optional)" aria-label="Title for the new memory" />
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <MicButton value={response} onChange={setResponse} />
        <button type="button" onClick={() => onSkip(note.id)} disabled={busy} className="haze-link ml-auto text-sm">Skip</button>
        <button type="submit" disabled={busy || response.trim().length < 2} className="haze-button">
          {answering ? 'Adding…' : asMemory ? 'Add to the timeline' : 'Add answer'}
        </button>
      </div>
    </form>
  );
}
