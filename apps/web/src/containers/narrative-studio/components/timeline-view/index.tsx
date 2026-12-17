import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Clapperboard, Feather, LoaderCircle, MapPin, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { isAlbumQuestion, isEditableAnswer, isNotebookBehind, isStoryStale, memoryLightingFor, type AlbumMemory, type DirectorNote, type MemoryAlbum } from '@elsewhere/contracts';
import { DirectorInvitation } from '../director-invitation';
import { MemoryPhoto, PhotoReference } from '../studio-ui';
import { SunriseTitle } from '@/components/common/sunrise-title';
import type { MemoryStage } from '@/hooks/use-app-route';

type MemoryActions = {
  onMove: (id: string, direction: -1 | 1) => void;
  onEdit: (memory: AlbumMemory) => void;
  onDelete: (memory: AlbumMemory) => void;
  onOpenMemory: (memoryId: string, stage: MemoryStage) => void;
  onEditAnswer: (noteId: string, response: string) => Promise<void>;
  onRewriteNotebook: (memoryId: string) => void;
  rewritingNotebookId: string | null;
  onRetellStory: (memoryId: string) => void;
  retellingStoryId: string | null;
};

export function TimelineView({
  album,
  memories,
  draggedMemoryId,
  setDraggedMemoryId,
  onDrop,
  openMemoryId,
  onToggleMemory,
  onMove,
  onEdit,
  onDelete,
  onOpenMemory,
  onEditAnswer,
  onRewriteNotebook,
  rewritingNotebookId,
  onRetellStory,
  retellingStoryId,
  onAdd,
  onGenerate,
  onOpenSession,
  generating,
}: MemoryActions & {
  album: MemoryAlbum;
  memories: AlbumMemory[];
  draggedMemoryId: string | null;
  setDraggedMemoryId: (id: string | null) => void;
  onDrop: (id: string) => void;
  openMemoryId: string | null;
  onToggleMemory: (memoryId: string | null) => void;
  onAdd: () => void;
  onGenerate: () => void;
  onOpenSession: () => void;
  generating: boolean;
}) {
  return (
    <div className="haze-in mx-auto max-w-5xl px-5 pb-24 pt-8">
      <section className="haze-card p-6 md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="eyebrow">{memories.length} {memories.length === 1 ? 'memory' : 'memories'}</p>
            <SunriseTitle text={album.title} className="mt-3 font-serif text-3xl leading-tight md:text-5xl" />
            <p className="mt-4 text-sm leading-7 text-[var(--haze-soft)] md:text-base">{album.theme}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={onAdd} className="studio-button"><Plus size={15} />Add memory</button>
            <button onClick={onGenerate} disabled={memories.length < 2 || generating} className="studio-button studio-button-gold">
              {generating ? <LoaderCircle size={15} className="animate-spin" /> : <Clapperboard size={15} />}
              {generating ? 'Writing the screenplay…' : album.screenplay ? 'Write the screenplay again' : 'Write the screenplay'}
            </button>
          </div>
        </div>
      </section>

      {memories.length ? (
        <>
          <DirectorInvitation album={album} onOpenSession={onOpenSession} />
          <MemoryTimeline
            album={album}
            memories={memories}
            draggedMemoryId={draggedMemoryId}
            setDraggedMemoryId={setDraggedMemoryId}
            onDrop={onDrop}
            openId={openMemoryId}
            onToggle={onToggleMemory}
            onMove={onMove}
            onEdit={onEdit}
            onDelete={onDelete}
            onOpenMemory={onOpenMemory}
            onEditAnswer={onEditAnswer}
            onRewriteNotebook={onRewriteNotebook}
            rewritingNotebookId={rewritingNotebookId}
            onRetellStory={onRetellStory}
            retellingStoryId={retellingStoryId}
          />
        </>
      ) : (
        <section className="mt-20 text-center">
          <p className="font-serif text-2xl italic text-[var(--haze-soft)]">No memories here yet.</p>
          <p className="mt-2 text-sm text-[var(--haze-soft)]">The first one becomes the first point on this album’s timeline.</p>
          <button onClick={onAdd} className="studio-button studio-button-gold mt-8"><Plus size={15} />Add the first memory</button>
        </section>
      )}
    </div>
  );
}

