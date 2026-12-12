import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addMemoryInputSchema, demoAlbum, type MemoryAlbum, type MemoryNotebook } from '@elsewhere/contracts';

const { runStructuredAgent } = vi.hoisted(() => ({ runStructuredAgent: vi.fn() }));

vi.mock('../config/env.js', () => ({ isAiEnabled: true }));
vi.mock('../agents/run-structured-agent.js', () => ({ runStructuredAgent }));

const { AlbumScreenplayService } = await import('./screenplay-service.js');
const { InMemoryAlbumRepository } = await import('../repositories/album-repository.js');
const { AlbumService } = await import('./album-service.js');

function notebook(memoryId: string, lines: string[], people: string[], removed: string[] = []): MemoryNotebook {
  return {
    memoryId,
    revision: 2,
    title: memoryId,
    people,
    moments: [{ id: `${memoryId}-m`, lines: lines.map((text, index) => ({ id: `${memoryId}-${index}`, text, certainty: 'remembered', elicited: false, review: null, spoken: null })) }],
    removedLines: removed.map((text) => ({ text, removedAt: demoAlbum.createdAt })),
    removedPeople: [],
    openQuestion: null,
    story: null,
    createdAt: demoAlbum.createdAt,
    updatedAt: demoAlbum.createdAt,
  };
}

function albumWithNotebooks(): MemoryAlbum {
  const album = structuredClone(demoAlbum);
  album.notebooks = [
    notebook('memory-platform', ['You reach the platform as the last train pulls away.'], ['Maya', 'Jonah'], ['Rain caught in fluorescent light.']),
    album.notebooks[0]!,
    notebook('memory-dawn', ['You eat fries at the diner and talk only about old movies.'], ['Maya', 'Jonah']),
  ];
  return album;
}

const say = (character: string, text: string, provenance: 'remembered' | 'imagined' = 'imagined') => ({ type: 'dialogue' as const, character, parenthetical: null, text, provenance });
const act = (text: string, provenance: 'remembered' | 'imagined' = 'imagined') => ({ type: 'action' as const, text, provenance });
const talk = [say('MAYA', 'It left.'), say('JONAH', 'Technically we saw it.'), say('ME', 'We have all night.')];

function outline(sceneMemoryIds: string[][]) {
  return {
    title: 'T',
    episodeTitle: 'E',
    logline: 'L',
    seriesPromise: 'S',
    scenes: sceneMemoryIds.map((ids) => ({ title: 'Scene', slugline: 'INT. STATION — NIGHT', sourceMemoryIds: ids, beats: [{ moment: 'A beat.', people: ['ME'] }] })),
  };
}

function scene(lines: object[] = talk) {
  return { emotionalTurn: 'A turn.', visualMotif: 'A motif.', illustrationPrompt: 'A brief.', lines };
}

/** Answers the outline call with `outlineReply`, and each scene call with the next entry of `scenes`. */
function respond(outlineReply: object, scenes: object[] = []) {
  const queue = [...scenes];
  runStructuredAgent.mockImplementation(async (agent: { name: string }) => {
    if (agent.name === 'Screenplay Beat Outline') return outlineReply;
    if (agent.name === 'Screenplay Scene') return queue.shift() ?? scene();
    throw new Error(`Unexpected agent ${agent.name}`);
  });
}

beforeEach(() => {
  runStructuredAgent.mockReset();
});

describe('AlbumScreenplayService with an AI provider', () => {
  it('writes a beat outline first, then one scene at a time, and records the notebook revisions it was told from', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    respond(outline([['memory-platform'], ['memory-rooftop', 'memory-dawn']]));

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });

    expect(runStructuredAgent.mock.calls.map(([agent]) => agent.name)).toEqual(['Screenplay Beat Outline', 'Screenplay Scene', 'Screenplay Scene']);
    expect(album.screenplay?.notebookRevisions).toEqual({ 'memory-platform': 2, 'memory-rooftop': 1, 'memory-dawn': 2 });
  });

  it('rejects a scene in which someone named on its memories never speaks', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    respond(outline([['memory-platform'], ['memory-dawn']]));
    await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });

    const sceneSchema = runStructuredAgent.mock.calls[1]![0].outputType;
    const withoutJonah = scene([act('The train leaves.'), say('MAYA', 'It left.'), say('ME', 'So it did.'), say('MAYA', 'Fine.')]);
    expect(sceneSchema.safeParse(withoutJonah).success).toBe(false);
    expect(sceneSchema.safeParse(scene([act('The train leaves.'), ...talk])).success).toBe(true);
  });

  it('builds a notebook first for any memory that has none', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    const draft = { title: 'Last Train', people: ['Maya', 'Jonah'], moments: [{ lines: [{ text: 'The last train pulls away.', certainty: 'remembered', spoken: null }] }] };
    runStructuredAgent.mockImplementation(async (agent: { name: string }) =>
      agent.name === 'Memory Notebook' ? draft : agent.name === 'Screenplay Beat Outline' ? outline([['memory-platform'], ['memory-dawn']]) : scene(),
    );

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });
    expect(runStructuredAgent.mock.calls.filter(([agent]) => agent.name === 'Memory Notebook')).toHaveLength(2);
    expect(album.notebooks.map((item) => item.memoryId).sort()).toEqual(['memory-dawn', 'memory-platform', 'memory-rooftop']);
  });

  it('refuses to save a screenplay whose scene cites no real memory', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    respond(outline([['memory-platform'], ['memory-made-up']]));

    await expect(new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' })).rejects.toMatchObject({ statusCode: 502 });
    expect((await albums.findById(demoAlbum.id))?.screenplay?.id).toBe(demoAlbum.screenplay?.id);
  });

  it('keeps edits made while the screenplay was being generated', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    const albumService = new AlbumService(albums);
    runStructuredAgent.mockImplementation(async (agent: { name: string }) => {
      if (agent.name !== 'Screenplay Beat Outline') return scene();
      await albumService.addMemory(demoAlbum.id, addMemoryInputSchema.parse({ title: 'Added meanwhile', sourceText: 'Added from another window during generation.' }));
      return outline([['memory-platform'], ['memory-rooftop']]);
    });

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' }, 3);

    expect(album.memories.map((memory) => memory.title)).toContain('Added meanwhile');
    expect(album.revision).toBe(4);
    expect(album.screenplay?.albumRevision).toBe(3);
    expect(album.status).toBe('assembling');
  });

  it('refuses to start from an outdated revision', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    await expect(new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' }, 2)).rejects.toMatchObject({ statusCode: 409 });
    expect(runStructuredAgent).not.toHaveBeenCalled();
  });

  it('drops unknown memory ids and grounds scene details in stored evidence', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    respond(outline([['memory-platform', 'memory-made-up'], ['memory-rooftop']]));

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });

    expect(album.screenplay?.scenes.map((item) => item.sourceMemoryIds)).toEqual([['memory-platform'], ['memory-rooftop']]);
    expect(album.screenplay?.scenes[0]?.groundedDetails[0]).toContain('We reached the platform');
    expect(album.previousScreenplays[0]?.id).toBe(demoAlbum.screenplay?.id);
  });
});

