'use client';

import { useMemo, useState } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import {
  demoAlbum,
  isAlbumQuestion,
  type AddMemoryInput,
  type AlbumSummary,
  type AlbumMemory,
  type MemoryAlbum,
} from '@elsewhere/contracts';
import { HazeHeader } from '@/components/common/haze-header';
import { DreamSky } from '@/components/common/dream-sky';
import { DEFAULT_ALBUM, RememberFlow } from '@/containers/remember-flow';
import { navigate, useAppRoute, type StudioView } from '@/hooks/use-app-route';
import { useRememberedAlbum } from '@/hooks/use-remembered-album';
import { SessionView, type SessionAnswer } from './components/session-view';
import { TimelineView } from './components/timeline-view';
import { ScreenplayView, type LineReview } from './components/screenplay-view';
import { MemoryComposer } from './components/memory-composer';
import { AlbumComposer } from './components/album-composer';
import { DeleteAlbumDialog } from './components/delete-album-dialog';
import { DeleteMemoryDialog } from './components/delete-memory-dialog';
import { QuickCapture } from './components/quick-capture';
import { AlbumShelf } from './components/album-shelf';
import { WriteScreenplayDialog } from './components/write-screenplay-dialog';
import {
  useAddMemories,
  useAddMemory,
  useAlbum,
  useAlbums,
  useAnswerDirectorNote,
  useBuildNotebook,
  useCreateAlbum,
  useDeleteAlbum,
  useDeleteMemory,
  useDirectAlbum,
  useDismissDirectorNote,
  useDraftMemories,
  useEditDirectorAnswer,
  useGenerateScreenplay,
  useReorderMemories,
  useTellStory,
  useReviewScreenplayLine,
  useUpdateMemory,
  useUploadPhoto,
} from '@/hooks/use-narrative-studio';

const DEFAULT_DIRECTOR_INTENT = 'Build the screenplay directly from this ordered memory timeline.';

