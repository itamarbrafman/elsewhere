import { useState, type FormEvent } from 'react';
import { Clapperboard, LoaderCircle, MessageSquareText, Send, Sparkles, X } from 'lucide-react';
import type { DirectorNote, MemoryAlbum } from '@elsewhere/contracts';
import { MemoryPhoto, MicButton, PhotoPicker } from '../studio-ui';

export type SessionAnswer = { response: string; asMemoryTitle: string | null };

function openQuestions(album: MemoryAlbum): DirectorNote[] {
  return album.directorNotes
    .filter((note) => note.status === 'open')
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
}) {
  const questions = openQuestions(album);
  const question = questions[0] ?? null;
  const answeredCount = album.directorNotes.filter((note) => note.status === 'answered').length;
  const ordered = [...album.memories].sort((left, right) => left.position - right.position);

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8 xl:p-10">
      <section className="text-center">
        <p className="eyebrow flex items-center justify-center gap-2"><Sparkles size={13} />Remembering session</p>
        <h1 className="mt-3 font-serif text-3xl leading-tight md:text-5xl">{album.title}</h1>
        <p className="mt-3 text-sm text-white/40">
          {ordered.length} {ordered.length === 1 ? 'memory' : 'memories'} · {answeredCount} {answeredCount === 1 ? 'answer' : 'answers'} so far
        </p>
      </section>

      {ordered.length === 0 ? (
        <section className="mt-10 rounded-[2rem] border border-white/9 bg-[#11151d]/80 p-8 text-center md:p-12">
          <h2 className="font-serif text-2xl text-white/90 md:text-3xl">Start with one memory</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/45">
            A single line is enough. Tell it, say it out loud, or start from a photo, and the director will ask you about it.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button onClick={onTellMemory} className="studio-button studio-button-gold"><MessageSquareText size={15} />Tell a memory</button>
            <PhotoPicker label="Start from a photo" uploading={uploadingPhoto} onPick={onStartFromPhoto} />
          </div>
        </section>
      ) : (
        <>
          <section
            className="mt-10 rounded-[2rem] border border-amber-100/12 bg-[linear-gradient(135deg,rgba(251,191,36,.07),rgba(17,21,29,.86)_42%)] p-6 md:p-10"
            aria-live="polite"
          >
            {directing ? (
              <div className="py-10 text-center">
                <LoaderCircle className="mx-auto animate-spin text-amber-100/60" />
                <p className="mt-5 font-serif text-xl text-white/80">The director is reading your memories…</p>
                <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-white/35">With a local model this can take a couple of minutes. You can keep adding memories meanwhile.</p>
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
                <p className="font-serif text-2xl text-white/85">No open questions</p>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-white/40">Ask the director for the next few questions, or add another memory.</p>
                <button onClick={onAskMore} className="studio-button studio-button-gold mt-6"><Sparkles size={15} />Ask me something</button>
              </div>
            )}
          </section>

          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button onClick={onTellMemory} className="studio-button"><MessageSquareText size={15} />Tell another memory</button>
            <PhotoPicker label="Start from a photo" uploading={uploadingPhoto} onPick={onStartFromPhoto} />
            <button onClick={onGenerate} disabled={ordered.length < 2 || generating} className="studio-button" title={ordered.length < 2 ? 'Add at least two memories first.' : undefined}>
              {generating ? <LoaderCircle size={15} className="animate-spin" /> : <Clapperboard size={15} />}
              {generating ? 'Building the screenplay…' : album.screenplay ? 'Rebuild the screenplay' : 'Build the screenplay'}
            </button>
          </div>

          <section className="mt-10 rounded-[2rem] border border-white/8 bg-white/[0.02] p-6 md:p-8">
            <h2 className="eyebrow">What the director has so far</h2>
            {album.analysis ? (
              <>
                <p className="mt-4 font-serif text-lg leading-7 text-white/75">{album.analysis.thesis}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {album.analysis.motifs.map((motif) => <span key={motif} className="rounded-full border border-white/8 bg-white/[0.03] px-3 py-1 text-xs text-white/45">{motif}</span>)}
                </div>
              </>
            ) : null}
            <ol className="mt-6 space-y-3">
              {ordered.map((memory, index) => {
                const growth = album.directorNotes.filter((note) => note.status === 'answered' && note.becameMemoryId === null && note.relatedMemoryIds.includes(memory.id)).length;
                return (
                  <li key={memory.id} className="flex items-center gap-4">
                    {memory.photoId ? <MemoryPhoto photoId={memory.photoId} className="size-11 shrink-0" /> : <span className="grid size-11 shrink-0 place-items-center rounded-full border border-white/10 font-serif text-sm text-amber-100/60">{index + 1}</span>}
                    <span className="min-w-0">
                      <span className="block truncate font-serif text-base text-white/80">{memory.title}</span>
                      <span className="text-xs text-white/32">{growth ? `${growth} ${growth === 1 ? 'detail' : 'details'} added through questions` : 'No details added yet'}</span>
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
    <form onSubmit={submit}>
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-white/35">
        <span>{note.observation}</span>
        <span>{remaining > 1 ? `${remaining} questions in this round` : 'Last question in this round'}</span>
      </div>
      {related.some((memory) => memory.photoId) ? (
        <div className="mt-5 flex gap-3">
          {related.filter((memory) => memory.photoId).map((memory) => <MemoryPhoto key={memory.id} photoId={memory.photoId!} className="max-h-56 max-w-full" />)}
        </div>
      ) : null}
      <p className="mt-5 font-serif text-2xl leading-9 text-white/92 md:text-3xl md:leading-[1.35]">{note.question}</p>
      {note.whyItMatters ? <p className="mt-3 text-sm leading-6 text-white/38">{note.whyItMatters}</p> : null}
      {related.length ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {related.map((memory) => <span key={memory.id} className="rounded-full border border-white/8 bg-white/[0.03] px-3 py-1 text-xs text-white/40">{memory.title}</span>)}
        </div>
      ) : null}

      <textarea
        aria-label="Your answer"
        className="studio-input mt-6 min-h-32 resize-y font-serif text-lg leading-7"
        value={response}
        onChange={(event) => setResponse(event.target.value)}
        disabled={busy}
        maxLength={2_000}
        placeholder="Stay with what you know. It is fine to say that you do not remember."
      />
      <div className="mt-3"><MicButton value={response} onChange={setResponse} /></div>

      {canBecomeMemory(note) ? (
        <div className="mt-4 rounded-2xl border border-white/8 bg-black/10 p-4">
          <label className="flex items-center gap-3 text-sm text-white/60">
            <input type="checkbox" className="size-4 accent-amber-200" checked={asMemory} onChange={(event) => setAsMemory(event.target.checked)} />
            This is a moment of its own. Add it to the timeline.
          </label>
          {asMemory ? (
            <input className="studio-input mt-3" value={title} maxLength={140} onChange={(event) => setTitle(event.target.value)} placeholder="Give it a short title (optional)" aria-label="Title for the new memory" />
          ) : null}
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={() => onSkip(note.id)} disabled={busy} className="studio-button"><X size={15} />Skip</button>
        <button type="submit" disabled={busy || response.trim().length < 2} className="studio-button studio-button-gold">
          {answering ? <LoaderCircle size={15} className="animate-spin" /> : <Send size={15} />}
          {answering ? 'Adding…' : asMemory ? 'Add to the timeline' : 'Add answer'}
        </button>
      </div>
    </form>
  );
}