describe('line provenance from an AI provider', () => {
  it('downgrades a "remembered" line that is not in the user’s words, and drops removed lines', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    respond(outline([['memory-platform'], ['memory-rooftop']]), [
      scene([
        act('We reached the platform as the last train pulled away.', 'remembered'),
        act('Rain caught in the fluorescent light.', 'imagined'),
        say('MAYA', 'I said yes to London.', 'remembered'),
        say('JONAH', 'Technically we saw it.'),
        say('ME', 'We have all night.'),
      ]),
    ]);

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });
    const lines = album.screenplay!.scenes[0]!.lines;

    expect(lines.map((line) => line.text)).not.toContain('Rain caught in the fluorescent light.');
    expect(lines.map((line) => ('provenance' in line ? line.provenance : null))).toEqual(['remembered', 'imagined', 'imagined', 'imagined']);
  });

  it('promotes an imagined action line that the person’s own firm words fully back', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    respond(outline([['memory-platform'], ['memory-rooftop']]), [
      scene([act('Nobody admits whose fault it was.'), act('A pigeon lands on the rail.'), ...talk]),
    ]);

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });
    const [first, second] = album.screenplay!.scenes[0]!.lines;
    expect(first).toMatchObject({ text: 'Nobody admits whose fault it was.', provenance: 'remembered' });
    expect(second).toMatchObject({ text: 'A pigeon lands on the rail.', provenance: 'imagined' });
  });

  it('stages the notebook’s remembered lines when the model wrote only imagined dialogue', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    respond(outline([['memory-platform'], ['memory-rooftop']]), [scene(talk)]);

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });
    const first = album.screenplay!.scenes[0]!;

    expect(first.lines[0]).toEqual({ type: 'action', text: 'You reach the platform as the last train pulls away.', provenance: 'remembered' });
    expect(first.lines.slice(1).map((line) => line.text)).toEqual(talk.map((line) => line.text));
  });
});

describe('cleaning up a small model’s scenes', () => {
  it('splits packed action blocks, drops sluglines, labels and repeated lines', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    respond(outline([['memory-platform'], ['memory-rooftop']]), [
      scene([
        act('You reach the platform as the last train pulls away.', 'remembered'),
        act('INT. STATION - NIGHT\n\nThe board goes blank. (hazy)\nNobody says whose fault it was.'),
        act('You reach the platform as the last train pulls away.'),
        ...talk,
      ]),
    ]);

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });
    expect(album.screenplay!.scenes[0]!.lines.map((line) => line.text)).toEqual([
      'You reach the platform as the last train pulls away.',
      'The board goes blank.',
      'Nobody says whose fault it was.',
      ...talk.map((line) => line.text),
    ]);
  });

  it('drops a planned scene that only restages a memory already covered', async () => {
    const albums = new InMemoryAlbumRepository([albumWithNotebooks()]);
    respond(outline([['memory-platform'], ['memory-platform'], ['memory-rooftop']]));

    const album = await new AlbumScreenplayService(albums).generate(demoAlbum.id, { directorIntent: 'Keep it quiet.' });
    expect(album.screenplay!.scenes.map((item) => item.sourceMemoryIds)).toEqual([['memory-platform'], ['memory-rooftop']]);
    expect(runStructuredAgent.mock.calls.filter(([agent]) => agent.name === 'Screenplay Scene')).toHaveLength(2);
  });
});

