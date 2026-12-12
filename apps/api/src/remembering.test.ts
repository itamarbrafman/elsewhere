import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { demoAlbum, type MemoryAlbum } from '@elsewhere/contracts';
import { buildApp } from './app.js';
import { InMemoryAlbumRepository } from './repositories/album-repository.js';
import { PhotoStore } from './repositories/photo-store.js';

let app: Awaited<ReturnType<typeof buildApp>> | undefined;
let photoDirectory: string | undefined;

async function createTestApp() {
  photoDirectory = await mkdtemp(path.join(os.tmpdir(), 'elsewhere-photos-'));
  app = await buildApp({ albums: new InMemoryAlbumRepository([demoAlbum]), photos: new PhotoStore(photoDirectory) });
  return app;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
  if (photoDirectory) await rm(photoDirectory, { recursive: true, force: true });
  photoDirectory = undefined;
});

async function newAlbum(testApp: NonNullable<typeof app>): Promise<MemoryAlbum> {
  const created = await testApp.inject({ method: 'POST', url: '/v1/albums', payload: { title: 'Grandma', theme: 'Her kitchen' } });
  return created.json();
}

function sceneLines(album: MemoryAlbum) {
  return album.screenplay!.scenes.flatMap((scene) => scene.lines);
}

describe('remembered and imagined lines', () => {
  it('marks every demo-mode line as remembered, because it only restates the memories', async () => {
    const testApp = await createTestApp();
    const response = await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/screenplay`, payload: {} });
    const lines = sceneLines(response.json()).filter((line) => line.type !== 'transition');
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((line) => 'provenance' in line && line.provenance === 'remembered')).toBe(true);
    expect(lines.map((line) => line.text)).not.toContain('The cut stays with only what has been supplied.');
  });

  it('keeps, rewrites, and corrects lines; a correction becomes source material', async () => {
    const testApp = await createTestApp();
    const scene = demoAlbum.screenplay!.scenes[1]!;
    const londonIndex = scene.lines.findIndex((line) => line.text.includes('London'));

    const kept = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/screenplay/lines`,
      headers: { 'if-match': '"3"' },
      payload: { action: 'keep', sceneId: scene.id, lineIndex: 2 },
    });
    expect(kept.statusCode).toBe(200);
    expect(kept.json().screenplay.scenes[1].lines[2].provenance).toBe('kept');
    expect(kept.json().revision).toBe(3);

    const keepRemembered = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/screenplay/lines`,
      payload: { action: 'keep', sceneId: scene.id, lineIndex: 0 },
    });
    expect(keepRemembered.statusCode).toBe(400);

    const rewritten = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/screenplay/lines`,
      payload: { action: 'rewrite', sceneId: scene.id, lineIndex: 3, text: 'So when were you going to say it?' },
    });
    expect(rewritten.json().screenplay.scenes[1].lines[3]).toMatchObject({ text: 'So when were you going to say it?', provenance: 'rewritten' });
    expect(rewritten.json().revision).toBe(3);

    const corrected = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/screenplay/lines`,
      headers: { 'if-match': '"3"' },
      payload: { action: 'correct', sceneId: scene.id, lineIndex: londonIndex, text: 'I took the job in Lisbon.' },
    });
    const album: MemoryAlbum = corrected.json();
    expect(album.revision).toBe(4);
    expect(album.screenplay!.albumRevision).toBe(4);
    expect(album.screenplay!.scenes[1]!.lines[londonIndex]).toMatchObject({ text: 'I took the job in Lisbon.', provenance: 'corrected' });
    expect(album.directorNotes.at(-1)).toMatchObject({ approach: 'correction', status: 'answered', response: 'I took the job in Lisbon.' });
    expect(album.screenplay!.scenes[1]!.groundedDetails.join(' ')).toContain('I took the job in Lisbon.');

    const rebuilt = await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/screenplay`, payload: {} });
    // The rebuilt cut is told from the memory's notebook, which now holds the correction in second person.
    expect(sceneLines(rebuilt.json()).map((line) => line.text)).toContain('You took the job in Lisbon.');
  });

  it('refuses to review a transition line', async () => {
    const testApp = await createTestApp();
    const scene = demoAlbum.screenplay!.scenes[1]!;
    const response = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/screenplay/lines`,
      payload: { action: 'rewrite', sceneId: scene.id, lineIndex: scene.lines.length - 1, text: 'Fade out.' },
    });
    expect(response.statusCode).toBe(400);
  });
});

describe('remembering session', () => {
  it('accepts a one-line memory and asks it to grow first', async () => {
    const testApp = await createTestApp();
    const album = await newAlbum(testApp);
    const added = await testApp.inject({ method: 'POST', url: `/v1/albums/${album.id}/memories`, payload: { title: 'Soup', sourceText: 'Her soup.' } });
    expect(added.statusCode).toBe(201);

    const directed = await testApp.inject({ method: 'POST', url: `/v1/albums/${album.id}/direct` });
    const open = directed.json().directorNotes.filter((note: { status: string }) => note.status === 'open');
    expect(open[0]).toMatchObject({ approach: 'expand', priority: 1 });
    expect(open.length).toBeGreaterThan(1);
  });

  it('adds an answer to the timeline as its own memory, after the memory it was about', async () => {
    const testApp = await createTestApp();
    const directed = await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/direct` });
    const transition = directed
      .json()
      .directorNotes.find((note: { status: string; approach: string; relatedMemoryIds: string[] }) => note.status === 'open' && note.approach === 'transition');
    expect(transition.relatedMemoryIds[0]).toBe('memory-platform');

    const answered = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${demoAlbum.id}/director-notes/${transition.id}/answer`,
      payload: { response: 'We walked along the river without talking.', asMemory: { title: 'The river walk' } },
    });
    const album: MemoryAlbum = answered.json();
    const ordered = [...album.memories].sort((left, right) => left.position - right.position).map((memory) => memory.title);
    expect(ordered).toEqual(['The missed train', 'The river walk', 'The rooftop confession', 'Breakfast at dawn']);
    const note = album.directorNotes.find((item) => item.id === transition.id)!;
    expect(note.becameMemoryId).toBe(album.memories.find((memory) => memory.title === 'The river walk')!.id);

    const screenplay = await testApp.inject({ method: 'POST', url: `/v1/albums/${demoAlbum.id}/screenplay`, payload: {} });
    const details = (screenplay.json() as MemoryAlbum).screenplay!.scenes.flatMap((scene) => scene.groundedDetails);
    expect(details.filter((detail) => detail.includes('We walked along the river'))).toHaveLength(1);
    expect(details.some((detail) => detail.startsWith('Director clarification') && detail.includes('river'))).toBe(false);
  });

  it('adds several memories in one change', async () => {
    const testApp = await createTestApp();
    const album = await newAlbum(testApp);
    const response = await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${album.id}/memories/batch`,
      headers: { 'if-match': '"1"' },
      payload: { memories: [{ title: 'One', sourceText: 'First.' }, { title: 'Two', sourceText: 'Second.' }] },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ revision: 2 });
    expect(response.json().memories.map((memory: { title: string; position: number }) => [memory.title, memory.position])).toEqual([
      ['One', 0],
      ['Two', 1],
    ]);
  });

  it('splits a free-form account into memory drafts without saving them', async () => {
    const testApp = await createTestApp();
    const response = await testApp.inject({
      method: 'POST',
      url: '/v1/memory-drafts',
      payload: { text: 'We drove to the coast in August.\n\nAt night the power went out and we played cards by candlelight.' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().drafts).toEqual([
      expect.objectContaining({ title: 'We drove to the coast…', sourceText: 'We drove to the coast in August.' }),
      expect.objectContaining({ sourceText: 'At night the power went out and we played cards by candlelight.' }),
    ]);
  });
});

