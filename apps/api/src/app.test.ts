import { afterEach, describe, expect, it } from 'vitest';
import { demoAlbum, memoryAlbumSchema } from '@elsewhere/contracts';
import { buildApp } from './app.js';
import { InMemoryAlbumRepository } from './repositories/album-repository.js';

let app: Awaited<ReturnType<typeof buildApp>> | undefined;

async function createTestApp() {
  const testApp = await buildApp({ albums: new InMemoryAlbumRepository([demoAlbum]) });
  app = testApp;
  return testApp;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('Elsewhere narrative studio API', () => {
  it('reports demo mode and lists memory albums', async () => {
    const testApp = await createTestApp();
    const health = await testApp.inject({ method: 'GET', url: '/health' });
    const albums = await testApp.inject({ method: 'GET', url: '/v1/albums' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toMatchObject({ ai: 'demo', provider: 'demo', model: null });
    expect(albums.json()).toEqual([expect.objectContaining({ id: demoAlbum.id, memoryCount: 3, revision: 3 })]);
  });

  it('creates an empty album', async () => {
    const testApp = await createTestApp();
    const response = await testApp.inject({
      method: 'POST',
      url: '/v1/albums',
      payload: { title: 'The London Week', theme: 'Desire colliding with uncertain timing', logline: 'Two friends take a trip before a decision changes them.' },
    });
    expect(response.statusCode).toBe(201);
    expect(memoryAlbumSchema.parse(response.json())).toMatchObject({ title: 'The London Week', revision: 1, memories: [] });
  });

  it('deletes an album', async () => {
    const testApp = await createTestApp();
    const preflight = await testApp.inject({
      method: 'OPTIONS',
      url: `/v1/albums/${demoAlbum.id}`,
      headers: { origin: 'http://localhost:3000', 'access-control-request-method': 'DELETE' },
    });
    expect(preflight.headers['access-control-allow-methods']).toContain('DELETE');
    const deleted = await testApp.inject({ method: 'DELETE', url: `/v1/albums/${demoAlbum.id}` });
    const fetched = await testApp.inject({ method: 'GET', url: `/v1/albums/${demoAlbum.id}` });
    const deletedAgain = await testApp.inject({ method: 'DELETE', url: `/v1/albums/${demoAlbum.id}` });
    const albums = await testApp.inject({ method: 'GET', url: '/v1/albums' });
    expect(deleted.statusCode).toBe(204);
    expect(fetched.statusCode).toBe(404);
    expect(deletedAgain.statusCode).toBe(404);
    expect(albums.json()).toEqual([]);
  });

  it('deletes one memory with its notebook and the questions only about it', async () => {
    const testApp = await createTestApp();
    const response = await testApp.inject({
      method: 'DELETE',
      url: `/v1/albums/${demoAlbum.id}/memories/memory-rooftop`,
      headers: { 'if-match': '"3"' },
    });
    expect(response.statusCode).toBe(200);
    const album = memoryAlbumSchema.parse(response.json());
    expect(album.revision).toBe(4);
    expect(album.memories.map((memory) => [memory.id, memory.position])).toEqual([['memory-platform', 0], ['memory-dawn', 1]]);
    expect(album.notebooks.some((notebook) => notebook.memoryId === 'memory-rooftop')).toBe(false);
    expect(album.directorNotes.map((note) => note.relatedMemoryIds)).toEqual([['memory-dawn']]);
    expect(album.analysis?.memoryLights.map((lighting) => lighting.memoryId)).toEqual(['memory-platform', 'memory-dawn']);

    const again = await testApp.inject({ method: 'DELETE', url: `/v1/albums/${demoAlbum.id}/memories/memory-rooftop` });
    expect(again.statusCode).toBe(404);
  });

  it('adds memories and makes timeline order part of the album revision', async () => {
    const testApp = await createTestApp();
    const created = await testApp.inject({
      method: 'POST',
      url: '/v1/albums',
      payload: { title: 'A Week Away', theme: 'Friendship at a threshold' },
    });
    const albumId = created.json().id as string;
    const payload = {
      sourceText: 'We landed in the rain and both pretended the trip had no larger meaning.',
      emotionalBeat: 'arrival',
      emotionalIntensity: 3,
    };
    const first = await testApp.inject({ method: 'POST', url: `/v1/albums/${albumId}/memories`, payload: { ...payload, title: 'Landing' } });
    const second = await testApp.inject({ method: 'POST', url: `/v1/albums/${albumId}/memories`, payload: { ...payload, title: 'The last morning' } });
    const reordered = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${albumId}/memories/reorder`,
      payload: { memoryIds: [second.json().memories[1].id, first.json().memories[0].id] },
    });
    expect(reordered.statusCode).toBe(200);
    expect(reordered.json()).toMatchObject({ revision: 4 });
    expect(reordered.json().memories.map((memory: { title: string; position: number }) => [memory.title, memory.position])).toEqual([
      ['The last morning', 0],
      ['Landing', 1],
    ]);
  });

  it('directs the current chronology and asks for missing story material', async () => {
    const testApp = await createTestApp();
    const response = await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/direct` });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'directing', analysis: { basedOnRevision: 3 } });
    const open = response.json().directorNotes.filter((note: { status: string }) => note.status === 'open');
    expect(open.length).toBeGreaterThanOrEqual(1);
    expect(open.length).toBeLessThanOrEqual(3);
    expect(new Set(open.map((note: { question: string }) => note.question)).size).toBe(open.length);
    expect(response.json().analysis.cinematicAnchors.length).toBeGreaterThan(0);
    const lights = response.json().analysis.memoryLights as { memoryId: string; light: string; subtitle: string }[];
    expect(lights.map((lighting) => lighting.memoryId).sort()).toEqual(demoAlbum.memories.map((memory) => memory.id).sort());
    expect(lights.every((lighting) => lighting.subtitle.split(' ').length <= 8)).toBe(true);
  });

  it('keeps a question waiting in a memory’s remembering session when the director reads the album again', async () => {
    const testApp = await createTestApp();
    const asked = await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/memories/memory-dawn/director/next` });
    const sessionQuestion = asked.json().directorNotes.find((note: { memoryId: string | null; status: string }) => note.memoryId === 'memory-dawn' && note.status === 'open');
    expect(sessionQuestion).toBeTruthy();

    const read = await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/direct` });
    expect(read.statusCode).toBe(200);
    const notes = read.json().directorNotes as { id: string; memoryId: string | null; status: string }[];
    expect(notes.find((note) => note.id === sessionQuestion.id)).toMatchObject({ status: 'open', memoryId: 'memory-dawn' });
    expect(notes.some((note) => note.memoryId === null && note.status === 'open')).toBe(true);
  });

  it('starts an adaptive director interview from a single memory', async () => {
    const testApp = await createTestApp();
    const created = await testApp.inject({
      method: 'POST',
      url: '/v1/albums',
      payload: { title: 'Abigail', theme: 'A friendship remembered through departures' },
    });
    const albumId = created.json().id as string;
    await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${albumId}/memories`,
      payload: {
        title: 'The airport window',
        sourceText: 'We stood by the airport window until her flight number disappeared from the board.',
        sensoryDetails: ['the blue gate display', 'cold glass'],
        emotionalContext: 'I was trying to stay composed until the number disappeared.',
        photoReference: 'The photo of both our reflections in the terminal window.',
        rememberedImage: 'Her reflection remained in the glass after she walked away.',
        factualAnchors: ['The flight number disappeared from the board'],
      },
    });
    const firstRead = await testApp.inject({ method: 'POST', url: `/v1/albums/${albumId}/direct` });
    expect(firstRead.statusCode).toBe(200);
    const firstQuestion = firstRead.json().directorNotes.find((note: { status: string }) => note.status === 'open');
    expect(firstQuestion).toMatchObject({ approach: 'transition' });

    await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${albumId}/director-notes/${firstQuestion.id}/answer`,
      payload: { response: 'Right before, she folded the boarding pass into her coat pocket. Afterward I watched the empty gate.' },
    });
    const secondRead = await testApp.inject({ method: 'POST', url: `/v1/albums/${albumId}/direct` });
    const secondQuestion = secondRead.json().directorNotes.find((note: { status: string }) => note.status === 'open');
    expect(secondQuestion.question).not.toBe(firstQuestion.question);
    expect(secondQuestion).toMatchObject({ approach: 'behavior' });
  });

  it('treats a director answer as new source material', async () => {
    const testApp = await createTestApp();
    const response = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/director-notes/${demoAlbum.directorNotes[0]?.id}/answer`,
      payload: { response: 'We walked without speaking, then Maya gave me the train ticket to keep.' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ revision: 4, status: 'assembling' });
    expect(response.json().directorNotes[0]).toMatchObject({ status: 'answered' });
  });

  it('edits an answer already given, and only an answered one', async () => {
    const testApp = await createTestApp();
    const noteId = demoAlbum.directorNotes[0]!.id;
    const unanswered = await testApp.inject({ method: 'PATCH', url: `/v1/albums/${demoAlbum.id}/director-notes/${noteId}/answer`, payload: { response: 'Too early.' } });
    expect(unanswered.statusCode).toBe(400);

    await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/director-notes/${noteId}/answer`, payload: { response: 'We walked in silence.' } });
    const edited = await testApp.inject({
      method: 'PATCH',
      url: `/v1/albums/${demoAlbum.id}/director-notes/${noteId}/answer`,
      headers: { 'if-match': '"4"' },
      payload: { response: 'We walked in silence until the bridge.' },
    });
    expect(edited.statusCode).toBe(200);
    expect(edited.json()).toMatchObject({ revision: 5 });
    expect(edited.json().directorNotes[0]).toMatchObject({ status: 'answered', response: 'We walked in silence until the bridge.' });
  });

  it('refuses to edit a correction made in the notebook, which must be changed there', async () => {
    const now = demoAlbum.createdAt;
    const correction = { ...demoAlbum.directorNotes[0]!, id: 'note-correction', approach: 'correction' as const, memoryId: 'memory-dawn', relatedMemoryIds: ['memory-dawn'], status: 'answered' as const, response: 'It was snowing.', createdAt: now, updatedAt: now };
    const testApp = await buildApp({ albums: new InMemoryAlbumRepository([{ ...structuredClone(demoAlbum), directorNotes: [correction] }]) });
    app = testApp;
    const response = await testApp.inject({ method: 'PATCH', url: `/v1/albums/${demoAlbum.id}/director-notes/note-correction/answer`, payload: { response: 'It was sleeting.' } });
    expect(response.statusCode).toBe(400);
    expect(response.json().message).toMatch(/notebook or the screenplay/);
  });

  it('dismisses an open director note without changing the source revision', async () => {
    const testApp = await createTestApp();
    const response = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/director-notes/${demoAlbum.directorNotes[0]?.id}/dismiss`,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ revision: 3, status: 'screenplay' });
    expect(response.json().directorNotes[0]).toMatchObject({ status: 'dismissed', response: null });
  });

  it('grounds the next screenplay in answered director notes', async () => {
    const testApp = await createTestApp();
    const noteId = demoAlbum.directorNotes[0]?.id;
    await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/director-notes/${noteId}/answer`,
      payload: { response: 'We walked without speaking, then Maya gave me the train ticket to keep.' },
    });
    const response = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/screenplay`,
      payload: { directorIntent: 'Use the current timeline and its source clarifications.' },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json().screenplay.albumRevision).toBe(4);
    expect(
      response
        .json()
        .screenplay.scenes.flatMap((scene: { groundedDetails: string[] }) => scene.groundedDetails),
    ).toEqual(expect.arrayContaining([expect.stringContaining('Maya gave me the train ticket to keep.')]));
  });

  it('rejects a change based on an outdated revision', async () => {
    const testApp = await createTestApp();
    const memory = { title: 'Late addition', sourceText: 'Someone added this memory from another window.' };

    const fromCurrentView = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/memories`,
      headers: { 'if-match': '"3"' },
      payload: memory,
    });
    expect(fromCurrentView.statusCode).toBe(201);
    expect(fromCurrentView.json().revision).toBe(4);

    const fromStaleView = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/memories/reorder`,
      headers: { 'if-match': '"3"' },
      payload: { memoryIds: [...demoAlbum.memories].reverse().map((item) => item.id).concat(fromCurrentView.json().memories[3].id) },
    });
    expect(fromStaleView.statusCode).toBe(409);
    expect(fromStaleView.json().message).toContain('timeline cut 4');

    const stored = await testApp.inject({ method: 'GET', url: `/v1/albums/${demoAlbum.id}` });
    expect(stored.json().memories.map((item: { id: string }) => item.id).slice(0, 3)).toEqual(demoAlbum.memories.map((item) => item.id));
  });

  it('rejects an If-Match header that is not a revision', async () => {
    const testApp = await createTestApp();
    const response = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/screenplay`,
      headers: { 'if-match': 'latest' },
      payload: {},
    });
    expect(response.statusCode).toBe(400);
  });

  it('keeps the album status when a director note is dismissed', async () => {
    const testApp = await createTestApp();
    const directed = await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/direct` });
    const openNote = directed.json().directorNotes.find((note: { status: string }) => note.status === 'open');
    const response = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/director-notes/${openNote.id}/dismiss`,
    });
    expect(response.json()).toMatchObject({ status: 'directing', revision: 3 });
  });

  it('keeps earlier screenplay cuts when rebuilding', async () => {
    const testApp = await createTestApp();
    const first = await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/screenplay`, payload: {} });
    const second = await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/screenplay`, payload: {} });
    expect(second.json().screenplay.id).not.toBe(first.json().screenplay.id);
    expect(second.json().previousScreenplays.map((cut: { id: string }) => cut.id)).toEqual([
      first.json().screenplay.id,
      demoAlbum.screenplay?.id,
    ]);
  });

  it('covers every memory in a demo screenplay for long albums', async () => {
    const testApp = await createTestApp();
    const created = await testApp.inject({ method: 'POST', url: '/v1/albums', payload: { title: 'Long album', theme: 'Many small moments' } });
    const albumId = created.json().id as string;
    let album = created.json();
    for (let index = 1; index <= 11; index += 1) {
      const added = await testApp.inject({
        method: 'POST',
        url: `/v1/albums/${albumId}/memories`,
        payload: { title: `Moment ${index}`, sourceText: `This is the remembered moment number ${index} on the trip.` },
      });
      album = added.json();
    }
    const response = await testApp.inject({ method: 'POST', url: `/v1/albums/${albumId}/screenplay`, payload: {} });
    expect(response.statusCode).toBe(201);
    const scenes = response.json().screenplay.scenes as Array<{ sourceMemoryIds: string[] }>;
    expect(scenes.length).toBeLessThanOrEqual(8);
    expect(scenes.flatMap((scene) => scene.sourceMemoryIds)).toEqual(album.memories.map((memory: { id: string }) => memory.id));
  });

  it('generates a screenplay cut tied to the current album revision', async () => {
    const testApp = await createTestApp();
    const response = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/screenplay`,
      payload: { directorIntent: 'Make the missed train feel funny until the rooftop changes its meaning.' },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ status: 'screenplay', screenplay: { albumRevision: 3 } });
    expect(response.json().screenplay.scenes).toHaveLength(3);
    expect(response.json().screenplay.scenes[0].lines.length).toBeGreaterThanOrEqual(5);
    expect(response.json().screenplay.scenes[0].groundedDetails).toEqual(
      expect.arrayContaining([
        expect.stringContaining('We reached the platform as the last train pulled away.'),
        expect.stringContaining('Emotion as remembered:'),
      ]),
    );
  });
});
