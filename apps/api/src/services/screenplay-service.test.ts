import { describe, expect, it, vi } from 'vitest';
import { addMemoryInputSchema, demoAlbum } from '@elsewhere/contracts';

const { runStructuredAgent } = vi.hoisted(() => ({ runStructuredAgent: vi.fn() }));

vi.mock('../config/env.js', () => ({ isAiEnabled: true }));
vi.mock('../agents/run-structured-agent.js', () => ({ runStructuredAgent }));

const { AlbumScreenplayService } = await import('./screenplay-service.js');
const { InMemoryAlbumRepository } = await import('../repositories/album-repository.js');
const { AlbumService } = await import('./album-service.js');

function scene(sourceMemoryIds: string[]) {
  return {
    title: 'Scene',
    slugline: 'INT. STATION — NIGHT',
    sourceMemoryIds,
    emotionalTurn: 'A turn.',
    visualMotif: 'A motif.',
    groundedDetails: ['A detail invented by the model'],
    illustrationPrompt: 'A brief.',
    lines: Array.from({ length: 5 }, () => ({ type: 'action' as const, text: 'Action.' })),
  };
}

function generated(scenes: object[]) {
  return { title: 'T', episodeTitle: 'E', logline: 'L', seriesPromise: 'S', scenes };
}

describe('AlbumScreenplayService with an AI provider', () => {
  it('refuses to save a screenplay whose scene cites no real memory', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    runStructuredAgent.mockResolvedValueOnce(generated([scene(['memory-platform']), scene(['memory-made-up'])]));

    await expect(new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' })).rejects.toMatchObject({
      statusCode: 502,
    });
    expect((await albums.findById(demoAlbum.id))?.screenplay?.id).toBe(demoAlbum.screenplay?.id);
  });

  it('keeps edits made while the screenplay was being generated', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    const albumService = new AlbumService(albums);
    runStructuredAgent.mockImplementationOnce(async () => {
      await albumService.addMemory(demoAlbum.id, {
        ...addMemoryInputSchema.parse({ title: 'Added meanwhile', sourceText: 'Added from another window during generation.' }),
      });
      return generated([scene(['memory-platform']), scene(['memory-rooftop'])]);
    });

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' }, 3);

    expect(album.memories.map((memory) => memory.title)).toContain('Added meanwhile');
    expect(album.revision).toBe(4);
    expect(album.screenplay?.albumRevision).toBe(3);
    expect(album.status).toBe('assembling');
    expect((await albums.findById(demoAlbum.id))?.memories).toHaveLength(4);
  });

  it('refuses to start from an outdated revision', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    const callsBefore = runStructuredAgent.mock.calls.length;
    await expect(new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' }, 2)).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(runStructuredAgent.mock.calls.length).toBe(callsBefore);
  });

  it('drops unknown memory ids and replaces model-written details with stored evidence', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    runStructuredAgent.mockResolvedValueOnce(
      generated([scene(['memory-platform', 'memory-made-up']), scene(['memory-rooftop'])]),
    );

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });

    expect(album.screenplay?.scenes.map((item) => item.sourceMemoryIds)).toEqual([['memory-platform'], ['memory-rooftop']]);
    expect(album.screenplay?.scenes[0]?.groundedDetails).not.toContain('A detail invented by the model');
    expect(album.screenplay?.scenes[0]?.groundedDetails[0]).toContain('We reached the platform');
    expect(album.previousScreenplays[0]?.id).toBe(demoAlbum.screenplay?.id);
  });
});

describe('line provenance from an AI provider', () => {
  it('downgrades a "remembered" line that is not in the user’s words', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    const lines = [
      { type: 'action' as const, text: 'We reached the platform as the last train pulled away.', provenance: 'remembered' as const },
      { type: 'dialogue' as const, character: 'MAYA', parenthetical: null, text: 'I said yes to London.', provenance: 'remembered' as const },
      { type: 'action' as const, text: 'Jonah lights a cigarette.', provenance: 'imagined' as const },
    ];
    runStructuredAgent.mockResolvedValueOnce(generated([{ ...scene(['memory-platform']), lines }, scene(['memory-rooftop'])]));

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });

    expect(album.screenplay?.scenes[0]?.lines.map((line) => ('provenance' in line ? line.provenance : null))).toEqual([
      'remembered',
      'imagined',
      'imagined',
    ]);
  });
});

describe('remembered events in every scene', () => {
  it('stages the memory in the user’s words when the model wrote only imagined dialogue', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    const dialogue = (text: string) => ({ type: 'dialogue' as const, character: 'MAYA', parenthetical: null, text, provenance: 'imagined' as const });
    runStructuredAgent.mockResolvedValueOnce(
      generated([
        { ...scene(['memory-platform']), lines: [dialogue('Wake up.'), dialogue('We are almost there.'), dialogue('Fine.')] },
        { ...scene(['memory-rooftop']), lines: [{ type: 'action', text: 'At two in the morning we climb the hotel fire escape.', provenance: 'remembered' }, dialogue('Say it.')] },
      ]),
    );

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });
    const [first, second] = album.screenplay!.scenes;

    expect(first!.lines.slice(0, 3)).toEqual([
      { type: 'action', text: 'We reached the platform as the last train pulled away.', provenance: 'remembered' },
      { type: 'action', text: 'Nobody admitted whose fault it was.', provenance: 'remembered' },
      { type: 'action', text: 'For a minute we just watched our reflections shake in the dark glass.', provenance: 'remembered' },
    ]);
    expect(first!.lines.slice(3).map((line) => line.text)).toEqual(['Wake up.', 'We are almost there.', 'Fine.']);
    expect(second!.lines).toHaveLength(2);
  });
});