describe('photos', () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );

  it('stores a photo locally and serves it back', async () => {
    const testApp = await createTestApp();
    const uploaded = await testApp.inject({ method: 'POST', url: '/v1/photos', headers: { 'content-type': 'image/png' }, payload: png });
    expect(uploaded.statusCode).toBe(201);
    const { photoId } = uploaded.json();
    expect(photoId).toMatch(/\.png$/);

    const fetched = await testApp.inject({ method: 'GET', url: `/v1/photos/${photoId}` });
    expect(fetched.statusCode).toBe(200);
    expect(fetched.headers['content-type']).toBe('image/png');
    expect(fetched.rawPayload.equals(png)).toBe(true);
  });

  it('rejects other file types and unknown or unsafe photo ids', async () => {
    const testApp = await createTestApp();
    const wrongType = await testApp.inject({ method: 'POST', url: '/v1/photos', headers: { 'content-type': 'text/plain' }, payload: 'hello' });
    expect(wrongType.statusCode).toBe(415);
    expect((await testApp.inject({ method: 'GET', url: '/v1/photos/..%2F..%2Fsecret.png' })).statusCode).toBe(404);
  });

  it('asks about the moment around a photo', async () => {
    const testApp = await createTestApp();
    const album = await newAlbum(testApp);
    const { photoId } = (await testApp.inject({ method: 'POST', url: '/v1/photos', headers: { 'content-type': 'image/png' }, payload: png })).json();
    await testApp.inject({
      method: 'POST',
      url: `/v1/albums/${album.id}/memories`,
      payload: { title: 'Kitchen photo', sourceText: 'Grandma laughing at the stove while the radio played.', photoId },
    });
    const directed = await testApp.inject({ method: 'POST', url: `/v1/albums/${album.id}/direct` });
    expect(directed.json().directorNotes.find((note: { status: string }) => note.status === 'open')).toMatchObject({ approach: 'photo' });
  });
});
