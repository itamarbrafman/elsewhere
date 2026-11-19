import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoAlbum, type AddMemoryInput, type MemoryAlbum } from '@elsewhere/contracts';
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
            lines: [{ type: 'action' as const, text: memory.sourceText }],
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
  await screen.findByRole('heading', { name: title });
}

function timelineTitles() {
  return screen.getAllByRole('article').map((article) => within(article).getByRole('heading').textContent);
}

describe('narrative studio', () => {
  it('adds memories, reorders them, and builds a screenplay from that order', async () => {
    const user = userEvent.setup();
    render(
      <AppProviders>
        <NarrativeStudio />
      </AppProviders>,
    );

    await screen.findByText('Add the first memory');
    await addMemoryThroughForm(user, 'Leaving home', 'I packed the car at six while my sister slept.');
    await addMemoryThroughForm(user, 'The beach', 'We reached the beach by noon and she stayed in the car.');
    expect(timelineTitles()).toEqual(['Leaving home', 'The beach']);

    await user.click(screen.getAllByRole('button', { name: /move memory later/i })[0]!);
    await waitFor(() => expect(timelineTitles()).toEqual(['The beach', 'Leaving home']));
    expect(service.reorderMemories).toHaveBeenCalledWith(album.id, { memoryIds: ['memory-2', 'memory-1'] }, 3);

    await user.type(screen.getByLabelText('Director intention'), 'Keep it light.');
    await user.click(screen.getByRole('button', { name: /generate screenplay/i }));

    await screen.findByRole('heading', { name: 'TEST ALBUM' });
    expect(service.generateScreenplay).toHaveBeenCalledWith(album.id, { directorIntent: 'Keep it light.' }, 4);
    expect(screen.getAllByText(/^\d\. /).map((node) => node.textContent)).toEqual(['1. The beach', '2. Leaving home']);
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
    await screen.findByText('Add the first memory');
    await addMemoryThroughForm(user, 'One', 'The first remembered moment of the day.');
    await addMemoryThroughForm(user, 'Two', 'The second remembered moment of the day.');

    await user.click(screen.getByRole('button', { name: /generate screenplay/i }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Ollama is not reachable.');
    await user.click(screen.getByRole('button', { name: /dismiss error/i }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reloads the album when a change conflicts with a newer revision', async () => {
    const user = userEvent.setup();
    render(
      <AppProviders>
        <NarrativeStudio />
      </AppProviders>,
    );
    await screen.findByText('Add the first memory');
    await addMemoryThroughForm(user, 'One', 'The first remembered moment of the day.');
    await addMemoryThroughForm(user, 'Two', 'The second remembered moment of the day.');

    const loadsBefore = vi.mocked(service.getAlbum).mock.calls.length;
    vi.mocked(service.reorderMemories).mockImplementationOnce(async () => {
      bump({ title: 'Renamed in another tab' });
      throw new ApiError('This album changed somewhere else, so this change was not saved.', 409);
    });
    await user.click(screen.getAllByRole('button', { name: /move memory later/i })[0]!);

    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'This album changed somewhere else, so this change was not saved.');
    await waitFor(() => expect(vi.mocked(service.getAlbum).mock.calls.length).toBeGreaterThan(loadsBefore));
    expect(await screen.findByRole('heading', { level: 1, name: 'Renamed in another tab' })).toBeTruthy();
  });
});
