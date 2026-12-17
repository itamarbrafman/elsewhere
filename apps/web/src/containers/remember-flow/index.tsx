'use client';

import { useState } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import { DreamSky } from '@/components/common/dream-sky';
import { HazeHeader } from '@/components/common/haze-header';
import {
  MAX_SESSION_QUESTIONS,
  addMemoryInputSchema,
  isNotebookBehind,
  isStoryStale,
  type DirectorNote,
  type MemoryAlbum,
  type RecentMemory,
} from '@elsewhere/contracts';
import {
  useAddMemory,
  useAlbum,
  useAlbums,
  useAnswerDirectorNote,
  useAnswerNotQuite,
  useAskNextQuestion,
  useBuildNotebook,
  useCreateAlbum,
  useDismissDirectorNote,
  useLoadAlbum,
  useRecentMemories,
  useReviewNotebookLine,
  useTellStory,
  useUpdateNotebookPerson,
} from '@/hooks/use-narrative-studio';
import { MemoryBreadcrumbs } from './components/memory-breadcrumbs';
import { NotebookPage } from './components/notebook-page';
import { QuestionStep } from './components/question-step';
import { ShareStep, type AlbumChoiceValue } from './components/share-step';
import { StoryPage } from './components/story-page';
import { navigate, type AppRoute, type MemoryStage, type StudioView } from '@/hooks/use-app-route';

export const DEFAULT_ALBUM = { title: 'Memories', theme: 'Memories shared one at a time' };

export type { StudioView } from '@/hooks/use-app-route';

const SESSION_EXCLUDED = new Set<DirectorNote['approach']>(['correction', 'confirmation', 'not_quite']);

function sessionNotes(album: MemoryAlbum, memoryId: string) {
  return album.directorNotes.filter((note) => note.memoryId === memoryId && !SESSION_EXCLUDED.has(note.approach));
}

/** A short title from the person's first words, so sharing a memory never asks for a form. */
function titleFrom(text: string) {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const title = words.slice(0, 6).join(' ').replace(/[.,;:!?]+$/, '').slice(0, 138).trim();
  if (title.length < 2) return 'A memory';
  return words.length > 6 || title.length === 138 ? `${title}…` : title;
}

