import type { InjectOptions } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import type { MemoryAlbum, MemoryNotebook } from '@elsewhere/contracts';
import { buildApp } from './app.js';
import { InMemoryAlbumRepository } from './repositories/album-repository.js';

let app: Awaited<ReturnType<typeof buildApp>> | undefined;
let repository: InMemoryAlbumRepository;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function setup() {
  repository = new InMemoryAlbumRepository();
  app = await buildApp({ albums: repository });
  const created: MemoryAlbum = (await app.inject({ method: 'POST', url: '/v1/albums', payload: { title: 'Grandma', theme: 'Her kitchen' } })).json();
  const withMemory: MemoryAlbum = (
    await app.inject({
      method: 'POST',
      url: `/v1/albums/${created.id}/memories`,
      headers: { 'if-match': `"${created.revision}"` },
      payload: {
        title: 'The coat on the steps',
        sourceText: 'We sat on the steps outside the bakery. Maybe it was raining, I am not sure. Grandma gave me her coat and said “keep it, you need it more than I do”.',
        people: ['Grandma'],
        sensoryDetails: ['warm bread'],
      },
    })
  ).json();
  return { app, album: withMemory, memoryId: withMemory.memories[0]!.id };
}

type Ctx = Awaited<ReturnType<typeof setup>>;

async function post(ctx: Ctx, album: MemoryAlbum, path: string, payload?: Record<string, unknown>) {
  const options: InjectOptions = {
    method: 'POST',
    url: `/v1/albums/${album.id}/memories/${ctx.memoryId}${path}`,
    headers: { 'if-match': `"${album.revision}"` },
  };
  if (payload) options.payload = payload;
  return ctx.app.inject(options);
}

function notebookOf(album: MemoryAlbum, memoryId: string): MemoryNotebook {
  return album.notebooks.find((notebook) => notebook.memoryId === memoryId)!;
}

function linesOf(notebook: MemoryNotebook) {
  return notebook.moments.flatMap((moment) => moment.lines);
}

async function answerNext(ctx: Ctx, album: MemoryAlbum, answer: string): Promise<MemoryAlbum> {
  const asked: MemoryAlbum = (await post(ctx, album, '/director/next')).json();
  const open = asked.directorNotes.find((note) => note.memoryId === ctx.memoryId && note.status === 'open')!;
  return (
    await ctx.app.inject({
      method: 'POST',
      url: `/v1/albums/${album.id}/director-notes/${open.id}/answer`,
      headers: { 'if-match': `"${asked.revision}"` },
      payload: { response: answer },
    })
  ).json();
}

describe('the remembering session', () => {
  it('asks one question at a time and never sends the private subtext to the browser', async () => {
    const ctx = await setup();
    const first = await post(ctx, ctx.album, '/director/next');
    expect(first.statusCode).toBe(200);
    const asked: MemoryAlbum = first.json();
    const open = asked.directorNotes.filter((note) => note.memoryId === ctx.memoryId && note.status === 'open');
    expect(open).toHaveLength(1);
    expect(open[0]!.question.trim().endsWith('?')).toBe(true);
    expect(first.body).not.toContain('directorPrivate');

    const stored = await repository.findById(ctx.album.id);
    const subtext = stored!.directorPrivate.find((entry) => entry.memoryId === ctx.memoryId)!.subtext;
    expect(subtext).toBe('Being looked after.');
    expect(first.body).not.toContain(subtext);

    const again: MemoryAlbum = (await post(ctx, asked, '/director/next')).json();
    expect(again.directorNotes.filter((note) => note.status === 'open')).toHaveLength(1);
  });

  it('reaches for a different sense with each question', async () => {
    const ctx = await setup();
    let album = ctx.album;
    for (const answer of ['Grey, like the inside of a shell.', 'Holding the paper bag.', 'Bread and wet wool.']) album = await answerNext(ctx, album, answer);
    const approaches = album.directorNotes.filter((note) => note.memoryId === ctx.memoryId).map((note) => note.approach);
    expect(new Set(approaches).size).toBe(approaches.length);
    expect(album.revision).toBe(ctx.album.revision + 3);
  });
});

