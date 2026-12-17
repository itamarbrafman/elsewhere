import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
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

async function share(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Share one memory.'), 'Grandma gave me her coat on the bakery steps.');
  await user.click(screen.getByRole('button', { name: 'Begin' }));
}

async function shareAndAnswer(user: ReturnType<typeof userEvent.setup>, answers: number) {
  await share(user);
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

  it('keeps each page in the address bar so back and forward work', async () => {
    const user = userEvent.setup();
    renderFlow();
    await shareAndAnswer(user, 0);
    expect(await screen.findByLabelText('Question 1?')).toBeTruthy();
    expect(window.location.pathname).toBe('/albums/album-memories/memories/memory-1');

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    await user.click(screen.getByRole('button', { name: 'Screenplay' }));
    await waitFor(() => expect(window.location.pathname).toBe('/albums/album-memories/screenplay'));

    window.history.back();
    expect(await screen.findByLabelText('Question 1?')).toBeTruthy();
    window.history.back();
    expect(await screen.findByLabelText('Share one memory.')).toBeTruthy();
    window.history.forward();
    expect(await screen.findByLabelText('Question 1?')).toBeTruthy();
  });

  it('can choose the album before Begin, so the memory goes straight there', async () => {
    const midburn = { ...snapshot(), id: 'album-midburn', title: 'midburn 2026', revision: 11, memoryCount: 3 };
    vi.mocked(service.listAlbums).mockImplementation(async () => [{ ...snapshot(), memoryCount: 0 }, midburn]);
    vi.mocked(service.addMemory).mockImplementation(async (_albumId, input: AddMemoryInput) => {
      album = { ...album, id: 'album-midburn', title: 'midburn 2026', revision: 12, memories: [{ id: 'memory-1', albumId: 'album-midburn', ...input, position: 0, createdAt: now(), updatedAt: now() }] };
      return snapshot();
    });
    const user = userEvent.setup();
    renderFlow();

    await user.click(await screen.findByRole('button', { name: 'You can choose a memory album if you want.' }));
    await user.click(within(screen.getByRole('group', { name: 'Keep this memory in' })).getByRole('button', { name: 'midburn 2026' }));
    expect(screen.getByText(/Keeping it in/).textContent).toContain('midburn 2026');
    await user.type(screen.getByLabelText('Share one memory.'), 'Grandma gave me her coat on the bakery steps.');
    await user.click(screen.getByRole('button', { name: 'Begin' }));

    await waitFor(() => expect(service.addMemory).toHaveBeenCalledWith('album-midburn', expect.anything(), 11));
    expect(await screen.findByLabelText('Question 1?')).toBeTruthy();
  });

  it('can name a new album before Begin', async () => {
    vi.mocked(service.createAlbum).mockImplementation(async (input) => {
      album = { ...album, id: 'album-new', title: input.title, revision: 1 };
      return snapshot();
    });
    const user = userEvent.setup();
    renderFlow();

    await user.click(await screen.findByRole('button', { name: 'You can choose a memory album if you want.' }));
    await user.click(screen.getByRole('button', { name: '+ New album' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('New album name')));
    await user.type(screen.getByLabelText('Share one memory.'), 'Grandma gave me her coat on the bakery steps.');
    expect((screen.getByRole('button', { name: 'Begin' }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText('New album name'), 'Grandma');
    await user.click(screen.getByRole('button', { name: 'Begin' }));

    await waitFor(() => expect(service.createAlbum).toHaveBeenCalledWith(expect.objectContaining({ title: 'Grandma' })));
    expect(service.addMemory).toHaveBeenCalledWith('album-new', expect.anything(), 1);
  });

  it('keeps the memory with the scattered memories when no album is chosen', async () => {
    const midburn = { ...snapshot(), id: 'album-midburn', title: 'midburn 2026', revision: 11, memoryCount: 3 };
    vi.mocked(service.listAlbums).mockImplementation(async () => [{ ...snapshot(), memoryCount: 0 }, midburn]);
    const user = userEvent.setup();
    renderFlow();
    await share(user);
    await waitFor(() => expect(service.addMemory).toHaveBeenCalledWith('album-memories', expect.anything(), 1));
    expect(service.createAlbum).not.toHaveBeenCalled();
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

  it('leads back from a story through breadcrumbs to the memory open on its album timeline', async () => {
    album.memories = [{ ...structuredClone(demoAlbum.memories[0]!), id: 'memory-1', albumId: album.id, title: 'The bakery steps', position: 0 }];
    album.notebooks = [{ ...notebook(), story: { notebookRevision: 1, title: 'The Coat She Gave You', paragraphs: ['You sit on the bakery steps.'], createdAt: now() } }];
    window.history.replaceState(null, '', '/albums/album-memories/memories/memory-1/story');
    Element.prototype.scrollIntoView = vi.fn();
    const user = userEvent.setup();
    renderFlow();

    const trail = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(within(trail).getByText('Story').getAttribute('aria-current')).toBe('page');
    await user.click(within(trail).getByRole('button', { name: 'Notebook' }));
    expect(window.location.pathname).toBe('/albums/album-memories/memories/memory-1/notebook');

    await user.click(within(await screen.findByRole('navigation', { name: 'Breadcrumb' })).getByRole('button', { name: 'The bakery steps' }));
    expect(window.location.pathname + window.location.search).toBe('/albums/album-memories?memory=memory-1');
    expect(await screen.findByRole('heading', { level: 2, name: 'The bakery steps' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'The bakery steps', expanded: true })).toBeTruthy();
  });

  it('offers to write a story again, notebook first, when more was remembered after it', async () => {
    const written = '2026-01-01T00:00:00.000Z';
    album.memories = [{ ...structuredClone(demoAlbum.memories[0]!), id: 'memory-1', albumId: album.id, title: 'The bakery steps', position: 0, updatedAt: written }];
    album.notebooks = [{ ...notebook(), updatedAt: written, story: { notebookRevision: 1, title: 'The Coat She Gave You', paragraphs: ['You sit on the bakery steps.'], createdAt: written } }];
    album.directorNotes = [
      { id: 'note-edited', type: 'context', approach: 'light', question: 'Was it cold?', whyItMatters: '', observation: '', relatedMemoryIds: ['memory-1'], memoryId: 'memory-1', priority: 1, status: 'answered', response: 'Freezing.', becameMemoryId: null, createdAt: written, updatedAt: now() },
    ];
    vi.mocked(service.buildNotebook).mockImplementation(async () => bump({ notebooks: [{ ...album.notebooks[0]!, revision: 2, updatedAt: now() }] }, false));
    vi.mocked(service.tellStory).mockImplementation(async () =>
      bump({ notebooks: [{ ...album.notebooks[0]!, story: { notebookRevision: 2, title: 'The Coat She Gave You', paragraphs: ['It is freezing on the bakery steps.'], createdAt: now() } }] }, false),
    );
    window.history.replaceState(null, '', '/albums/album-memories/memories/memory-1/story');
    const user = userEvent.setup();
    renderFlow();

    expect(await screen.findByText(/You have remembered more since this was written\./)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Write it again' }));
    await waitFor(() => expect(service.tellStory).toHaveBeenCalledWith('album-memories', 'memory-1', 1));
    expect(service.buildNotebook).toHaveBeenCalledWith('album-memories', 'memory-1', 1);
    expect(await screen.findByText('It is freezing on the bakery steps.')).toBeTruthy();
    expect(screen.queryByText(/You have remembered more/)).toBeNull();
  });

  it('offers to ask again when the director could not ask', async () => {
    vi.mocked(service.askNextQuestion).mockRejectedValueOnce(new Error('Ollama returned invalid structured output twice.'));
    const user = userEvent.setup();
    renderFlow();
    await share(user);

    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('invalid structured output'));
    await user.click(screen.getByRole('button', { name: 'Ask me another question' }));
    expect(await screen.findByLabelText(/^Question \d\?$/)).toBeTruthy();
  });

  it('lists recent memories from every album, filters them by album, and opens one in its own album', async () => {
    const midburn: MemoryAlbum = {
      ...snapshot(),
      id: 'album-midburn',
      title: 'midburn 2026',
      revision: 16,
      memories: [{ ...structuredClone(demoAlbum.memories[0]!), id: 'memory-talk', albumId: 'album-midburn', title: 'The short talk', position: 0 }],
      directorNotes: [],
      notebooks: [],
    };
    vi.mocked(service.listAlbums).mockResolvedValue([{ ...snapshot(), memoryCount: 1 }, { ...midburn, memoryCount: 1 }]);
    vi.mocked(service.getAlbum).mockImplementation(async (albumId) => (albumId === 'album-midburn' ? structuredClone(midburn) : snapshot()));
    vi.mocked(service.listRecentMemories).mockResolvedValue([
      { albumId: 'album-midburn', albumTitle: 'midburn 2026', memoryId: 'memory-talk', title: 'The short talk', createdAt: now(), hasNotebook: false },
      { albumId: 'album-memories', albumTitle: 'Memories', memoryId: 'memory-coat', title: 'The coat', createdAt: now(), hasNotebook: false },
    ]);
    vi.mocked(service.askNextQuestion).mockImplementation(async (albumId, memoryId) => {
      expect(albumId).toBe('album-midburn');
      const note = { id: 'note-talk', type: 'context' as const, approach: 'light' as const, question: 'What was the light like in the tent?', whyItMatters: '', observation: '', relatedMemoryIds: [memoryId], memoryId, priority: 1, status: 'open' as const, response: null, becameMemoryId: null, createdAt: now(), updatedAt: now() };
      midburn.directorNotes = [note];
      return structuredClone(midburn);
    });
    const user = userEvent.setup();
    renderFlow();

    expect(await screen.findByRole('button', { name: 'The coat' })).toBeTruthy();
    await user.click(within(screen.getByRole('group', { name: 'Show memories from' })).getByRole('button', { name: 'midburn 2026' }));
    expect(screen.queryByRole('button', { name: 'The coat' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'The short talk' }));
    expect(await screen.findByLabelText('What was the light like in the tent?')).toBeTruthy();
    expect(service.askNextQuestion).toHaveBeenCalledWith('album-midburn', 'memory-talk', 16);
    expect(window.localStorage.getItem('elsewhere.album')).toBe('album-midburn');
  });

  it('opens the studio on the album chosen before a reload', async () => {
    window.localStorage.setItem('elsewhere.album', 'album-midburn');
    const midburn = { ...snapshot(), id: 'album-midburn', title: 'midburn 2026', revision: 16 };
    vi.mocked(service.listAlbums).mockResolvedValue([{ ...snapshot(), memoryCount: 0 }, { ...midburn, memoryCount: 0 }]);
    vi.mocked(service.getAlbum).mockImplementation(async (albumId) => (albumId === 'album-midburn' ? structuredClone(midburn) : snapshot()));
    const user = userEvent.setup();
    renderFlow();

    await user.click(await screen.findByRole('button', { name: 'Open menu' }));
    await user.click(screen.getByRole('button', { name: /albums and timeline/i }));
    await waitFor(() => expect(service.getAlbum).toHaveBeenCalledWith('album-midburn'));
    expect((await screen.findAllByText('midburn 2026')).length).toBeGreaterThan(0);
  });
});

