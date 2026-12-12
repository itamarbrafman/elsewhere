'use client';

import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Clapperboard,
  Feather,
  Layers3,
  LoaderCircle,
  Menu,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  demoAlbum,
  type AddMemoryInput,
  type AlbumSummary,
  type AlbumMemory,
  type MemoryAlbum,
} from '@elsewhere/contracts';
import { BrandMark } from '@/components/common/brand-mark';
import { DEFAULT_ALBUM, RememberFlow, type StudioView } from '@/containers/remember-flow';
import { SessionView, type SessionAnswer } from './components/session-view';
import { TimelineView } from './components/timeline-view';
import { ScreenplayView, type LineReview } from './components/screenplay-view';
import { MemoryComposer } from './components/memory-composer';
import { AlbumComposer } from './components/album-composer';
import { DeleteAlbumDialog } from './components/delete-album-dialog';
import { QuickCapture } from './components/quick-capture';
import { ModeButton } from './components/studio-ui';
import {
  useAddMemories,
  useAddMemory,
  useAlbum,
  useAlbums,
  useAnswerDirectorNote,
  useCreateAlbum,
  useDeleteAlbum,
  useDirectAlbum,
  useDismissDirectorNote,
  useDraftMemories,
  useGenerateScreenplay,
  useReorderMemories,
  useReviewScreenplayLine,
  useUpdateMemory,
  useUploadPhoto,
} from '@/hooks/use-narrative-studio';

type StudioMode = StudioView;

const MODE_LABELS: Record<StudioMode, string> = { session: 'Album questions', timeline: 'Memory timeline', screenplay: 'Screenplay' };
const DEFAULT_DIRECTOR_INTENT = 'Build the screenplay directly from this ordered memory timeline.';

