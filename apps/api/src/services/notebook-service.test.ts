import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoAlbum, type MemoryAlbum } from '@elsewhere/contracts';

const { runStructuredAgent, AiProviderError } = vi.hoisted(() => ({
  runStructuredAgent: vi.fn(),
  AiProviderError: class extends Error {
    constructor(
      message: string,
      readonly statusCode = 503,
    ) {
      super(message);
    }
  },
}));

vi.mock('../config/env.js', () => ({ isAiEnabled: true }));
vi.mock('../agents/run-structured-agent.js', () => ({ runStructuredAgent, AiProviderError }));

const { NotebookService } = await import('./notebook-service.js');
const { MemoryDirectorService } = await import('./memory-director-service.js');
const { StoryService } = await import('./story-service.js');
const { InMemoryAlbumRepository } = await import('../repositories/album-repository.js');
const { AlbumService } = await import('./album-service.js');

const memoryId = 'memory-rooftop';
const line = (text: string, certainty: 'remembered' | 'hazy' | 'imagined', spoken: { speaker: string; words: string } | null = null) => ({
  text,
  certainty,
  spoken,
});

function albumWithHedge(): MemoryAlbum {
  const album = structuredClone(demoAlbum);
  album.memories[1]!.sourceText += ' I think it was nearly three by then.';
  album.notebooks[0]!.removedLines = [{ text: 'Red aircraft lights blink somewhere above the roof.', removedAt: demoAlbum.createdAt }];
  return album;
}

beforeEach(() => {
  runStructuredAgent.mockReset();
});

describe('NotebookService with a model', () => {
  it('downgrades labels the person’s words cannot back, drops invented quotes, and never brings back a removed line', async () => {
    const albums = new InMemoryAlbumRepository([albumWithHedge()]);
    runStructuredAgent.mockResolvedValueOnce({
      title: 'The Photograph Instead of Her Face',
      people: ['Maya', 'Jonah', 'Daniel'],
      moments: [
        {
          lines: [
            line('Two in the morning, you climb the hotel fire escape.', 'remembered'),
            line('Above the roof, red aircraft lights blink.', 'imagined'),
            line('It was nearly three by then.', 'remembered'),
            line('A taxi driver named Daniel waits in the street below.', 'remembered'),
          ],
        },
        {
          lines: [
            line('Maya says she has accepted a job overseas.', 'remembered', { speaker: 'Maya', words: 'I said yes to London.' }),
            line('This memory is about being left behind.', 'imagined'),
          ],
        },
      ],
    });

    const album = await new NotebookService(albums).build(demoAlbum.id, memoryId);
    const notebook = album.notebooks.find((item) => item.memoryId === memoryId)!;
    const lines = notebook.moments.flatMap((moment) => moment.lines);
    const byText = (fragment: string) => lines.find((item) => item.text.includes(fragment));

    expect(byText('fire escape')?.certainty).toBe('remembered');
    expect(byText('nearly three')?.certainty).toBe('hazy');
    expect(byText('Daniel')?.certainty).toBe('imagined');
    expect(byText('overseas')?.spoken).toBeNull();
    expect(byText('aircraft')).toBeUndefined();
    expect(byText('is about')).toBeUndefined();
    expect(notebook.people).toEqual(['Maya', 'Jonah']);
    expect(notebook.revision).toBe(2);
    expect(notebook.story?.notebookRevision).toBe(1);
  });
});

describe('MemoryDirectorService with a model', () => {
  it('stores the private subtext and rejects questions that assume details the person never gave', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    runStructuredAgent.mockResolvedValueOnce({ subtext: 'Choosing not to watch.', lingerOn: 'a camera shutter', approach: 'sound', question: 'What could you hear on the roof?' });

    const album = await new MemoryDirectorService(albums).next(demoAlbum.id, memoryId);
    expect(album.directorNotes.at(-1)).toMatchObject({ question: 'What could you hear on the roof?', approach: 'sound', memoryId, status: 'open' });
    expect(album.directorPrivate.find((entry) => entry.memoryId === memoryId)?.subtext).toBe('Choosing not to watch.');

    const schema = runStructuredAgent.mock.calls[0]![0].outputType;
    const turn = { subtext: 'Being left.', lingerOn: null, approach: 'light' };
    expect(schema.safeParse({ ...turn, question: 'Was the light over London orange?' }).success).toBe(false);
    expect(schema.safeParse({ ...turn, question: 'What was this memory really about?' }).success).toBe(false);
    expect(schema.safeParse({ ...turn, question: 'Tell me about the light.' }).success).toBe(false);
    expect(schema.safeParse({ ...turn, question: 'What was the light like on Maya?' }).success).toBe(true);
  });
});