describe('the memory notebook', () => {
  it('labels certainty in code and flags details that only the director’s questions brought back', async () => {
    const ctx = await setup();
    const answered = await answerNext(ctx, ctx.album, 'The bread smelled of burnt sugar.');
    const built = await post(ctx, answered, '/notebook');
    expect(built.statusCode).toBe(201);
    const notebook = notebookOf(built.json(), ctx.memoryId);
    const lines = linesOf(notebook);

    expect(notebook.revision).toBe(1);
    expect(notebook.people).toEqual(['Grandma']);
    expect(lines.find((line) => line.text.includes('raining'))?.certainty).toBe('hazy');
    expect(lines.find((line) => line.text.includes('steps'))?.certainty).toBe('remembered');
    expect(lines.some((line) => line.certainty === 'imagined')).toBe(true);
    expect(lines.find((line) => line.text.includes('burnt sugar'))?.elicited).toBe(true);
    expect(lines.find((line) => line.text.includes('steps'))?.elicited).toBe(false);
    expect(lines.find((line) => line.spoken)?.spoken).toEqual({ speaker: 'Grandma', words: 'keep it, you need it more than I do' });
    expect(lines.find((line) => line.spoken)?.text).toBe('Grandma gave you her coat and said “keep it, you need it more than I do”.');
    expect(notebook.title).toBe('Her Coat');
    expect(built.body).not.toContain('directorPrivate');
  });

  it('“Not quite” asks one question inline, and the answer replaces the line as new source material', async () => {
    const ctx = await setup();
    const built: MemoryAlbum = (await post(ctx, ctx.album, '/notebook')).json();
    const line = linesOf(notebookOf(built, ctx.memoryId)).find((item) => item.certainty === 'hazy')!;

    const asked: MemoryAlbum = (await post(ctx, built, `/notebook/lines/${line.id}/not-quite`)).json();
    expect(notebookOf(asked, ctx.memoryId).openQuestion).toEqual({ lineId: line.id, question: 'What do you remember of it, even roughly?' });
    expect(asked.revision).toBe(built.revision);

    const answered = await post(ctx, asked, `/notebook/lines/${line.id}/not-quite/answer`, { response: 'It was snowing, the first snow that year.' });
    expect(answered.statusCode).toBe(200);
    const album: MemoryAlbum = answered.json();
    const notebook = notebookOf(album, ctx.memoryId);
    const replaced = linesOf(notebook).find((item) => item.id === line.id)!;
    expect(replaced).toMatchObject({ text: 'It was snowing, the first snow that year.', certainty: 'remembered', review: 'corrected' });
    expect(notebook.openQuestion).toBeNull();
    expect(notebook.revision).toBe(2);
    expect(album.revision).toBe(built.revision + 1);
    expect(album.directorNotes.at(-1)).toMatchObject({ approach: 'correction', status: 'answered', response: 'It was snowing, the first snow that year.' });

    const rebuilt = notebookOf((await post(ctx, album, '/notebook')).json(), ctx.memoryId);
    expect(linesOf(rebuilt).some((item) => item.text.includes('raining'))).toBe(false);
    expect(linesOf(rebuilt).find((item) => item.text.includes('snowing'))?.review).toBe('corrected');
  });

  it('“That’s true” makes an imagined line the person’s own words, and refuses lines that are not imagined', async () => {
    const ctx = await setup();
    const built: MemoryAlbum = (await post(ctx, ctx.album, '/notebook')).json();
    const lines = linesOf(notebookOf(built, ctx.memoryId));
    const imagined = lines.find((item) => item.certainty === 'imagined')!;
    const remembered = lines.find((item) => item.certainty === 'remembered')!;

    expect((await post(ctx, built, `/notebook/lines/${remembered.id}/true`)).statusCode).toBe(400);

    const confirmed: MemoryAlbum = (await post(ctx, built, `/notebook/lines/${imagined.id}/true`)).json();
    expect(linesOf(notebookOf(confirmed, ctx.memoryId)).find((item) => item.id === imagined.id)).toMatchObject({ certainty: 'remembered', review: 'confirmed' });
    expect(confirmed.revision).toBe(built.revision + 1);
    expect(confirmed.directorNotes.at(-1)).toMatchObject({ approach: 'confirmation', response: imagined.text });

    const rebuilt = notebookOf((await post(ctx, confirmed, '/notebook')).json(), ctx.memoryId);
    expect(linesOf(rebuilt).find((item) => item.text === imagined.text)).toMatchObject({ certainty: 'remembered', review: 'confirmed' });
  });

  it('Remove dissolves a line, and no rebuild or story ever brings it back', async () => {
    const ctx = await setup();
    const built: MemoryAlbum = (await post(ctx, ctx.album, '/notebook')).json();
    const line = linesOf(notebookOf(built, ctx.memoryId)).find((item) => item.text.includes('bakery'))!;

    const removed: MemoryAlbum = (await post(ctx, built, `/notebook/lines/${line.id}/remove`)).json();
    const notebook = notebookOf(removed, ctx.memoryId);
    expect(linesOf(notebook).some((item) => item.id === line.id)).toBe(false);
    expect(notebook.removedLines.map((item) => item.text)).toEqual([line.text]);
    expect(notebook.revision).toBe(2);
    expect(removed.revision).toBe(built.revision);

    const rebuilt: MemoryAlbum = (await post(ctx, removed, '/notebook')).json();
    expect(linesOf(notebookOf(rebuilt, ctx.memoryId)).some((item) => item.text.includes('bakery'))).toBe(false);

    const told: MemoryAlbum = (await post(ctx, rebuilt, '/notebook/story')).json();
    expect(notebookOf(told, ctx.memoryId).story!.paragraphs.join(' ')).not.toContain('bakery');
  });

  it('fixes or removes a person from the strip of names', async () => {
    const ctx = await setup();
    const built: MemoryAlbum = (await post(ctx, ctx.album, '/notebook')).json();
    const patch = (album: MemoryAlbum, payload: Record<string, string>) =>
      ctx.app.inject({
        method: 'PATCH',
        url: `/v1/albums/${album.id}/memories/${ctx.memoryId}/notebook/people`,
        headers: { 'if-match': `"${album.revision}"` },
        payload,
      });

    const renamed: MemoryAlbum = (await patch(built, { action: 'rename', name: 'Grandma', to: 'Savta' })).json();
    const notebook = notebookOf(renamed, ctx.memoryId);
    expect(notebook.people).toEqual(['Savta']);
    expect(linesOf(notebook).some((line) => line.text.includes('Grandma'))).toBe(false);
    expect(renamed.memories[0]!.people).toEqual(['Savta']);
    expect(renamed.revision).toBe(built.revision + 1);

    const without: MemoryAlbum = (await patch(renamed, { action: 'remove', name: 'Savta' })).json();
    expect(notebookOf(without, ctx.memoryId).people).toEqual([]);
    const rebuilt: MemoryAlbum = (await post(ctx, without, '/notebook')).json();
    expect(notebookOf(rebuilt, ctx.memoryId).people).toEqual([]);
  });

  it('rejects a change made from a stale view', async () => {
    const ctx = await setup();
    const built: MemoryAlbum = (await post(ctx, ctx.album, '/notebook')).json();
    const line = linesOf(notebookOf(built, ctx.memoryId))[0]!;
    const stale = await post(ctx, { ...built, revision: built.revision - 1 }, `/notebook/lines/${line.id}/remove`);
    expect(stale.statusCode).toBe(409);
  });
});