export function NarrativeStudio({ serverPath }: { serverPath?: string }) {
  const route = useAppRoute(serverPath);
  // The album the person last chose, remembered across reloads; otherwise new memories go to the default "Memories" album.
  const [pickedAlbumId, setPickedAlbumId] = useRememberedAlbum();
  const remembering = route.kind !== 'studio';
  const mode: StudioView = route.kind === 'studio' ? route.view : 'timeline';
  const selectedAlbumId = (route.kind === 'studio' ? route.albumId : null) ?? pickedAlbumId ?? demoAlbum.id;
  const [albumToDelete, setAlbumToDelete] = useState<AlbumSummary | null>(null);
  const [memoryToDelete, setMemoryToDelete] = useState<AlbumMemory | null>(null);
  const [albumComposerOpen, setAlbumComposerOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [memoryComposer, setMemoryComposer] = useState<AlbumMemory | 'new' | null>(null);
  const [composerPhotoId, setComposerPhotoId] = useState<string | null>(null);
  const [draggedMemoryId, setDraggedMemoryId] = useState<string | null>(null);
  const [writingScreenplay, setWritingScreenplay] = useState(false);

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
  const deleteMemory = useDeleteMemory();
  const reorder = useReorderMemories();
  const directAlbum = useDirectAlbum();
  const answerDirectorNote = useAnswerDirectorNote();
  const dismissDirectorNote = useDismissDirectorNote();
  const editDirectorAnswer = useEditDirectorAnswer();
  const buildNotebook = useBuildNotebook();
  const tellStory = useTellStory();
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
    deleteMemory,
    reorder,
    directAlbum,
    answerDirectorNote,
    dismissDirectorNote,
    buildNotebook,
    tellStory,
    generateScreenplay,
    reviewLine,
    draftMemories,
    uploadPhoto,
  ];
  const activeError = albumQuery.error ?? mutations.find((mutation) => mutation.error)?.error ?? null;

  function clearErrors() {
    for (const mutation of mutations) mutation.reset();
  }

  function setMode(view: StudioView) {
    navigate({ kind: 'studio', albumId: albumId || null, view });
  }

  function selectAlbum(id: string, view: StudioView = mode) {
    clearErrors();
    setPickedAlbumId(id);
    navigate({ kind: 'studio', albumId: id, view });
  }

  async function askDirector(target: MemoryAlbum) {
    await directAlbum.mutateAsync({ albumId: target.id, expectedRevision: target.revision });
  }

  // Keeps the session flowing: when a round of questions runs out, ask the director for the next round.
  function continueSession(updated: MemoryAlbum) {
    const hasOpenQuestion = updated.directorNotes.some((note) => note.status === 'open' && isAlbumQuestion(note));
    if (mode === 'session' && !hasOpenQuestion && updated.memories.length && !directAlbum.isPending) {
      void askDirector(updated).catch(() => undefined);
    }
  }

  async function handleCreateAlbum(input: { title: string; theme: string; logline: string }) {
    clearErrors();
    const created = await createAlbum.mutateAsync(input);
    selectAlbum(created.id, 'timeline');
    setAlbumComposerOpen(false);
  }

  async function handleDeleteAlbum(target: AlbumSummary) {
    clearErrors();
    await deleteAlbum.mutateAsync(target.id);
    setAlbumToDelete(null);
    if (target.id === albumId) navigate({ kind: 'studio', albumId: null, view: 'timeline' }, { replace: true });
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

  async function handleDeleteMemory(target: AlbumMemory) {
    if (!album) return;
    clearErrors();
    await deleteMemory.mutateAsync({ albumId: album.id, expectedRevision: album.revision, memoryId: target.id });
    setMemoryToDelete(null);
    if (route.kind === 'studio' && route.memoryId === target.id) navigate({ kind: 'studio', albumId: album.id, view: 'timeline' }, { replace: true, scroll: false });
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

  function openWriteScreenplay() {
    clearErrors();
    setWritingScreenplay(true);
  }

  async function handleGenerateScreenplay(directorIntent: string) {
    if (!album) return;
    clearErrors();
    await generateScreenplay.mutateAsync({
      albumId: album.id,
      expectedRevision: album.revision,
      input: { directorIntent: directorIntent.length >= 2 ? directorIntent : DEFAULT_DIRECTOR_INTENT },
    });
    setWritingScreenplay(false);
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

  async function handleEditAnswer(noteId: string, response: string) {
    if (!album) return;
    await editDirectorAnswer.mutateAsync({ albumId: album.id, expectedRevision: album.revision, noteId, response });
  }

  async function handleRewriteNotebook(memoryId: string) {
    if (!album) return;
    clearErrors();
    await buildNotebook.mutateAsync({ albumId: album.id, expectedRevision: album.revision, memoryId });
    navigate({ kind: 'memory', albumId: album.id, memoryId, stage: 'notebook' });
  }

  async function handleRetellStory(memoryId: string) {
    if (!album) return;
    clearErrors();
    await tellStory.mutateAsync({ albumId: album.id, expectedRevision: album.revision, memoryId });
    navigate({ kind: 'memory', albumId: album.id, memoryId, stage: 'story' });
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
      <main className="haze grid min-h-screen place-items-center"><DreamSky /><LoaderCircle className="animate-spin text-[var(--haze-soft)]" aria-label="Loading" /></main>
    ) : (
      <RememberFlow
        route={route}
        albumId={flowAlbumId}
        onAlbumChosen={setPickedAlbumId}
        onOpenStudio={(view) => {
          clearErrors();
          navigate({ kind: 'studio', albumId: flowAlbumId ?? (albumId || null), view });
        }}
      />
    );
  }


  const menu = [
    {
      label: 'Remember one memory',
      onSelect: () => navigate({ kind: 'share', into: albumId || null }),
    },
    { label: 'Albums and timeline', onSelect: () => setMode('timeline'), current: mode === 'timeline' },
    { label: 'Screenplay', onSelect: () => setMode('screenplay'), current: mode === 'screenplay' },
    { label: 'Between the memories', onSelect: () => setMode('session'), current: mode === 'session' },
  ];

  return (
    <main className="haze haze-studio">
      <DreamSky calm />
      <HazeHeader onHome={() => navigate({ kind: 'share', into: null })} items={menu} />

      {activeError && !writingScreenplay && !memoryToDelete ? (
        <div role="alert" className="haze-alert mb-6">
          <span>{activeError.message}</span>
          <button onClick={clearErrors} aria-label="Dismiss error"><X size={15} /></button>
        </div>
      ) : null}

      {noAlbums ? (
        <div className="grid min-h-[70vh] place-items-center px-5 text-center">
          <div className="haze-in">
            <p className="font-serif text-3xl">No albums yet</p>
            <p className="mt-3 text-sm text-[var(--haze-soft)]">An album gathers memories that belong together.</p>
            <button onClick={() => setAlbumComposerOpen(true)} className="haze-button mt-8">New album</button>
          </div>
        </div>
      ) : (
        <>
          {/* The shelf belongs to the album page; the pages below an album show breadcrumbs instead. */}
          {mode === 'timeline' ? (
            <AlbumShelf
              albums={albumsQuery.data ?? [{ ...demoAlbum, memoryCount: demoAlbum.memories.length }]}
              currentId={albumId}
              onSelect={selectAlbum}
              onNew={() => setAlbumComposerOpen(true)}
              onDelete={albumsQuery.data ? setAlbumToDelete : null}
            />
          ) : null}
          {!album ? (
            <div className="grid min-h-[60vh] place-items-center text-[var(--haze-soft)]"><LoaderCircle className="animate-spin" aria-label="Loading" /></div>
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
              onGenerate={openWriteScreenplay}
              onOpenAlbum={() => setMode('timeline')}
            />
          ) : mode === 'timeline' ? (
            <TimelineView
              album={album}
              memories={orderedMemories}
              draggedMemoryId={draggedMemoryId}
              setDraggedMemoryId={setDraggedMemoryId}
              onDrop={(id) => void dropMemory(id).catch(ignore)}
              onMove={(id, direction) => void moveMemory(id, direction).catch(ignore)}
              openMemoryId={route.kind === 'studio' ? (route.memoryId ?? null) : null}
              onToggleMemory={(memoryId) =>
                navigate({ kind: 'studio', albumId: album.id, view: 'timeline', ...(memoryId ? { memoryId } : {}) }, { replace: true, scroll: false })
              }
              onEdit={setMemoryComposer}
              onEditAnswer={handleEditAnswer}
              onRewriteNotebook={(memoryId) => void handleRewriteNotebook(memoryId).catch(ignore)}
              rewritingNotebookId={buildNotebook.isPending ? (buildNotebook.variables?.memoryId ?? null) : null}
              onRetellStory={(memoryId) => void handleRetellStory(memoryId).catch(ignore)}
              retellingStoryId={tellStory.isPending ? (tellStory.variables?.memoryId ?? null) : null}
              onDelete={(memory) => {
                deleteMemory.reset();
                setMemoryToDelete(memory);
              }}
              onOpenMemory={(memoryId, stage) => {
                clearErrors();
                setPickedAlbumId(album.id);
                navigate({ kind: 'memory', albumId: album.id, memoryId, stage });
              }}
              onAdd={() => setMemoryComposer('new')}
              onGenerate={openWriteScreenplay}
              onOpenSession={() => setMode('session')}
              generating={generateScreenplay.isPending}
            />
          ) : (
            <ScreenplayView
              key={`${album.id}-${album.screenplay?.id ?? 'none'}`}
              album={album}
              stale={screenplayStale}
              onGenerate={openWriteScreenplay}
              generating={generateScreenplay.isPending}
              onBack={() => setMode('timeline')}
              onReviewLine={handleReviewLine}
              reviewing={reviewLine.isPending}
            />
          )}
        </>
      )}

      {writingScreenplay && album ? (
        <WriteScreenplayDialog
          again={Boolean(album.screenplay)}
          memoryCount={orderedMemories.length}
          pending={generateScreenplay.isPending}
          error={generateScreenplay.error?.message ?? null}
          onClose={() => {
            generateScreenplay.reset();
            setWritingScreenplay(false);
          }}
          onWrite={(intent) => void handleGenerateScreenplay(intent).catch(ignore)}
        />
      ) : null}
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
      {memoryToDelete && album ? (
        <DeleteMemoryDialog
          album={album}
          memory={memoryToDelete}
          pending={deleteMemory.isPending}
          error={deleteMemory.error?.message ?? null}
          onClose={() => {
            deleteMemory.reset();
            setMemoryToDelete(null);
          }}
          onConfirm={() => void handleDeleteMemory(memoryToDelete).catch(ignore)}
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