export function NarrativeStudio() {
  const [selectedAlbumId, setAlbumId] = useState(demoAlbum.id);
  const [remembering, setRemembering] = useState(true);
  // The album the user picked from the menu; otherwise new memories go to the default "Memories" album.
  const [pickedAlbumId, setPickedAlbumId] = useState<string | null>(null);
  const [albumToDelete, setAlbumToDelete] = useState<AlbumSummary | null>(null);
  const [mode, setMode] = useState<StudioMode>('timeline');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [albumComposerOpen, setAlbumComposerOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [memoryComposer, setMemoryComposer] = useState<AlbumMemory | 'new' | null>(null);
  const [composerPhotoId, setComposerPhotoId] = useState<string | null>(null);
  const [draggedMemoryId, setDraggedMemoryId] = useState<string | null>(null);
  const [directorIntent, setDirectorIntent] = useState('');

  const albumsQuery = useAlbums();
  // Falls back to the newest album when the selected one no longer exists (deleted here or elsewhere).
  const albumId =
    !albumsQuery.data || albumsQuery.data.some((summary) => summary.id === selectedAlbumId)
      ? selectedAlbumId
      : (albumsQuery.data[0]?.id ?? '');
  const noAlbums = albumsQuery.data?.length === 0;
  const flowAlbumId =
    (pickedAlbumId && albumsQuery.data?.some((summary) => summary.id === pickedAlbumId) ? pickedAlbumId : null) ??
    albumsQuery.data?.find((summary) => summary.title === DEFAULT_ALBUM.title)?.id ??
    null;
  const albumQuery = useAlbum(albumId);
  const createAlbum = useCreateAlbum();
  const deleteAlbum = useDeleteAlbum();
  const addMemory = useAddMemory();
  const addMemories = useAddMemories();
  const updateMemory = useUpdateMemory();
  const reorder = useReorderMemories();
  const directAlbum = useDirectAlbum();
  const answerDirectorNote = useAnswerDirectorNote();
  const dismissDirectorNote = useDismissDirectorNote();
  const generateScreenplay = useGenerateScreenplay();
  const reviewLine = useReviewScreenplayLine();
  const draftMemories = useDraftMemories();
  const uploadPhoto = useUploadPhoto();
  const album = albumQuery.data ?? (albumId === demoAlbum.id ? demoAlbum : null);
  const orderedMemories = useMemo(
    () => [...(album?.memories ?? [])].sort((left, right) => left.position - right.position),
    [album?.memories],
  );
  const screenplayStale = Boolean(
    album?.screenplay &&
      (album.screenplay.albumRevision !== album.revision ||
        Object.entries(album.screenplay.notebookRevisions).some(
          ([memoryId, revision]) => (album.notebooks.find((notebook) => notebook.memoryId === memoryId)?.revision ?? revision) !== revision,
        )),
  );
  const mutations = [
    createAlbum,
    deleteAlbum,
    addMemory,
    addMemories,
    updateMemory,
    reorder,
    directAlbum,
    answerDirectorNote,
    dismissDirectorNote,
    generateScreenplay,
    reviewLine,
    draftMemories,
    uploadPhoto,
  ];
  const activeError = albumQuery.error ?? mutations.find((mutation) => mutation.error)?.error ?? null;

  function clearErrors() {
    for (const mutation of mutations) mutation.reset();
  }

  function selectAlbum(id: string) {
    clearErrors();
    setAlbumId(id);
    setPickedAlbumId(id);
    setDirectorIntent('');
    setMode('timeline');
  }

  async function askDirector(target: MemoryAlbum) {
    await directAlbum.mutateAsync({ albumId: target.id, expectedRevision: target.revision });
  }

  // Keeps the session flowing: when a round of questions runs out, ask the director for the next round.
  function continueSession(updated: MemoryAlbum) {
    const hasOpenQuestion = updated.directorNotes.some((note) => note.status === 'open');
    if (mode === 'session' && !hasOpenQuestion && updated.memories.length && !directAlbum.isPending) {
      void askDirector(updated).catch(() => undefined);
    }
  }

  async function handleCreateAlbum(input: { title: string; theme: string; logline: string }) {
    clearErrors();
    const created = await createAlbum.mutateAsync(input);
    selectAlbum(created.id);
    setAlbumComposerOpen(false);
  }

  async function handleDeleteAlbum(target: AlbumSummary) {
    clearErrors();
    await deleteAlbum.mutateAsync(target.id);
    setAlbumToDelete(null);
    if (target.id === albumId) setMode('timeline');
  }

  async function handleMemorySave(input: AddMemoryInput) {
    if (!album) return;
    clearErrors();
    if (memoryComposer === 'new') {
      const updated = await addMemory.mutateAsync({ albumId: album.id, expectedRevision: album.revision, input });
      closeMemoryComposer();
      continueSession(updated);
    } else if (memoryComposer) {
      await updateMemory.mutateAsync({ albumId: album.id, expectedRevision: album.revision, memoryId: memoryComposer.id, input });
      closeMemoryComposer();
    }
  }

  function closeMemoryComposer() {
    setMemoryComposer(null);
    setComposerPhotoId(null);
  }

  async function handleStartFromPhoto(photo: File) {
    clearErrors();
    const photoId = await uploadPhoto.mutateAsync(photo);
    setComposerPhotoId(photoId);
    setMemoryComposer('new');
  }

  async function handleSplitMemories(text: string) {
    clearErrors();
    const { drafts } = await draftMemories.mutateAsync(text);
    return drafts;
  }

  async function handleAddMemories(memories: AddMemoryInput[]) {
    if (!album) return;
    clearErrors();
    const updated = await addMemories.mutateAsync({ albumId: album.id, expectedRevision: album.revision, input: { memories } });
    setQuickCaptureOpen(false);
    continueSession(updated);
  }

  async function moveMemory(memoryId: string, direction: -1 | 1) {
    if (!album) return;
    const index = orderedMemories.findIndex((memory) => memory.id === memoryId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= orderedMemories.length) return;
    const next = orderedMemories.map((memory) => memory.id);
    [next[index], next[target]] = [next[target]!, next[index]!];
    clearErrors();
    await reorder.mutateAsync({ albumId: album.id, expectedRevision: album.revision, memoryIds: next });
  }

  async function dropMemory(targetId: string) {
    if (!album || !draggedMemoryId || draggedMemoryId === targetId) return;
    const next = orderedMemories.map((memory) => memory.id).filter((id) => id !== draggedMemoryId);
    next.splice(next.indexOf(targetId), 0, draggedMemoryId);
    setDraggedMemoryId(null);
    clearErrors();
    await reorder.mutateAsync({ albumId: album.id, expectedRevision: album.revision, memoryIds: next });
  }

  async function handleGenerateScreenplay() {
    if (!album) return;
    clearErrors();
    await generateScreenplay.mutateAsync({
      albumId: album.id,
      expectedRevision: album.revision,
      input: { directorIntent: directorIntent.trim().length >= 2 ? directorIntent.trim() : DEFAULT_DIRECTOR_INTENT },
    });
    setMode('screenplay');
  }

  async function handleAskDirector() {
    if (!album) return;
    clearErrors();
    await askDirector(album);
  }

  async function handleAnswer(noteId: string, answer: SessionAnswer) {
    if (!album) return;
    clearErrors();
    const updated = await answerDirectorNote.mutateAsync({
      albumId: album.id,
      expectedRevision: album.revision,
      noteId,
      input: { response: answer.response, asMemory: answer.asMemoryTitle ? { title: answer.asMemoryTitle } : null },
    });
    continueSession(updated);
  }

  async function handleSkip(noteId: string) {
    if (!album) return;
    clearErrors();
    const updated = await dismissDirectorNote.mutateAsync({ albumId: album.id, expectedRevision: album.revision, noteId });
    continueSession(updated);
  }

  async function handleReviewLine(sceneId: string, lineIndex: number, review: LineReview) {
    if (!album) return;
    clearErrors();
    await reviewLine.mutateAsync({ albumId: album.id, expectedRevision: album.revision, input: { ...review, sceneId, lineIndex } });
  }

  const ignore = () => undefined;

  if (remembering) {
    return albumsQuery.isPending ? (
      <main className="haze grid min-h-screen place-items-center"><LoaderCircle className="animate-spin text-[var(--haze-soft)]" aria-label="Loading" /></main>
    ) : (
      <RememberFlow
        albumId={flowAlbumId}
        onAlbumCreated={setPickedAlbumId}
        onOpenStudio={(view) => {
          clearErrors();
          if (flowAlbumId) setAlbumId(flowAlbumId);
          setMode(view);
          setRemembering(false);
        }}
      />
    );
  }

  return (
    <main className="min-h-screen bg-[#0b0d12] text-[#f5f1e8]">
      <div className="studio-shell mx-auto min-h-screen max-w-[1800px] lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className={`fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r border-white/8 bg-[#0d1017]/98 px-5 py-6 backdrop-blur-xl transition-transform lg:static lg:w-auto lg:translate-x-0 ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="flex items-center justify-between px-1">
            <BrandMark />
            <button className="icon-button lg:hidden" onClick={() => setMobileNavOpen(false)} aria-label="Close albums"><X size={17} /></button>
          </div>

          <div className="mt-10 flex items-center justify-between px-2">
            <p className="eyebrow">Albums</p>
            <button className="icon-button !size-8" onClick={() => setAlbumComposerOpen(true)} aria-label="Create album"><Plus size={15} /></button>
          </div>
          <div className="mt-4 space-y-2">
            {(albumsQuery.data ?? [{ ...demoAlbum, memoryCount: demoAlbum.memories.length }]).map((summary) => (
              <div key={summary.id} className="group relative">
                <button
                  onClick={() => {
                    selectAlbum(summary.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full rounded-2xl border p-4 pr-11 text-left transition ${summary.id === albumId ? 'border-amber-100/15 bg-white/[0.055]' : 'border-transparent hover:bg-white/[0.035]'}`}
                >
                  <span className="block font-serif text-[0.98rem] leading-5 text-white/90">{summary.title}</span>
                  <span className="mt-2 flex items-center gap-2 text-[0.67rem] uppercase tracking-[0.11em] text-white/30"><Layers3 size={12} />{summary.memoryCount} memories</span>
                </button>
                {albumsQuery.data ? (
                  <button
                    onClick={() => setAlbumToDelete(summary)}
                    aria-label={`Delete ${summary.title}`}
                    className="absolute right-2 top-3 grid size-8 place-items-center rounded-full text-white/30 transition hover:bg-rose-300/10 hover:text-rose-200 focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                  >
                    <Trash2 size={14} />
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          <button onClick={() => setAlbumComposerOpen(true)} className="mt-5 flex items-center justify-center gap-2 rounded-2xl border border-dashed border-white/12 px-4 py-3 text-xs text-white/45 transition hover:border-amber-100/25 hover:text-amber-50"><Plus size={14} />New album</button>

          <p className="mt-auto px-2 text-xs leading-5 text-white/28">Albums hold memories. The director asks about them, and the timeline order shapes every screenplay.</p>
        </aside>

        <section className="min-w-0">
          <header className="sticky top-0 z-30 flex min-h-20 items-center justify-between gap-4 border-b border-white/7 bg-[#0b0d12]/88 px-4 py-3 backdrop-blur-xl md:px-8 xl:px-10">
            <div className="flex min-w-0 items-center gap-4">
              <button className="icon-button shrink-0 lg:hidden" onClick={() => setMobileNavOpen(true)} aria-label="Open albums"><Menu size={17} /></button>
              <div className="min-w-0">
                <p className="eyebrow">{MODE_LABELS[mode]}</p>
                <p className="mt-1 truncate font-serif text-base text-white/85">{album?.title ?? 'Loading album…'}</p>
              </div>
            </div>

            <div className="rounded-full border border-white/10 bg-black/20 p-1 sm:flex" role="tablist" aria-label="Album view">
              <ModeButton active={false} onClick={() => setRemembering(true)} icon={<Feather size={14} />} label="Remember one" />
              <ModeButton active={mode === 'session'} onClick={() => setMode('session')} icon={<Sparkles size={14} />} label="Questions" />
              <ModeButton active={mode === 'timeline'} onClick={() => setMode('timeline')} icon={<CalendarDays size={14} />} label="Timeline" />
              <ModeButton active={mode === 'screenplay'} onClick={() => setMode('screenplay')} icon={<Clapperboard size={14} />} label="Screenplay" />
            </div>

            <button onClick={() => setMemoryComposer('new')} disabled={!album} className="studio-button studio-button-light"><Plus size={15} /><span className="hidden sm:inline">Add memory</span></button>
          </header>

          {activeError ? (
            <div role="alert" className="mx-4 mt-4 flex items-start justify-between gap-4 rounded-xl border border-rose-300/20 bg-rose-300/8 px-4 py-3 text-sm text-rose-100 md:mx-8 xl:mx-10">
              <span>{activeError.message}</span>
              <button className="shrink-0 text-rose-100/60 transition hover:text-rose-100" onClick={clearErrors} aria-label="Dismiss error"><X size={15} /></button>
            </div>
          ) : null}

          {noAlbums ? (
            <div className="grid min-h-[70vh] place-items-center px-4 text-center">
              <div>
                <p className="font-serif text-2xl text-white/80">No albums yet</p>
                <p className="mt-3 text-sm text-white/40">Start an album to collect memories for a screenplay.</p>
                <button onClick={() => setAlbumComposerOpen(true)} className="studio-button studio-button-gold mt-6"><Plus size={15} />New album</button>
              </div>
            </div>
          ) : !album ? (
            <div className="grid min-h-[70vh] place-items-center text-white/40"><LoaderCircle className="animate-spin" /></div>
          ) : mode === 'session' ? (
            <SessionView
              album={album}
              directing={directAlbum.isPending}
              answering={answerDirectorNote.isPending}
              dismissing={dismissDirectorNote.isPending}
              generating={generateScreenplay.isPending}
              uploadingPhoto={uploadPhoto.isPending}
              onAskMore={() => void handleAskDirector().catch(ignore)}
              onAnswer={(noteId, answer) => void handleAnswer(noteId, answer).catch(ignore)}
              onSkip={(noteId) => void handleSkip(noteId).catch(ignore)}
              onTellMemory={() => setQuickCaptureOpen(true)}
              onStartFromPhoto={(photo) => void handleStartFromPhoto(photo).catch(ignore)}
              onGenerate={() => void handleGenerateScreenplay().catch(ignore)}
            />
          ) : mode === 'timeline' ? (
            <TimelineView
              album={album}
              memories={orderedMemories}
              draggedMemoryId={draggedMemoryId}
              setDraggedMemoryId={setDraggedMemoryId}
              onDrop={(id) => void dropMemory(id).catch(ignore)}
              onMove={(id, direction) => void moveMemory(id, direction).catch(ignore)}
              onEdit={setMemoryComposer}
              onAdd={() => setMemoryComposer('new')}
              onGenerate={() => void handleGenerateScreenplay().catch(ignore)}
              directorIntent={directorIntent}
              onDirectorIntentChange={setDirectorIntent}
              onOpenSession={() => setMode('session')}
              generating={generateScreenplay.isPending}
            />
          ) : (
            <ScreenplayView
              key={`${album.id}-${album.screenplay?.id ?? 'none'}`}
              album={album}
              stale={screenplayStale}
              onGenerate={() => void handleGenerateScreenplay().catch(ignore)}
              generating={generateScreenplay.isPending}
              onBack={() => setMode('timeline')}
              onReviewLine={handleReviewLine}
              reviewing={reviewLine.isPending}
            />
          )}
        </section>
      </div>

      {albumComposerOpen ? <AlbumComposer pending={createAlbum.isPending} onClose={() => setAlbumComposerOpen(false)} onSave={(input) => handleCreateAlbum(input).catch(ignore)} /> : null}
      {quickCaptureOpen ? (
        <QuickCapture
          splitting={draftMemories.isPending}
          adding={addMemories.isPending}
          onSplit={handleSplitMemories}
          onAdd={handleAddMemories}
          onClose={() => setQuickCaptureOpen(false)}
        />
      ) : null}
      {albumToDelete ? (
        <DeleteAlbumDialog
          album={albumToDelete}
          pending={deleteAlbum.isPending}
          error={deleteAlbum.error?.message ?? null}
          onClose={() => {
            deleteAlbum.reset();
            setAlbumToDelete(null);
          }}
          onConfirm={() => void handleDeleteAlbum(albumToDelete).catch(ignore)}
        />
      ) : null}
      {memoryComposer && album ? (
        <MemoryComposer
          memory={memoryComposer === 'new' ? null : memoryComposer}
          initialPhotoId={composerPhotoId}
          pending={addMemory.isPending || updateMemory.isPending}
          uploading={uploadPhoto.isPending}
          onUploadPhoto={(photo) => uploadPhoto.mutateAsync(photo)}
          onClose={closeMemoryComposer}
          onSave={(input) => handleMemorySave(input).catch(ignore)}
        />
      ) : null}
    </main>
  );
}