export function RememberFlow({
  route,
  albumId: defaultAlbumId,
  onAlbumChosen,
  onOpenStudio,
}: {
  route: Extract<AppRoute, { kind: 'share' | 'memory' }>;
  albumId: string | null;
  onAlbumChosen: (albumId: string) => void;
  onOpenStudio: (view: StudioView) => void;
}) {
  const open = route.kind === 'memory' ? route : null;
  const memoryId = open?.memoryId ?? null;
  const stage = open?.stage ?? 'questions';
  const albumId = open?.albumId ?? defaultAlbumId;
  // The album the person came from is chosen in advance, so they know where the memory will go.
  const startIn = route.kind === 'share' ? route.into : null;
  const [keepGoing, setKeepGoing] = useState(false);

  const albumQuery = useAlbum(albumId ?? '');
  const albumsQuery = useAlbums();
  const recentQuery = useRecentMemories();
  const loadAlbum = useLoadAlbum();
  const createAlbum = useCreateAlbum();
  const addMemory = useAddMemory();
  const askNext = useAskNextQuestion();
  const answer = useAnswerDirectorNote();
  const dismiss = useDismissDirectorNote();
  const buildNotebook = useBuildNotebook();
  const reviewLine = useReviewNotebookLine();
  const answerNotQuite = useAnswerNotQuite();
  const updatePerson = useUpdateNotebookPerson();
  const tellStory = useTellStory();
  const mutations = [createAlbum, addMemory, askNext, answer, dismiss, buildNotebook, reviewLine, answerNotQuite, updatePerson, tellStory];
  const [openError, setOpenError] = useState<Error | null>(null);
  const error = albumQuery.error ?? openError ?? mutations.find((mutation) => mutation.error)?.error ?? null;

  const album = albumId ? (albumQuery.data ?? null) : null;
  const shelves = (albumsQuery.data ?? []).filter((summary) => summary.title !== DEFAULT_ALBUM.title);
  const startAlbum = albumsQuery.data?.find((summary) => summary.id === startIn) ?? null;
  const memory = album?.memories.find((item) => item.id === memoryId) ?? null;
  const notebook = album?.notebooks.find((item) => item.memoryId === memoryId) ?? null;
  const notes = album && memoryId ? sessionNotes(album, memoryId) : [];
  const question = notes.find((note) => note.status === 'open') ?? null;
  const answered = notes.filter((note) => note.status === 'answered').length;

  function clearErrors() {
    setOpenError(null);
    for (const mutation of mutations) mutation.reset();
  }

  function ask(target: MemoryAlbum, id: string) {
    return askNext.mutateAsync({ albumId: target.id, memoryId: id, expectedRevision: target.revision });
  }

  async function share(text: string, choice: AlbumChoiceValue | null) {
    clearErrors();
    // Checked before any album is created, so a memory that cannot be kept never leaves an empty album behind.
    const parsed = addMemoryInputSchema.safeParse({ title: titleFrom(text), sourceText: text });
    if (!parsed.success) throw new Error('This memory is too long to keep in one piece. Try telling it in under 8,000 characters.');
    const scattered = albumsQuery.data?.find((summary) => summary.title === DEFAULT_ALBUM.title);
    const defaultLogline = 'A chapter waiting to reveal its dramatic shape.';
    const target =
      choice?.kind === 'existing'
        ? { id: choice.album.id, revision: choice.album.revision }
        : !choice && scattered
          ? { id: scattered.id, revision: scattered.revision }
          : await createAlbum.mutateAsync(
              choice ? { title: choice.title.trim(), theme: choice.title.trim(), logline: defaultLogline } : { ...DEFAULT_ALBUM, logline: defaultLogline },
            );
    const updated = await addMemory.mutateAsync({ albumId: target.id, expectedRevision: target.revision, input: parsed.data });
    onAlbumChosen(updated.id);
    const added = [...updated.memories].sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0]!;
    setKeepGoing(false);
    navigate({ kind: 'memory', albumId: updated.id, memoryId: added.id, stage: 'questions' });
    await ask(updated, added.id);
  }

  async function continueAfter(updated: MemoryAlbum) {
    if (!memoryId) return;
    const count = sessionNotes(updated, memoryId).filter((note) => note.status === 'answered').length;
    if (count < MAX_SESSION_QUESTIONS || keepGoing) await ask(updated, memoryId);
  }

  async function handleAnswer(noteId: string, response: string) {
    if (!album) return;
    clearErrors();
    const updated = await answer.mutateAsync({ albumId: album.id, noteId, expectedRevision: album.revision, input: { response, asMemory: null } });
    await continueAfter(updated);
  }

  async function handleSkip(noteId: string) {
    if (!album) return;
    clearErrors();
    const updated = await dismiss.mutateAsync({ albumId: album.id, noteId, expectedRevision: album.revision });
    await continueAfter(updated);
  }

  async function showNotebook() {
    if (!album || !memoryId) return;
    clearErrors();
    if (!notebook || isNotebookBehind(album, notebook)) {
      await buildNotebook.mutateAsync({ albumId: album.id, memoryId, expectedRevision: album.revision });
    }
    go('notebook');
  }

  async function rewriteNotebook() {
    if (!album || !memoryId) return;
    clearErrors();
    await buildNotebook.mutateAsync({ albumId: album.id, memoryId, expectedRevision: album.revision });
  }

  async function showStory() {
    if (!album || !memoryId || !notebook) return;
    clearErrors();
    if (!notebook.story || isStoryStale(notebook)) {
      await tellStory.mutateAsync({ albumId: album.id, memoryId, expectedRevision: album.revision });
    }
    go('story');
  }

  // The notebook is behind what was remembered: write it again, then tell the story from the new notebook.
  async function rewriteStory() {
    if (!album || !memoryId) return;
    clearErrors();
    const updated = await buildNotebook.mutateAsync({ albumId: album.id, memoryId, expectedRevision: album.revision });
    await tellStory.mutateAsync({ albumId: updated.id, memoryId, expectedRevision: updated.revision });
  }

  async function retellStory() {
    if (!album || !memoryId) return;
    clearErrors();
    await tellStory.mutateAsync({ albumId: album.id, memoryId, expectedRevision: album.revision });
  }

  async function openMemory(recent: RecentMemory) {
    clearErrors();
    const target = recent.albumId === album?.id ? album : await loadAlbum(recent.albumId);
    onAlbumChosen(target.id);
    const hasNotebook = target.notebooks.some((item) => item.memoryId === recent.memoryId);
    setKeepGoing(false);
    navigate({ kind: 'memory', albumId: target.id, memoryId: recent.memoryId, stage: hasNotebook ? 'notebook' : 'questions' });
    if (!hasNotebook && !sessionNotes(target, recent.memoryId).some((note) => note.status === 'open')) {
      await ask(target, recent.memoryId);
    }
  }

  function go(next: MemoryStage) {
    if (album && memoryId) navigate({ kind: 'memory', albumId: album.id, memoryId, stage: next });
  }

  function startOver() {
    clearErrors();
    navigate({ kind: 'share', into: null });
  }

  const ignore = () => undefined;
  const lineAction = (lineId: string, action: 'not-quite' | 'remove' | 'true') => {
    if (!album || !memoryId) return Promise.resolve();
    clearErrors();
    return reviewLine.mutateAsync({ albumId: album.id, memoryId, lineId, action, expectedRevision: album.revision });
  };

  return (
    <main className={memory ? 'haze haze-studio' : 'haze'}>
      {memory ? <DreamSky calm /> : null}
      <HazeHeader
        onHome={startOver}
        items={[
          { label: 'Albums and timeline', onSelect: () => onOpenStudio('timeline') },
          { label: 'Screenplay', onSelect: () => onOpenStudio('screenplay') },
          { label: 'Between the memories', onSelect: () => onOpenStudio('session') },
        ]}
      />

      {error ? (
        <div role="alert" className="haze-alert">
          <span>{error.message}</span>
          <button onClick={clearErrors} aria-label="Dismiss error"><X size={15} /></button>
        </div>
      ) : null}

      {album && memory ? <MemoryBreadcrumbs album={album} memory={memory} stage={stage} /> : null}

      {albumId && albumQuery.isPending ? (
        <div className="grid min-h-[60vh] place-items-center text-[var(--haze-soft)]"><LoaderCircle className="animate-spin" aria-label="Loading" /></div>
      ) : !memory ? (
        <ShareStep
          key={startIn ?? 'none'}
          initialChoice={startAlbum && startAlbum.title !== DEFAULT_ALBUM.title ? { kind: 'existing', album: startAlbum } : null}
          albums={shelves}
          earlier={recentQuery.data ?? []}
          pending={createAlbum.isPending || addMemory.isPending || askNext.isPending}
          onShare={(text, choice) => void share(text, choice).catch((cause: Error) => setOpenError(cause))}
          onOpen={(recent) => void openMemory(recent).catch((cause: Error) => setOpenError(cause))}
        />
      ) : stage === 'story' && notebook?.story ? (
        <StoryPage
          story={notebook.story}
          behind={album ? isNotebookBehind(album, notebook) : false}
          stale={isStoryStale(notebook)}
          telling={buildNotebook.isPending || tellStory.isPending}
          onRewrite={() => void rewriteStory().catch(ignore)}
          onTellAgain={() => void retellStory().catch(ignore)}
          onBack={() => go('notebook')}
        />
      ) : stage !== 'questions' && notebook && album ? (
        <NotebookPage
          notebook={notebook}
          behind={isNotebookBehind(album, notebook)}
          pending={reviewLine.isPending || answerNotQuite.isPending || updatePerson.isPending}
          telling={tellStory.isPending}
          rewriting={buildNotebook.isPending}
          onLine={lineAction}
          onAnswerNotQuite={(lineId, response) =>
            answerNotQuite.mutateAsync({ albumId: album.id, memoryId: memory.id, lineId, input: { response }, expectedRevision: album.revision })
          }
          onPerson={(input) => updatePerson.mutateAsync({ albumId: album.id, memoryId: memory.id, input, expectedRevision: album.revision })}
          onTellStory={() => void showStory().catch(ignore)}
          onRewrite={() => void rewriteNotebook().catch(ignore)}
          onKeepRemembering={() => {
            go('questions');
            setKeepGoing(true);
            if (!question) void ask(album, memory.id).catch(ignore);
          }}
        />
      ) : (
        <QuestionStep
          memory={memory}
          question={question}
          answered={answered}
          asking={askNext.isPending}
          answering={answer.isPending || dismiss.isPending}
          building={buildNotebook.isPending}
          onAnswer={handleAnswer}
          onSkip={(noteId) => void handleSkip(noteId).catch(ignore)}
          onKeepGoing={() => {
            setKeepGoing(true);
            if (album) void ask(album, memory.id).catch(ignore);
          }}
          onShowNotebook={() => void showNotebook().catch(ignore)}
        />
      )}
    </main>
  );
}
