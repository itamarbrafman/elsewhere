import { ArrowDown, ArrowUp, CalendarDays, Clapperboard, GripVertical, LoaderCircle, MapPin, Plus, Sparkles } from 'lucide-react';
import { type AlbumMemory, type MemoryAlbum } from '@elsewhere/contracts';
import { AnalysisPanel } from '../analysis-panel';
import { MemoryPhoto, PhotoReference } from '../studio-ui';

export function TimelineView({
  album,
  memories,
  draggedMemoryId,
  setDraggedMemoryId,
  onDrop,
  onMove,
  onEdit,
  onAdd,
  onGenerate,
  directorIntent,
  onDirectorIntentChange,
  onOpenSession,
  generating,
}: {
  album: MemoryAlbum;
  memories: AlbumMemory[];
  draggedMemoryId: string | null;
  setDraggedMemoryId: (id: string | null) => void;
  onDrop: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onEdit: (memory: AlbumMemory) => void;
  onAdd: () => void;
  onGenerate: () => void;
  directorIntent: string;
  onDirectorIntentChange: (value: string) => void;
  onOpenSession: () => void;
  generating: boolean;
}) {
  const openQuestions = album.directorNotes.filter((note) => note.status === 'open').length;

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8 xl:p-10">
      <section className="rounded-[2rem] border border-white/9 bg-[#11151d]/80 p-6 md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="eyebrow">{memories.length} memories · timeline cut {album.revision}</p>
            <h1 className="mt-3 font-serif text-3xl leading-tight md:text-5xl">{album.title}</h1>
            <p className="mt-4 text-sm leading-7 text-white/45 md:text-base">{album.theme}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={onAdd} className="studio-button"><Plus size={15} />Add memory</button>
            <button onClick={onGenerate} disabled={memories.length < 2 || generating} className="studio-button studio-button-gold">
              {generating ? <LoaderCircle size={15} className="animate-spin" /> : <Clapperboard size={15} />}
              {generating ? 'Building screenplay…' : album.screenplay ? 'Rebuild screenplay' : 'Generate screenplay'}
            </button>
          </div>
        </div>
        <p className="mt-6 border-t border-white/8 pt-5 text-xs leading-5 text-white/30">Drag memories or use the arrows to change their order. The screenplay is built from this sequence, from top to bottom. Director answers add supporting detail without changing that order.</p>
        <details className="mt-4 rounded-2xl border border-white/8 bg-black/10 p-4">
          <summary className="cursor-pointer text-xs uppercase tracking-[0.12em] text-white/42">Optional director intention for the next build</summary>
          <textarea
            className="studio-input mt-4 resize-y text-sm leading-6"
            rows={2}
            maxLength={1_000}
            value={directorIntent}
            onChange={(event) => onDirectorIntentChange(event.target.value)}
            placeholder="How should this cut feel? For example: let it start as a comedy and end in quiet."
            aria-label="Director intention"
          />
          <p className="mt-2 text-xs leading-5 text-white/28">This shapes tone and framing only. It never adds events that are not in your memories.</p>
        </details>
      </section>

      {memories.length ? (
        <button onClick={onOpenSession} className="mt-6 flex w-full items-center justify-between gap-4 rounded-2xl border border-amber-100/12 bg-amber-100/[0.04] px-5 py-4 text-left text-sm text-white/60 transition hover:border-amber-100/25">
          <span className="flex items-center gap-3"><Sparkles size={15} className="text-amber-100/60" />{openQuestions ? `The director has ${openQuestions} ${openQuestions === 1 ? 'question' : 'questions'} for you.` : 'Let the director ask you about these memories.'}</span>
          <span className="text-xs uppercase tracking-[0.12em] text-amber-100/60">Remember →</span>
        </button>
      ) : null}

      {album.analysis ? <AnalysisPanel album={album} analysis={album.analysis} /> : null}

      {memories.length ? (
        <section className="relative mt-8 space-y-4 before:absolute before:bottom-8 before:left-[1.12rem] before:top-8 before:w-px before:bg-white/10 md:before:left-[2rem]">
          {memories.map((memory, index) => (
            <article
              key={memory.id}
              draggable
              onDragStart={() => setDraggedMemoryId(memory.id)}
              onDragEnd={() => setDraggedMemoryId(null)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => onDrop(memory.id)}
              className={`memory-card relative grid gap-4 rounded-3xl border bg-[#131821] p-5 transition md:grid-cols-[48px_minmax(0,1fr)_auto] md:p-6 ${draggedMemoryId === memory.id ? 'border-amber-200/35 opacity-55' : 'border-white/9 hover:border-white/16'}`}
            >
              <div className="relative z-10 grid size-9 place-items-center rounded-full border border-white/12 bg-[#161c26] font-serif text-sm text-amber-100/70 md:size-12">{index + 1}</div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="font-serif text-xl text-white/92 md:text-2xl">{memory.title}</h2>
                  {memory.occurredOn ? <span className="text-xs text-white/30">{memory.occurredOn}</span> : null}
                </div>
                {memory.photoId ? <MemoryPhoto photoId={memory.photoId} className="mt-3 max-h-48" /> : null}
                <p className="mt-3 whitespace-pre-line text-sm leading-6 text-white/48">{memory.sourceText}</p>
                <AddedDetails album={album} memoryId={memory.id} />

                {memory.sensoryDetails.length ? <div className="mt-4 flex flex-wrap gap-2">{memory.sensoryDetails.map((detail) => <span key={detail} className="rounded-full border border-white/8 bg-white/[0.03] px-3 py-1 text-xs text-white/38">{detail}</span>)}</div> : null}
                {memory.emotionalContext ? <p className="mt-4 border-l border-amber-100/20 pl-3 font-serif text-sm italic leading-6 text-amber-50/55">{memory.emotionalContext}</p> : null}

                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/30">
                  {memory.location ? <span className="flex items-center gap-2"><MapPin size={13} />{memory.location}</span> : null}
                  {memory.timeLabel ? <span className="flex items-center gap-2"><CalendarDays size={13} />{memory.timeLabel}</span> : null}
                  {memory.photoReference ? <PhotoReference value={memory.photoReference} /> : null}
                </div>
              </div>
              <div className="flex items-start justify-between gap-2 md:flex-col md:items-end">
                <GripVertical size={18} className="cursor-grab text-white/22" aria-label="Drag memory" />
                <div className="flex gap-1">
                  <button onClick={() => onMove(memory.id, -1)} disabled={index === 0} className="icon-button !size-8 disabled:opacity-20" aria-label="Move memory earlier"><ArrowUp size={14} /></button>
                  <button onClick={() => onMove(memory.id, 1)} disabled={index === memories.length - 1} className="icon-button !size-8 disabled:opacity-20" aria-label="Move memory later"><ArrowDown size={14} /></button>
                </div>
                <button onClick={() => onEdit(memory)} className="text-xs text-white/38 transition hover:text-white">Edit</button>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <button onClick={onAdd} className="mt-8 grid min-h-72 w-full place-items-center rounded-[2rem] border border-dashed border-white/12 bg-white/[0.02] p-8 text-center">
          <span><Plus className="mx-auto text-amber-100/55" /><span className="mt-4 block font-serif text-2xl">Add the first memory</span><span className="mt-2 block text-sm text-white/38">It will become the first point on this album’s timeline.</span></span>
        </button>
      )}
    </div>
  );
}

/** Answers to the director that enrich this memory, so the memory visibly grows. */
function AddedDetails({ album, memoryId }: { album: MemoryAlbum; memoryId: string }) {
  const details = album.directorNotes.filter(
    (note) => note.status === 'answered' && note.response && note.becameMemoryId === null && note.relatedMemoryIds.includes(memoryId),
  );
  if (!details.length) return null;
  return (
    <ul className="mt-4 space-y-2 border-l border-amber-100/15 pl-3">
      {details.map((note) => (
        <li key={note.id} className="text-sm leading-6 text-white/55">
          <span className="block text-[0.68rem] uppercase tracking-[0.1em] text-white/25">{note.approach === 'correction' ? 'Corrected in the screenplay' : note.question}</span>
          {note.response}
        </li>
      ))}
    </ul>
  );
}