describe('StoryService with a model', () => {
  it('drops sentences that bring back removed lines or names the notebook never had', async () => {
    const albums = new InMemoryAlbumRepository([albumWithHedge()]);
    runStructuredAgent.mockResolvedValue({
      title: 'The Photograph Instead of Her Face',
      paragraphs: [
        'You climb the fire escape. Red aircraft lights blink somewhere above the roof.',
        'Maya tells you about the job overseas. She is flying to London on Friday. You climb the fire escape.',
      ],
    });

    const album = await new StoryService(albums).tell(demoAlbum.id, memoryId);
    const story = album.notebooks.find((item) => item.memoryId === memoryId)!.story!;
    expect(story.paragraphs).toEqual(['You climb the fire escape.', 'Maya tells you about the job overseas.']);
    expect(story.notebookRevision).toBe(1);
  });
});

describe('StoryService length', () => {
  it('asks once more for a short draft and keeps the longer telling', async () => {
    const albums = new InMemoryAlbumRepository([albumWithHedge()]);
    const long = [
      'It is two in the morning and you climb the hotel fire escape, the wet concrete cold under your palms, one rung and then another.',
      'Above the roof the red aircraft lights blink on and off, patient, as if they have all night and you do not.',
      'Maya stands near the edge and says she has accepted a job overseas, and the words seem to hang in the air between you for a long time.',
      'Jonah lifts his camera toward the empty street below and keeps taking pictures, the shutter falling between her sentences like a small door.',
    ];
    runStructuredAgent.mockResolvedValueOnce({ title: 'T', paragraphs: ['You climb the fire escape.', 'Maya tells you.'] }).mockResolvedValueOnce({ title: 'T', paragraphs: long });

    const album = await new StoryService(albums).tell(demoAlbum.id, memoryId);
    expect(runStructuredAgent).toHaveBeenCalledTimes(2);
    expect(JSON.parse(runStructuredAgent.mock.calls[1]![1]).previousDraft).toEqual(['You climb the fire escape.', 'Maya tells you.']);
    expect(album.notebooks.find((item) => item.memoryId === memoryId)!.story!.paragraphs.join(' ').split(' ').length).toBeGreaterThan(50);
  });
});

describe('MemoryDirectorService follow-ups', () => {
  const now = demoAlbum.createdAt;
  function albumWithAnswer() {
    const album = structuredClone(demoAlbum);
    album.directorNotes.push({ id: 'n1', type: 'context', approach: 'outside_frame', question: 'What was happening just before you climbed up?', whyItMatters: '', observation: '', relatedMemoryIds: [memoryId], memoryId, priority: 1, status: 'answered', response: 'We were looking for somewhere quiet.', becameMemoryId: null, createdAt: now, updatedAt: now });
    return album;
  }

  it('accepts a follow-up under a repeated approach, but not a repeat of an earlier question', async () => {
    runStructuredAgent.mockResolvedValueOnce({ subtext: 'Being left.', lingerOn: null, approach: 'outside_frame', question: 'What did you see as you looked for somewhere quiet?' });
    await new MemoryDirectorService(new InMemoryAlbumRepository([albumWithAnswer()])).next(demoAlbum.id, memoryId);

    const schema = runStructuredAgent.mock.calls[0]![0].outputType;
    expect(schema.safeParse({ subtext: 'Being left.', lingerOn: null, approach: 'outside_frame', question: 'What did you see as you looked for somewhere quiet?' }).success).toBe(true);
    expect(schema.safeParse({ subtext: 'Being left.', lingerOn: null, approach: 'before', question: 'What was happening just before you climbed up?' }).success).toBe(false);
  });

  it('asks a grounded question from the bank, keeping its subtext, when the model returns invalid output twice', async () => {
    runStructuredAgent.mockRejectedValueOnce(new AiProviderError('Ollama returned invalid structured output twice.', 502));

    const album = await new MemoryDirectorService(new InMemoryAlbumRepository([albumWithAnswer()])).next(demoAlbum.id, memoryId);
    const open = album.directorNotes.filter((note) => note.memoryId === memoryId && note.status === 'open');
    expect(open).toHaveLength(1);
    expect(open[0]!.question).toBe('What was the light like?');
    expect(album.directorPrivate.find((entry) => entry.memoryId === memoryId)?.subtext).toBe(demoAlbum.directorPrivate[0]!.subtext);
  });

  it('still reports a model that cannot be reached', async () => {
    runStructuredAgent.mockRejectedValueOnce(new AiProviderError('Ollama is not reachable.', 503));
    await expect(new MemoryDirectorService(new InMemoryAlbumRepository([albumWithAnswer()])).next(demoAlbum.id, memoryId)).rejects.toMatchObject({ statusCode: 503 });
  });
});

