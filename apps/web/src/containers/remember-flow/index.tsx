'use client';

import { useState } from 'react';
import { LoaderCircle, Menu, X } from 'lucide-react';
import {
  MAX_SESSION_QUESTIONS,
  addMemoryInputSchema,
  isNotebookBehind,
  isStoryStale,
  type DirectorNote,
  type MemoryAlbum,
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
  useReviewNotebookLine,
  useTellStory,
  useUpdateNotebookPerson,
} from '@/hooks/use-narrative-studio';
import { AlbumChoice, type AlbumChoiceValue } from './components/album-choice';
import { NotebookPage } from './components/notebook-page';
import { QuestionStep } from './components/question-step';
import { ShareStep } from './components/share-step';
import { StoryPage } from './components/story-page';

export const DEFAULT_ALBUM = { title: 'Memories', theme: 'Memories shared one at a time' };

export type StudioView = 'timeline' | 'screenplay' | 'session';
type Stage = 'questions' | 'notebook' | 'story';

const SESSION_EXCLUDED = new Set<DirectorNote['approach']>(['correction', 'confirmation', 'not_quite']);

function sessionNotes(album: MemoryAlbum, memoryId: string) {
  return album.directorNotes.filter((note) => note.memoryId === memoryId && !SESSION_EXCLUDED.has(note.approach));
}

/** A short title from the person's first words, so sharing a memory never asks for a form. */
function titleFrom(text: string) {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const title = words.slice(0, 6).join(' ').replace(/[.,;:!?]+$/, '');
  return words.length > 6 ? `${title}…` : title;
}

export function RememberFlow({
  albumId,
  onAlbumChosen,
  onOpenStudio,
}: {
  albumId: string | null;
  onAlbumChosen: (albumId: string) => void;
  onOpenStudio: (view: StudioView) => void;
}) {
  const [memoryId, setMemoryId] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>('questions');
  const [keepGoing, setKeepGoing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // The shared memory waits here while the person chooses which album it belongs to.
  const [draft, setDraft] = useState<string | null>(null);
  const [lastDraft, setLastDraft] = useState('');

  const albumQuery = useAlbum(albumId ?? '');
  const albumsQuery = useAlbums();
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
  const error = albumQuery.error ?? mutations.find((mutation) => mutation.error)?.error ?? null;

  const album = albumId ? (albumQuery.data ?? null) : null;
  const memory = album?.memories.find((item) => item.id === memoryId) ?? null;
  const notebook = album?.notebooks.find((item) => item.memoryId === memoryId) ?? null;
  const notes = album && memoryId ? sessionNotes(album, memoryId) : [];
  const question = notes.find((note) => note.status === 'open') ?? null;
  const answered = notes.filter((note) => note.status === 'answered').length;

  function clearErrors() {
    for (const mutation of mutations) mutation.reset();
  }

  function ask(target: MemoryAlbum, id: string) {
    return askNext.mutateAsync({ albumId: target.id, memoryId: id, expectedRevision: target.revision });
  }

  async function share(text: string, choice: AlbumChoiceValue) {
    clearErrors();
    const scattered = albumsQuery.data?.find((summary) => summary.title === DEFAULT_ALBUM.title);
    const defaultLogline = 'A chapter waiting to reveal its dramatic shape.';
    const target =
      choice.kind === 'existing'
        ? { id: choice.album.id, revision: choice.album.revision }
        : choice.kind === 'scattered' && scattered
          ? { id: scattered.id, revision: scattered.revision }
          : await createAlbum.mutateAsync(
              choice.kind === 'new' ? { title: choice.title, theme: choice.title, logline: defaultLogline } : { ...DEFAULT_ALBUM, logline: defaultLogline },
            );
    const input = addMemoryInputSchema.parse({ title: titleFrom(text), sourceText: text });
    const updated = await addMemory.mutateAsync({ albumId: target.id, expectedRevision: target.revision, input });
    onAlbumChosen(updated.id);
    const added = [...updated.memories].sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0]!;
    setDraft(null);
    setLastDraft('');
    setMemoryId(added.id);
    setStage('questions');
    setKeepGoing(false);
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
    setStage('notebook');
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
    setStage('story');
  }

  async function retellStory() {
    if (!album || !memoryId) return;
    clearErrors();
    await tellStory.mutateAsync({ albumId: album.id, memoryId, expectedRevision: album.revision });
  }

  function openMemory(id: string) {
    clearErrors();
    setMemoryId(id);
    setKeepGoing(false);
    setStage(album?.notebooks.some((item) => item.memoryId === id) ? 'notebook' : 'questions');
    const target = album;
    if (target && !target.notebooks.some((item) => item.memoryId === id) && !sessionNotes(target, id).some((note) => note.status === 'open')) {
      void ask(target, id).catch(() => undefined);
    }
  }

  function startOver() {
    clearErrors();
    setDraft(null);
    setMemoryId(null);
    setStage('questions');
  }

  const ignore = () => undefined;
  const lineAction = (lineId: string, action: 'not-quite' | 'remove' | 'true') => {
    if (!album || !memoryId) return Promise.resolve();
    clearErrors();
    return reviewLine.mutateAsync({ albumId: album.id, memoryId, lineId, action, expectedRevision: album.revision });
  };

  return (
    <main className="haze">
      <header className="relative z-20 flex items-center justify-between px-5 py-5 md:px-8">
        <button className="haze-wordmark" onClick={startOver}>Elsewhere</button>
        <button className="haze-icon" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}>
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
        {menuOpen ? (
          <nav className="haze-menu haze-in" aria-label="More">
            <button onClick={() => onOpenStudio('timeline')}>Albums and timeline</button>
            <button onClick={() => onOpenStudio('screenplay')}>Screenplay</button>
            <button onClick={() => onOpenStudio('session')}>Questions across an album</button>
          </nav>
        ) : null}
      </header>

      {error ? (
        <div role="alert" className="haze-alert">
          <span>{error.message}</span>
          <button onClick={clearErrors} aria-label="Dismiss error"><X size={15} /></button>
        </div>
      ) : null}

      {albumId && albumQuery.isPending ? (
        <div className="grid min-h-[60vh] place-items-center text-[var(--haze-soft)]"><LoaderCircle className="animate-spin" aria-label="Loading" /></div>
      ) : !memory && draft !== null ? (
        <AlbumChoice
          albums={(albumsQuery.data ?? []).filter((summary) => summary.title !== DEFAULT_ALBUM.title)}
          pending={createAlbum.isPending || addMemory.isPending || askNext.isPending}
          onChoose={(choice) => void share(draft, choice).catch(ignore)}
          onBack={() => {
            setLastDraft(draft);
            setDraft(null);
          }}
        />
      ) : !memory ? (
        <ShareStep
          initialText={lastDraft}
          earlier={[...(album?.memories ?? [])].sort((left, right) => right.createdAt.localeCompare(left.createdAt))}
          onShare={setDraft}
          onOpen={openMemory}
        />
      ) : stage === 'story' && notebook?.story ? (
        <StoryPage
          story={notebook.story}
          stale={isStoryStale(notebook)}
          telling={tellStory.isPending}
          onTellAgain={() => void retellStory().catch(ignore)}
          onBack={() => setStage('notebook')}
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
            setStage('questions');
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