describe('the story', () => {
  it('is told in second person from the notebook, keeps hazy lines hazy, and goes stale when the notebook changes', async () => {
    const ctx = await setup();
    const built: MemoryAlbum = (await post(ctx, ctx.album, '/notebook')).json();
    const told = await post(ctx, built, '/notebook/story');
    expect(told.statusCode).toBe(201);
    const album: MemoryAlbum = told.json();
    const story = notebookOf(album, ctx.memoryId).story!;
    expect(story.notebookRevision).toBe(1);
    expect(story.paragraphs.join(' ')).toMatch(/\byou\b/i);
    expect(story.paragraphs.join(' ')).toMatch(/maybe it was raining/i);

    const line = linesOf(notebookOf(album, ctx.memoryId))[0]!;
    const changed: MemoryAlbum = (await post(ctx, album, `/notebook/lines/${line.id}/remove`)).json();
    const notebook = notebookOf(changed, ctx.memoryId);
    expect(notebook.story!.notebookRevision).toBeLessThan(notebook.revision);
  });
});

describe('recent memories', () => {
  it('lists memories from every album, newest first, with their album and whether they have a notebook', async () => {
    const ctx = await setup();
    await post(ctx, ctx.album, '/notebook');
    const other: MemoryAlbum = (await ctx.app.inject({ method: 'POST', url: '/v1/albums', payload: { title: 'midburn 2026', theme: 'The playa' } })).json();
    await ctx.app.inject({ method: 'POST', url: `/v1/albums/${other.id}/memories`, headers: { 'if-match': `"${other.revision}"` }, payload: { title: 'Effigy at sunset', sourceText: 'A music set next to the effigy at sunset.' } });

    const response = await ctx.app.inject({ method: 'GET', url: '/v1/memories/recent' });
    expect(response.statusCode).toBe(200);
    const recent: Array<{ createdAt: string }> = response.json();
    expect(recent).toHaveLength(2);
    expect(recent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ albumTitle: 'midburn 2026', title: 'Effigy at sunset', hasNotebook: false }),
        expect.objectContaining({ albumTitle: 'Grandma', title: 'The coat on the steps', memoryId: ctx.memoryId, hasNotebook: true }),
      ]),
    );
    expect(recent[0]!.createdAt >= recent[1]!.createdAt).toBe(true);
  });
});