describe('work that lands while the model is writing', () => {
  it('a notebook rebuilt during a removal keeps the line removed', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    const removed = 'Everyone is a little out of breath, nobody says so.';
    runStructuredAgent.mockImplementationOnce(async () => {
      await new NotebookService(albums).remove(demoAlbum.id, memoryId, 'line-breath');
      return { title: 'The Roof', people: ['Maya'], moments: [{ lines: [line('Two in the morning, you climb the hotel fire escape.', 'remembered'), line(removed, 'imagined')] }] };
    });

    const album = await new NotebookService(albums).build(demoAlbum.id, memoryId);
    const notebook = album.notebooks.find((item) => item.memoryId === memoryId)!;
    expect(notebook.moments.flatMap((moment) => moment.lines).map((item) => item.text)).not.toContain(removed);
    expect(notebook.removedLines.map((item) => item.text)).toContain(removed);
  });

  it('the director does not add a question to a memory deleted while it was writing', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    runStructuredAgent.mockImplementationOnce(async () => {
      await new AlbumService(albums).deleteMemory(demoAlbum.id, memoryId);
      return { subtext: 'Being left.', lingerOn: null, approach: 'sound', question: 'What could you hear?' };
    });

    await expect(new MemoryDirectorService(albums).next(demoAlbum.id, memoryId)).rejects.toMatchObject({ statusCode: 404 });
    const stored = (await albums.findById(demoAlbum.id))!;
    expect(stored.directorNotes.some((note) => note.memoryId === memoryId)).toBe(false);
    expect(stored.directorPrivate.some((entry) => entry.memoryId === memoryId)).toBe(false);
  });

  it('the director asks only once when two requests overlap', async () => {
    const albums = new InMemoryAlbumRepository([demoAlbum]);
    const director = new MemoryDirectorService(albums);
    const turn = { subtext: 'Being left.', lingerOn: null, approach: 'sound', question: 'What could you hear?' };
    runStructuredAgent.mockImplementationOnce(async () => {
      await director.next(demoAlbum.id, memoryId);
      return turn;
    });
    runStructuredAgent.mockResolvedValueOnce(turn);

    await director.next(demoAlbum.id, memoryId);
    const stored = (await albums.findById(demoAlbum.id))!;
    expect(stored.directorNotes.filter((note) => note.memoryId === memoryId && note.status === 'open')).toHaveLength(1);
  });
});

describe('fixing a name', () => {
  it('renames a person whose name has letters beyond English, in every line', async () => {
    const album = structuredClone(demoAlbum);
    album.memories.find((memory) => memory.id === memoryId)!.people = ['Zoë', 'Jonah'];
    const notebook = album.notebooks[0]!;
    notebook.people = ['Zoë', 'Jonah'];
    notebook.moments[0]!.lines[0]!.text = 'Zoë climbs the fire escape first.';

    const updated = await new NotebookService(new InMemoryAlbumRepository([album])).updatePerson(album.id, memoryId, { action: 'rename', name: 'Zoë', to: 'Jonah' });
    const renamed = updated.notebooks[0]!;
    expect(renamed.moments[0]!.lines[0]!.text).toBe('Jonah climbs the fire escape first.');
    expect(renamed.people).toEqual(['Jonah']);
  });
});