/**
 * The album as a historical timeline: memories as points along one line, in order. Hovering a point lights it in the
 * light the director sees it in and shows its secondary title; choosing it fades the whole memory in below the line.
 */
function MemoryTimeline({
  album,
  memories,
  draggedMemoryId,
  setDraggedMemoryId,
  onDrop,
  openId,
  onToggle,
  onMove,
  onEdit,
  onDelete,
  onOpenMemory,
  onEditAnswer,
  onRewriteNotebook,
  rewritingNotebookId,
  onRetellStory,
  retellingStoryId,
}: MemoryActions & {
  album: MemoryAlbum;
  memories: AlbumMemory[];
  draggedMemoryId: string | null;
  setDraggedMemoryId: (id: string | null) => void;
  onDrop: (id: string) => void;
  openId: string | null;
  onToggle: (memoryId: string | null) => void;
}) {
  const detailRef = useRef<HTMLDivElement>(null);
  const arrivedOpen = useRef(openId !== null);
  // Arriving with a memory already open (back from its notebook or story) brings it into view once.
  useEffect(() => {
    if (!arrivedOpen.current) return;
    arrivedOpen.current = false;
    detailRef.current?.scrollIntoView({ block: 'start' });
  }, []);
  const openIndex = memories.findIndex((memory) => memory.id === openId);
  const open = memories[openIndex] ?? null;

  return (
    <section className="mt-16" aria-label="Memories">
      <div className="memory-timeline">
        <ol className="memory-timeline-line" aria-label="Memory timeline">
          {memories.map((memory) => {
            const lighting = memoryLightingFor(album, memory);
            return (
              <li
                key={memory.id}
                data-light={lighting.light}
                data-open={memory.id === openId}
                data-dragging={memory.id === draggedMemoryId}
                className="memory-stop"
                draggable
                onDragStart={() => setDraggedMemoryId(memory.id)}
                onDragEnd={() => setDraggedMemoryId(null)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => onDrop(memory.id)}
              >
                <button
                  className="memory-stop-button"
                  aria-label={memory.title}
                  aria-expanded={memory.id === openId}
                  aria-controls="timeline-memory"
                  onClick={() => onToggle(memory.id === openId ? null : memory.id)}
                >
                  <span className="memory-stop-date">{memory.occurredOn ?? memory.timeLabel ?? ' '}</span>
                  <span className="memory-stop-dot" aria-hidden="true" />
                  <span className="memory-stop-title">{memory.title}</span>
                  {lighting.subtitle ? <span className="memory-stop-subtitle">{lighting.subtitle}</span> : null}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="mt-4 text-center text-xs text-[var(--haze-soft)]">Drag a memory along the line to change the order. The screenplay follows it from left to right.</p>

      <div id="timeline-memory" ref={detailRef} className="scroll-mt-8" aria-live="polite">
        {open ? (
          <MemoryDetail
            key={open.id}
            album={album}
            memory={open}
            index={openIndex}
            count={memories.length}
            onMove={onMove}
            onEdit={onEdit}
            onDelete={onDelete}
            onOpenMemory={onOpenMemory}
            onEditAnswer={onEditAnswer}
            onRewriteNotebook={onRewriteNotebook}
            rewritingNotebookId={rewritingNotebookId}
            onRetellStory={onRetellStory}
            retellingStoryId={retellingStoryId}
          />
        ) : (
          <p className="mt-12 text-center font-serif text-lg italic text-[var(--haze-soft)]">Choose a memory on the timeline to open it.</p>
        )}
      </div>
    </section>
  );
}

function MemoryDetail({
  album,
  memory,
  index,
  count,
  onMove,
  onEdit,
  onDelete,
  onOpenMemory,
  onEditAnswer,
  onRewriteNotebook,
  rewritingNotebookId,
  onRetellStory,
  retellingStoryId,
}: MemoryActions & {
  album: MemoryAlbum;
  memory: AlbumMemory;
  index: number;
  count: number;
}) {
  const lighting = memoryLightingFor(album, memory);
  const notebook = album.notebooks.find((item) => item.memoryId === memory.id);
  const behind = notebook ? isNotebookBehind(album, notebook) : false;
  const rewriting = rewritingNotebookId === memory.id;
  // The story is told from the notebook: when the notebook itself is behind, writing it again comes first.
  const storyBehind = Boolean(notebook && !behind && isStoryStale(notebook));
  const retelling = retellingStoryId === memory.id;
  return (
    <article className="memory-detail haze-swap mx-auto mt-12 max-w-3xl" data-light={lighting.light}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="memory-detail-title font-serif text-3xl md:text-4xl">{memory.title}</h2>
        {memory.occurredOn ? <span className="text-sm text-[var(--haze-soft)]">{memory.occurredOn}</span> : null}
      </div>
      {lighting.subtitle ? <p className="mt-2 font-serif italic text-[var(--haze-soft)]">{lighting.subtitle}</p> : null}
      {memory.photoId ? <MemoryPhoto photoId={memory.photoId} className="mt-5 max-h-64" /> : null}
      <p className="mt-5 whitespace-pre-line leading-7 text-[var(--haze-ink)]">{memory.sourceText}</p>
      <AddedDetails album={album} memoryId={memory.id} onEditAnswer={onEditAnswer} />

      {memory.sensoryDetails.length ? <p className="haze-detail-line mt-5 text-sm leading-6">{memory.sensoryDetails.join(' · ')}</p> : null}
      {memory.emotionalContext ? <p className="mt-5 border-l border-[var(--haze-line)] pl-3 font-serif text-sm italic leading-6 text-[var(--haze-accent)]">{memory.emotionalContext}</p> : null}

      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--haze-soft)]">
        {memory.location ? <span className="flex items-center gap-2"><MapPin size={13} />{memory.location}</span> : null}
        {memory.timeLabel ? <span className="flex items-center gap-2"><CalendarDays size={13} />{memory.timeLabel}</span> : null}
        {memory.photoReference ? <PhotoReference value={memory.photoReference} /> : null}
      </div>

      {behind || storyBehind ? (
        <p className="mt-8 text-center text-sm italic text-[var(--haze-soft)]">
          You have remembered more since the {behind ? 'notebook' : 'story'} was written.
        </p>
      ) : null}
      <div className={`${behind || storyBehind ? 'mt-3' : 'mt-8'} flex flex-wrap items-center justify-center gap-2`}>
        {notebook ? (
          <>
            {behind ? (
              <button onClick={() => onRewriteNotebook(memory.id)} disabled={rewriting} className="studio-button studio-button-gold">
                {rewriting ? <LoaderCircle size={15} className="animate-spin" /> : <BookOpen size={15} />}
                {rewriting ? 'Writing the notebook again…' : 'Write the notebook again'}
              </button>
            ) : (
              <button onClick={() => onOpenMemory(memory.id, 'notebook')} className="studio-button studio-button-gold"><BookOpen size={15} />Open the notebook</button>
            )}
            {storyBehind ? (
              <button onClick={() => onRetellStory(memory.id)} disabled={retelling} className="studio-button studio-button-gold">
                {retelling ? <LoaderCircle size={15} className="animate-spin" /> : <Feather size={15} />}
                {retelling ? 'Telling the story again…' : 'Tell the story again'}
              </button>
            ) : notebook.story ? (
              <button onClick={() => onOpenMemory(memory.id, 'story')} className="studio-button studio-button-gold"><Feather size={15} />Read the story</button>
            ) : null}
          </>
        ) : (
          <button onClick={() => onOpenMemory(memory.id, 'questions')} className="studio-button studio-button-gold"><MessageCircle size={15} />Start its remembering session</button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <button onClick={() => onMove(memory.id, -1)} disabled={index === 0} className="studio-button" aria-label="Move memory earlier"><ArrowLeft size={14} />Earlier</button>
        <button onClick={() => onEdit(memory)} className="studio-button">Edit</button>
        <button onClick={() => onMove(memory.id, 1)} disabled={index === count - 1} className="studio-button" aria-label="Move memory later">Later<ArrowRight size={14} /></button>
      </div>
      <div className="mt-6 text-center">
        <button onClick={() => onDelete(memory)} className="memory-delete"><Trash2 size={13} />Delete this memory</button>
      </div>
    </article>
  );
}

/** Answers to the director that enrich this memory, so the memory visibly grows. */
function AddedDetails({ album, memoryId, onEditAnswer }: { album: MemoryAlbum; memoryId: string; onEditAnswer: MemoryActions['onEditAnswer'] }) {
  const details = album.directorNotes.filter(
    (note) => note.status === 'answered' && note.response && note.becameMemoryId === null && note.relatedMemoryIds.includes(memoryId),
  );
  if (!details.length) return null;
  const label = `${details.length} ${details.length === 1 ? 'answer' : 'answers'} to the director`;
  return (
    <details className="group mt-5">
      <summary className="cursor-pointer list-none text-xs text-[var(--haze-soft)] hover:text-[var(--haze-ink)]">
        <span className="group-open:hidden">{label}</span>
        <span className="hidden group-open:inline">Fold the answers away</span>
      </summary>
      <ul className="mt-3 space-y-2 border-l border-[var(--haze-line)] pl-3">
        {details.map((note) => (
          <AnswerItem
            key={note.id}
            label={note.approach === 'correction' && !note.memoryId ? 'Corrected in the screenplay' : note.question}
            source={answerSource(note)}
            response={note.response ?? ''}
            onSave={isEditableAnswer(note) ? (response) => onEditAnswer(note.id, response) : null}
          />
        ))}
      </ul>
    </details>
  );
}

/** Where an answer was given, so a memory's own session and the album-wide questions stay distinct. */
function answerSource(note: DirectorNote): string | null {
  if (note.memoryId) return note.approach === 'correction' || note.approach === 'confirmation' || note.approach === 'not_quite' ? 'In the notebook' : 'Remembering session';
  return isAlbumQuestion(note) ? 'Between the memories' : null;
}

function AnswerItem({ label, source, response, onSave }: { label: string; source: string | null; response: string; onSave: ((response: string) => Promise<void>) | null }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = draft !== null && draft.trim().length >= 2 && draft.trim() !== response;

  async function save() {
    if (draft === null || !changed || !onSave) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(draft.trim());
      setDraft(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This answer could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="text-sm leading-6 text-[var(--haze-soft)]">
      {source ? <span className="block text-xs italic text-[var(--haze-soft)] opacity-75">{source}</span> : null}
      <span className="block text-[0.68rem] uppercase tracking-[0.1em] text-[var(--haze-soft)]">{label}</span>
      {draft === null ? (
        <span className="answer-text">
          {response}
          {onSave ? (
            <button type="button" className="answer-edit" aria-label={`Edit your answer to “${label}”`} onClick={() => setDraft(response)}>
              <Pencil size={12} />Edit
            </button>
          ) : null}
        </span>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-label="Your answer"
            maxLength={2_000}
            className="haze-input mt-1 text-sm text-[var(--haze-ink)]"
            autoFocus
          />
          {error ? <p role="alert" className="haze-alert mt-3">{error}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="submit" disabled={!changed || saving} className="studio-button studio-button-gold">{saving ? 'Saving…' : 'Save'}</button>
            <button
              type="button"
              disabled={saving}
              className="studio-button"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </li>
  );
}
