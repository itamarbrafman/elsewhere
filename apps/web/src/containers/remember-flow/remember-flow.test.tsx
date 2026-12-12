import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoAlbum, type AddMemoryInput, type MemoryAlbum, type MemoryNotebook } from '@elsewhere/contracts';
import { AppProviders } from '@/components/providers/app-providers';
import * as service from '@/services/album-service';
import { NarrativeStudio } from '@/containers/narrative-studio';

vi.mock('@/services/album-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/album-service')>();
  return { ...Object.fromEntries(Object.keys(actual).map((key) => [key, vi.fn()])), ApiError: actual.ApiError };
});

let album: MemoryAlbum;
const now = () => new Date().toISOString();
const snapshot = () => structuredClone(album);
function bump(next: Partial<MemoryAlbum>, sourceChange = true) {
  album = { ...album, ...next, revision: album.revision + (sourceChange ? 1 : 0) };
  return snapshot();
}

function notebook(): MemoryNotebook {
  return {
    memoryId: 'memory-1',
    revision: 1,
    title: 'The Coat She Gave You',
    people: ['Grandma'],
    moments: [
      {
        id: 'moment-1',
        lines: [
          { id: 'line-steps', text: 'You sit on the bakery steps.', certainty: 'remembered', elicited: false, review: null, spoken: null },
          { id: 'line-rain', text: 'Maybe it was raining.', certainty: 'hazy', elicited: false, review: null, spoken: null },
          { id: 'line-still', text: 'For a moment, nobody moves.', certainty: 'imagined', elicited: false, review: null, spoken: null },
        ],
      },
    ],
    removedLines: [],
    removedPeople: [],
    openQuestion: null,
    story: null,
    createdAt: now(),
    updatedAt: now(),
  };
}

