import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addMemoryInputSchema, demoAlbum, type AddMemoryInput, type MemoryAlbum } from '@elsewhere/contracts';
import { AppProviders } from '@/components/providers/app-providers';
import * as service from '@/services/album-service';
import { ApiError } from '@/services/album-service';
import { NarrativeStudio } from '.';

vi.mock('@/services/album-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/album-service')>();
  return { ...Object.fromEntries(Object.keys(actual).map((key) => [key, vi.fn()])), ApiError: actual.ApiError };
});

let album: MemoryAlbum;

function snapshot() {
  return structuredClone(album);
}

function bump(next: Partial<MemoryAlbum>) {
  album = { ...album, ...next, revision: album.revision + 1, status: 'assembling' };
  return snapshot();
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  album = {
    ...structuredClone(demoAlbum),
    title: 'Test album',
    revision: 1,
    status: 'assembling',
    memories: [],
    directorNotes: [],
    analysis: null,
    screenplay: null,
    previousScreenplays: [],
  };
  vi.mocked(service.getAlbum).mockImplementation(async () => snapshot());
  vi.mocked(service.listAlbums).mockImplementation(async () => [{ ...snapshot(), memoryCount: album.memories.length }]);
  vi.mocked(service.addMemory).mockImplementation(async (_albumId, input: AddMemoryInput) => {
    const now = new Date().toISOString();
    const memory = {
      id: `memory-${album.memories.length + 1}`,
      albumId: album.id,
      ...input,
      position: album.memories.length,
      createdAt: now,
      updatedAt: now,
    };
    return bump({ memories: [...album.memories, memory] });
  });
  vi.mocked(service.reorderMemories).mockImplementation(async (_albumId, { memoryIds }) =>
    bump({
      memories: memoryIds.map((id, position) => ({ ...album.memories.find((memory) => memory.id === id)!, position })),
    }),
  );
  vi.mocked(service.generateScreenplay).mockImplementation(async (_albumId, input) => {
    album = {
      ...album,
      status: 'screenplay',
      screenplay: {
        id: `screenplay-${album.revision}`,
        albumId: album.id,
        albumRevision: album.revision,
        title: 'TEST ALBUM',
        episodeTitle: 'Pilot',
        logline: 'A test logline.',
        seriesPromise: 'A test promise.',
        directorIntent: input.directorIntent,
        createdAt: new Date().toISOString(),
        notebookRevisions: {},
        scenes: [...album.memories]
          .sort((left, right) => left.position - right.position)
          .map((memory, index) => ({
            id: `scene-${index + 1}`,
            sequence: index + 1,
            title: memory.title,
            slugline: 'EXT. SOMEWHERE — DAY',
            sourceMemoryIds: [memory.id],
            emotionalTurn: 'A turn.',
            visualMotif: 'A motif.',
            groundedDetails: [],
            illustrationPrompt: 'A brief.',
            lines: [{ type: 'action' as const, text: memory.sourceText, provenance: 'remembered' as const }],
          })),
      },
    };
    return snapshot();
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

async function addMemoryThroughForm(user: ReturnType<typeof userEvent.setup>, title: string, sourceText: string) {
  await user.click(screen.getAllByRole('button', { name: /add memory/i })[0]!);
  await user.type(screen.getByPlaceholderText('Breakfast at dawn'), title);
  await user.type(screen.getByPlaceholderText(/tell the memory simply/i), sourceText);
  await user.click(screen.getByRole('button', { name: /add to timeline/i }));
  await within(await screen.findByRole('list', { name: 'Memory timeline' })).findByRole('button', { name: title });
}

async function openStudio(user: ReturnType<typeof userEvent.setup>, item: RegExp) {
  await user.click(await screen.findByRole('button', { name: 'Open menu' }));
  await user.click(screen.getByRole('button', { name: item }));
}

async function openTimeline(user: ReturnType<typeof userEvent.setup>) {
  await openStudio(user, /albums and timeline/i);
  await screen.findByText('Add the first memory');
}

function renderStudio() {
  return render(
    <AppProviders>
      <NarrativeStudio />
    </AppProviders>,
  );
}

function openNote(question: string, relatedMemoryIds: string[]) {
  const now = new Date().toISOString();
  return {
    id: `note-${question.length}`,
    type: 'missing_scene' as const,
    question,
    whyItMatters: 'It matters.',
    relatedMemoryIds,
    approach: 'transition' as const,
    observation: 'Something is missing.',
    priority: 1,
    status: 'open' as const,
    response: null,
    becameMemoryId: null,
    memoryId: null,
    createdAt: now,
    updatedAt: now,
  };
}

function seedMemory(id: string, title: string, position: number) {
  const now = new Date().toISOString();
  return { ...structuredClone(demoAlbum.memories[0]!), id, title, sourceText: `${title} happened.`, position, createdAt: now, updatedAt: now };
}

function timelineTitles() {
  return within(screen.getByRole('list', { name: 'Memory timeline' }))
    .getAllByRole('button')
    .map((point) => point.getAttribute('aria-label'));
}

describe('narrative studio', () => {
  it('adds memories, reorders them, and builds a screenplay from that order', async () => {
    const user = userEvent.setup();
    render(
      <AppProviders>
        <NarrativeStudio />
      </AppProviders>,
    );

    await openTimeline(user);
    await addMemoryThroughForm(user, 'Leaving home', 'I packed the car at six while my sister slept.');
    await addMemoryThroughForm(user, 'The beach', 'We reached the beach by noon and she stayed in the car.');
    expect(timelineTitles()).toEqual(['Leaving home', 'The beach']);

    expect(screen.getByText('Choose a memory on the timeline to open it.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Leaving home' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Leaving home' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /move memory later/i }));
    await waitFor(() => expect(timelineTitles()).toEqual(['The beach', 'Leaving home']));
    expect(service.reorderMemories).toHaveBeenCalledWith(album.id, { memoryIds: ['memory-2', 'memory-1'] }, 3);

    expect(screen.queryByLabelText('Director intention')).toBeNull();
    await user.click(screen.getByRole('button', { name: /write the screenplay/i }));
    const dialog = screen.getByRole('dialog', { name: 'Write the screenplay' });
    await user.type(within(dialog).getByLabelText('Director intention'), 'Keep it light.');
    await user.click(within(dialog).getByRole('button', { name: 'Write it' }));

    await screen.findByRole('heading', { name: 'TEST ALBUM' });
    expect(service.generateScreenplay).toHaveBeenCalledWith(album.id, { directorIntent: 'Keep it light.' }, 4);
    expect(screen.getAllByText(/^\d\. /).map((node) => node.textContent)).toEqual(['1. The beach', '2. Leaving home']);
  });

  it('deletes an album after confirming and shows the empty state', async () => {
    const user = userEvent.setup();
    let deleted = false;
    vi.mocked(service.listAlbums).mockImplementation(async () => (deleted ? [] : [{ ...snapshot(), memoryCount: album.memories.length }]));
    vi.mocked(service.deleteAlbum).mockImplementation(async () => {
      deleted = true;
    });
    render(
      <AppProviders>
        <NarrativeStudio />
      </AppProviders>,
    );

    await openStudio(user, /albums and timeline/i);
    await user.hover(await screen.findByRole('button', { name: 'Test album', pressed: true }));
    await user.click(screen.getByRole('button', { name: 'Delete Test album' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(service.deleteAlbum).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete Test album' }));
    await user.click(screen.getByRole('button', { name: /^delete album$/i }));
    expect(service.deleteAlbum).toHaveBeenCalledWith(album.id);
    await screen.findByText('No albums yet');
    expect(screen.queryByRole('button', { name: 'Delete Test album' })).toBeNull();
  });

  it('shows an API error and clears it when dismissed', async () => {
    vi.mocked(service.generateScreenplay).mockRejectedValue(new Error('Ollama is not reachable.'));
    album.memories = [];
    const user = userEvent.setup();
    render(
      <AppProviders>
        <NarrativeStudio />
      </AppProviders>,
    );
    await openTimeline(user);
    await addMemoryThroughForm(user, 'One', 'The first remembered moment of the day.');
    await addMemoryThroughForm(user, 'Two', 'The second remembered moment of the day.');

    await user.click(screen.getByRole('button', { name: /write the screenplay/i }));
    expect(service.generateScreenplay).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Write it' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Ollama is not reachable.');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reloads the album when a change conflicts with a newer revision', async () => {
    const user = userEvent.setup();
    render(
      <AppProviders>
        <NarrativeStudio />
      </AppProviders>,
    );
    await openTimeline(user);
    await addMemoryThroughForm(user, 'One', 'The first remembered moment of the day.');
    await addMemoryThroughForm(user, 'Two', 'The second remembered moment of the day.');

    const loadsBefore = vi.mocked(service.getAlbum).mock.calls.length;
    vi.mocked(service.reorderMemories).mockImplementationOnce(async () => {
      bump({ title: 'Renamed in another tab' });
      throw new ApiError('This album changed somewhere else, so this change was not saved.', 409);
    });
    await user.click(screen.getByRole('button', { name: 'One' }));
    await user.click(screen.getByRole('button', { name: /move memory later/i }));

    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'This album changed somewhere else, so this change was not saved.');
    await waitFor(() => expect(vi.mocked(service.getAlbum).mock.calls.length).toBeGreaterThan(loadsBefore));
    expect(await screen.findByRole('heading', { level: 1, name: 'Renamed in another tab' })).toBeTruthy();
  });

  it('deletes one memory from the timeline after confirming', async () => {
    album.memories = [seedMemory('memory-1', 'The station', 0), seedMemory('memory-2', 'The bus', 1)];
    vi.mocked(service.deleteMemory).mockImplementation(async (_albumId, memoryId) =>
      bump({ memories: album.memories.filter((memory) => memory.id !== memoryId).map((memory, position) => ({ ...memory, position })) }),
    );
    const user = userEvent.setup();
    renderStudio();
    await openStudio(user, /albums and timeline/i);

    await user.click(await screen.findByRole('button', { name: 'The station' }));
    await user.click(screen.getByRole('button', { name: /delete this memory/i }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(service.deleteMemory).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /delete this memory/i }));
    await user.click(screen.getByRole('button', { name: /^delete memory$/i }));
    expect(service.deleteMemory).toHaveBeenCalledWith(album.id, 'memory-1', 1);
    await waitFor(() => expect(timelineTitles()).toEqual(['The bus']));
    expect(screen.getByText('Choose a memory on the timeline to open it.')).toBeTruthy();
  });

  it('edits an answer given to the director from the opened memory', async () => {
    album.memories = [seedMemory('memory-1', 'The station', 0)];
    const written = '2026-01-01T00:00:00.000Z';
    album.directorNotes = [{ ...openNote('What was the light like?', ['memory-1']), status: 'answered', response: 'Grey and low.', updatedAt: written }];
    album.memories[0]!.updatedAt = written;
    album.notebooks = [{ ...structuredClone(demoAlbum.notebooks[0]!), memoryId: 'memory-1', story: null, updatedAt: written }];
    vi.mocked(service.editDirectorAnswer).mockImplementation(async (_albumId, noteId, { response }) =>
      bump({ directorNotes: album.directorNotes.map((note) => (note.id === noteId ? { ...note, response, updatedAt: new Date().toISOString() } : note)) }),
    );
    vi.mocked(service.buildNotebook).mockImplementation(async () =>
      bump({ notebooks: album.notebooks.map((notebook) => ({ ...notebook, revision: notebook.revision + 1, updatedAt: new Date().toISOString() })) }),
    );
    const user = userEvent.setup();
    renderStudio();
    await openStudio(user, /albums and timeline/i);

    await user.click(await screen.findByRole('button', { name: 'The station' }));
    expect(screen.getByRole('button', { name: /open the notebook/i })).toBeTruthy();
    await user.click(screen.getByText('1 answer to the director'));
    await user.click(screen.getByRole('button', { name: 'Edit your answer to “What was the light like?”' }));
    const field = screen.getByRole('textbox', { name: 'Your answer' });
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    await user.clear(field);
    await user.type(field, 'Grey, then gold over the tracks.');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(service.editDirectorAnswer).toHaveBeenCalledWith(album.id, album.directorNotes[0]!.id, { response: 'Grey, then gold over the tracks.' }, 1);
    expect(await screen.findByText('Grey, then gold over the tracks.')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Your answer' })).toBeNull();

    expect(screen.getByText('You have remembered more since the notebook was written.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /write the notebook again/i }));
    expect(service.buildNotebook).toHaveBeenCalledWith(album.id, 'memory-1', 2);
    await waitFor(() => expect(window.location.pathname).toBe(`/albums/${album.id}/memories/memory-1/notebook`));
  });

  it('offers to tell a story again when the notebook moved on after it', async () => {
    album.memories = [seedMemory('memory-1', 'The station', 0)];
    const later = new Date(Date.now() + 1000).toISOString();
    const story = { notebookRevision: 1, title: 'The station', paragraphs: ['You wait on the platform.'], createdAt: later };
    album.notebooks = [{ ...structuredClone(demoAlbum.notebooks[0]!), memoryId: 'memory-1', revision: 2, story, updatedAt: later }];
    vi.mocked(service.tellStory).mockImplementation(async () =>
      bump({ notebooks: album.notebooks.map((notebook) => ({ ...notebook, story: { ...story, notebookRevision: 2 } })) }),
    );
    const user = userEvent.setup();
    renderStudio();
    await openStudio(user, /albums and timeline/i);

    await user.click(await screen.findByRole('button', { name: 'The station' }));
    expect(screen.getByText('You have remembered more since the story was written.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /open the notebook/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /read the story/i })).toBeNull();
    await user.click(screen.getByRole('button', { name: /tell the story again/i }));
    expect(service.tellStory).toHaveBeenCalledWith(album.id, 'memory-1', 1);
    await waitFor(() => expect(window.location.pathname).toBe(`/albums/${album.id}/memories/memory-1/story`));
  });

  it('offers Edit only on answers that can be changed from the album page', async () => {
    album.memories = [seedMemory('memory-1', 'The station', 0)];
    album.directorNotes = [
      { ...openNote('What was the light like?', ['memory-1']), id: 'answer', status: 'answered', response: 'Grey and low.', memoryId: 'memory-1' },
      { ...openNote('Not quite (about: “It rained.”)', ['memory-1']), id: 'fix', approach: 'correction', status: 'answered', response: 'It was snowing.', memoryId: 'memory-1' },
    ];
    const user = userEvent.setup();
    renderStudio();
    await openStudio(user, /albums and timeline/i);

    await user.click(await screen.findByRole('button', { name: 'The station' }));
    await user.click(screen.getByText('2 answers to the director'));
    expect(screen.getByRole('button', { name: 'Edit your answer to “What was the light like?”' })).toBeTruthy();
    expect(screen.getByText('It was snowing.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Edit your answer/ })).toHaveLength(1);
  });

  it('hides the album trash until the real albums have loaded', async () => {
    let resolveAlbums: (value: Awaited<ReturnType<typeof service.listAlbums>>) => void = () => undefined;
    vi.mocked(service.listAlbums).mockImplementation(() => new Promise((resolve) => { resolveAlbums = resolve; }));
    window.history.replaceState(null, '', '/albums');
    renderStudio();

    await screen.findByRole('navigation', { name: 'Albums' });
    expect(screen.queryByRole('button', { name: /^Delete / })).toBeNull();
    resolveAlbums([{ ...snapshot(), memoryCount: 0 }]);
    expect(await screen.findByRole('button', { name: 'Delete Test album' })).toBeTruthy();
  });

  it('opens a memory’s notebook, or its remembering session, from the timeline', async () => {
    album.memories = [seedMemory('memory-1', 'The station', 0), seedMemory('memory-2', 'The bus', 1)];
    album.notebooks = [{ ...structuredClone(demoAlbum.notebooks[0]!), memoryId: 'memory-1', story: null, updatedAt: new Date(Date.now() + 1000).toISOString() }];
    const user = userEvent.setup();
    renderStudio();
    await openStudio(user, /albums and timeline/i);

    await user.click(await screen.findByRole('button', { name: 'The bus' }));
    expect(screen.queryByRole('button', { name: /open the notebook/i })).toBeNull();
    expect(screen.getByRole('button', { name: /start its remembering session/i })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'The station' }));
    expect(screen.queryByRole('button', { name: /read the story/i })).toBeNull();
    await user.click(screen.getByRole('button', { name: /open the notebook/i }));
    expect(window.location.pathname).toBe(`/albums/${album.id}/memories/memory-1/notebook`);
  });

  it('asks the director’s questions one at a time and can turn an answer into its own memory', async () => {
    album.memories = [seedMemory('memory-1', 'The station', 0)];
    album.directorNotes = [openNote('What happened on the way home?', ['memory-1'])];
    vi.mocked(service.answerDirectorNote).mockImplementation(async (_albumId, noteId, input) => {
      const notes = album.directorNotes.map((note) => (note.id === noteId ? { ...note, status: 'answered' as const, response: input.response } : note));
      return bump({ directorNotes: notes, memories: [...album.memories, seedMemory('memory-2', input.asMemory!.title, 1)] });
    });
    vi.mocked(service.directAlbum).mockImplementation(async () => {
      album = { ...album, status: 'directing', directorNotes: [...album.directorNotes, openNote('Who was waiting for you?', ['memory-2'])] };
      return snapshot();
    });
    const user = userEvent.setup();
    renderStudio();
    await openStudio(user, /between the memories/i);

    expect(await screen.findByText('What happened on the way home?')).toBeTruthy();
    await user.type(screen.getByLabelText('Your answer'), 'We walked along the river without talking.');
    await user.click(screen.getByLabelText(/moment of its own/i));
    await user.type(screen.getByLabelText('Title for the new memory'), 'River walk');
    await user.click(screen.getByRole('button', { name: 'Add to the timeline' }));

    expect(await screen.findByText('Who was waiting for you?')).toBeTruthy();
    expect(service.answerDirectorNote).toHaveBeenCalledWith(
      album.id,
      expect.any(String),
      { response: 'We walked along the river without talking.', asMemory: { title: 'River walk' } },
      1,
    );
    expect(service.directAlbum).toHaveBeenCalledWith(album.id, 2);
    expect(screen.getAllByText('River walk').length).toBeGreaterThan(0);
  });

  it('keeps a memory’s remembering-session question out of the questions between the memories', async () => {
    album.memories = [seedMemory('memory-1', 'The station', 0)];
    album.directorNotes = [
      { ...openNote('What did the platform smell like?', ['memory-1']), id: 'session-note', memoryId: 'memory-1' },
      { ...openNote('Who was waiting for you at home?', ['memory-1']), id: 'album-note' },
    ];
    const user = userEvent.setup();
    renderStudio();
    await openStudio(user, /albums and timeline/i);
    expect(await screen.findByRole('button', { name: /1 question from the director/i })).toBeTruthy();

    await openStudio(user, /between the memories/i);
    expect(await screen.findByText('Who was waiting for you at home?')).toBeTruthy();
    expect(screen.queryByText('What did the platform smell like?')).toBeNull();
  });

  it('splits quick capture into drafts and adds only the chosen ones', async () => {
    vi.mocked(service.draftMemories).mockResolvedValue({
      drafts: [
        addMemoryInputSchema.parse({ title: 'The drive', sourceText: 'We drove to the coast.' }),
        addMemoryInputSchema.parse({ title: 'The blackout', sourceText: 'The power went out.' }),
      ],
    });
    vi.mocked(service.addMemories).mockImplementation(async (_albumId, { memories }) =>
      bump({ memories: memories.map((memory, index) => ({ ...seedMemory(`memory-${index + 1}`, memory.title, index), ...memory })) }),
    );
    vi.mocked(service.directAlbum).mockImplementation(async () => snapshot());
    const user = userEvent.setup();
    renderStudio();
    await openStudio(user, /between the memories/i);

    await user.click(await screen.findByRole('button', { name: /tell a memory/i }));
    await user.type(screen.getByLabelText('Everything you remember'), 'We drove to the coast.\n\nThe power went out.');
    await user.click(screen.getByRole('button', { name: /split into memories/i }));
    await user.click(await screen.findByLabelText('Include The blackout'));
    await user.click(screen.getByRole('button', { name: 'Add 1 memory' }));

    await waitFor(() => expect(service.addMemories).toHaveBeenCalledTimes(1));
    expect(vi.mocked(service.addMemories).mock.calls[0]![1].memories.map((memory) => memory.title)).toEqual(['The drive']);
    await waitFor(() => expect(service.directAlbum).toHaveBeenCalled());
  });

  it('lets the user correct an imagined screenplay line', async () => {
    const memory = seedMemory('memory-1', 'The station', 0);
    album.memories = [memory, seedMemory('memory-2', 'The roof', 1)];
    album.screenplay = {
      ...structuredClone(demoAlbum.screenplay!),
      albumId: album.id,
      albumRevision: album.revision,
      scenes: [
        {
          ...structuredClone(demoAlbum.screenplay!.scenes[0]!),
          id: 'scene-1',
          lines: [
            { type: 'action', text: 'The train leaves.', provenance: 'remembered' },
            { type: 'dialogue', character: 'MAYA', parenthetical: null, text: 'I said yes to London.', provenance: 'imagined' },
          ],
        },
      ],
    };
    vi.mocked(service.reviewScreenplayLine).mockImplementation(async () => snapshot());
    const user = userEvent.setup();
    renderStudio();

    await openStudio(user, /^screenplay$/i);
    expect(await screen.findByText(/1 remembered/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Imagined line/ }));
    await user.click(screen.getByRole('button', { name: 'Not quite' }));
    await user.type(screen.getByRole('textbox'), 'I took the job in Lisbon.');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(service.reviewScreenplayLine).toHaveBeenCalledWith(
        album.id,
        { action: 'correct', text: 'I took the job in Lisbon.', sceneId: 'scene-1', lineIndex: 1 },
        1,
      ),
    );
  });
});