beforeEach(() => {
  album = {
    ...structuredClone(demoAlbum),
    id: 'album-memories',
    title: 'Memories',
    revision: 1,
    memories: [],
    directorNotes: [],
    analysis: null,
    screenplay: null,
    previousScreenplays: [],
    notebooks: [],
    directorPrivate: [],
  };
  vi.mocked(service.listAlbums).mockImplementation(async () => [{ ...snapshot(), memoryCount: album.memories.length }]);
  vi.mocked(service.getAlbum).mockImplementation(async () => snapshot());
  vi.mocked(service.addMemory).mockImplementation(async (_albumId, input: AddMemoryInput) =>
    bump({ memories: [{ id: 'memory-1', albumId: album.id, ...input, position: 0, createdAt: now(), updatedAt: now() }] }),
  );
  let asked = 0;
  vi.mocked(service.askNextQuestion).mockImplementation(async (_albumId, memoryId) => {
    asked += 1;
    const note = {
      id: `note-${asked}`,
      type: 'context' as const,
      approach: 'light' as const,
      question: `Question ${asked}?`,
      whyItMatters: '',
      observation: '',
      relatedMemoryIds: [memoryId],
      memoryId,
      priority: 1,
      status: 'open' as const,
      response: null,
      becameMemoryId: null,
      createdAt: now(),
      updatedAt: now(),
    };
    return bump({ directorNotes: [...album.directorNotes, note] }, false);
  });
  vi.mocked(service.answerDirectorNote).mockImplementation(async (_albumId, noteId, input) =>
    bump({ directorNotes: album.directorNotes.map((note) => (note.id === noteId ? { ...note, status: 'answered' as const, response: input.response } : note)) }),
  );
  vi.mocked(service.buildNotebook).mockImplementation(async () => bump({ notebooks: [notebook()] }, false));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderFlow() {
  return render(
    <AppProviders>
      <NarrativeStudio />
    </AppProviders>,
  );
}

async function shareAndAnswer(user: ReturnType<typeof userEvent.setup>, answers: number) {
  await user.type(await screen.findByLabelText('Share one memory.'), 'Grandma gave me her coat on the bakery steps.');
  await user.click(screen.getByRole('button', { name: 'Begin' }));
  for (let index = 1; index <= answers; index += 1) {
    await user.type(await screen.findByLabelText(`Question ${index}?`), `Answer ${index}`);
    await user.click(screen.getByRole('button', { name: 'Answer' }));
  }
}

describe('the remembering flow', () => {
  it('shares one memory into the default album and asks one question at a time', async () => {
    const user = userEvent.setup();
    renderFlow();
    await shareAndAnswer(user, 1);

    expect(service.addMemory).toHaveBeenCalledWith(
      'album-memories',
      expect.objectContaining({ title: 'Grandma gave me her coat on…', sourceText: 'Grandma gave me her coat on the bakery steps.' }),
      1,
    );
    expect(service.askNextQuestion).toHaveBeenCalledWith('album-memories', 'memory-1', 2);
    expect(await screen.findByLabelText('Question 2?')).toBeTruthy();
    expect(service.answerDirectorNote).toHaveBeenCalledWith('album-memories', 'note-1', { response: 'Answer 1', asMemory: null }, 2);
    expect(screen.queryByRole('button', { name: 'See your notebook' })).toBeNull();
  });

  it('creates the Memories album when there is none yet', async () => {
    vi.mocked(service.listAlbums).mockResolvedValue([]);
    vi.mocked(service.createAlbum).mockImplementation(async () => snapshot());
    const user = userEvent.setup();
    renderFlow();
    await shareAndAnswer(user, 0);
    await waitFor(() => expect(service.createAlbum).toHaveBeenCalledWith(expect.objectContaining({ title: 'Memories' })));
  });

  it('offers the notebook after five answers, then corrects it line by line and tells the story', async () => {
    vi.mocked(service.reviewNotebookLine).mockImplementation(async (_albumId, _memoryId, lineId, action) => {
      const [current] = album.notebooks;
      if (action === 'not-quite') return bump({ notebooks: [{ ...current!, openQuestion: { lineId, question: 'What do you remember of it, even roughly?' } }] }, false);
      const moments = current!.moments.map((moment) => ({
        ...moment,
        lines:
          action === 'remove'
            ? moment.lines.filter((line) => line.id !== lineId)
            : moment.lines.map((line) => (line.id === lineId ? { ...line, certainty: 'remembered' as const, review: 'confirmed' as const } : line)),
      }));
      return bump({ notebooks: [{ ...current!, revision: current!.revision + 1, moments }] }, action === 'true');
    });
    vi.mocked(service.answerNotQuite).mockImplementation(async (_albumId, _memoryId, lineId, input) => {
      const [current] = album.notebooks;
      const moments = current!.moments.map((moment) => ({
        ...moment,
        lines: moment.lines.map((line) => (line.id === lineId ? { ...line, text: input.response, certainty: 'remembered' as const, review: 'corrected' as const } : line)),
      }));
      return bump({ notebooks: [{ ...current!, revision: current!.revision + 1, openQuestion: null, moments }] });
    });
    vi.mocked(service.tellStory).mockImplementation(async () => {
      const [current] = album.notebooks;
      const story = { notebookRevision: current!.revision, title: current!.title, paragraphs: ['You sit on the bakery steps.'], createdAt: now() };
      return bump({ notebooks: [{ ...current!, story }] }, false);
    });
    const user = userEvent.setup();
    renderFlow();
    await shareAndAnswer(user, 5);

    await user.click(await screen.findByRole('button', { name: 'See your notebook' }));
    expect(await screen.findByRole('heading', { name: 'The Coat She Gave You' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Grandma' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /For a moment, nobody moves\. \(imagined/ }));
    await user.click(screen.getByRole('button', { name: 'That’s true' }));
    await waitFor(() => expect(service.reviewNotebookLine).toHaveBeenCalledWith('album-memories', 'memory-1', 'line-still', 'true', 7));

    await user.click(screen.getByRole('button', { name: /Maybe it was raining\. \(hazy/ }));
    await user.click(screen.getByRole('button', { name: 'Not quite' }));
    await user.type(await screen.findByLabelText('What do you remember of it, even roughly?'), 'It was snowing.');
    await user.click(screen.getByRole('button', { name: 'That’s it' }));
    await waitFor(() => expect(service.answerNotQuite).toHaveBeenCalledWith('album-memories', 'memory-1', 'line-rain', { response: 'It was snowing.' }, 8));
    expect(await screen.findByRole('button', { name: /It was snowing\. \(remembered/ })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /You sit on the bakery steps\./ }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(service.reviewNotebookLine).toHaveBeenCalledWith('album-memories', 'memory-1', 'line-steps', 'remove', 9), { timeout: 2_000 });
    await waitFor(() => expect(screen.queryByRole('button', { name: /bakery steps/ })).toBeNull());

    await user.click(screen.getByRole('button', { name: 'Tell me the story' }));
    expect(await screen.findByText('You sit on the bakery steps.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to the notebook' })).toBeTruthy();
  });
});
