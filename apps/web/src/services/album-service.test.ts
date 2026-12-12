import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoAlbum } from '@elsewhere/contracts';
import { addMemory, deleteAlbum, generateScreenplay, getAlbum, listAlbums } from './album-service';

function respondWith(body: unknown, status = 200) {
  return vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('album service', () => {
  it('calls the backend proxy and validates the album response', async () => {
    const fetchMock = respondWith(demoAlbum);
    vi.stubGlobal('fetch', fetchMock);

    const album = await getAlbum(demoAlbum.id);

    expect(album.id).toBe(demoAlbum.id);
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/backend/albums/${demoAlbum.id}`,
      expect.objectContaining({ method: 'GET', headers: {} }),
    );
  });

  it('deletes an album without a JSON body and accepts an empty 204 response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(deleteAlbum(demoAlbum.id)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(`/api/backend/albums/${demoAlbum.id}`, { method: 'DELETE', headers: {} });
  });

  it('sends validated input with defaults applied', async () => {
    const fetchMock = respondWith(demoAlbum, 201);
    vi.stubGlobal('fetch', fetchMock);

    await addMemory(
      demoAlbum.id,
      {
        title: '  Breakfast  ',
        sourceText: 'We ate fries at the diner and talked about old movies.',
      } as Parameters<typeof addMemory>[1],
      3,
    );

    const init = fetchMock.mock.calls[0]![1];
    expect(JSON.parse(init.body)).toMatchObject({ title: 'Breakfast', emotionalBeat: 'connection', people: [], factualAnchors: [] });
    expect(init.headers).toMatchObject({ 'If-Match': '"3"' });
  });

  it('rejects invalid input before making a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(generateScreenplay(demoAlbum.id, { directorIntent: 'x' }, 3)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('surfaces the API error message', async () => {
    vi.stubGlobal('fetch', respondWith({ message: 'Ollama is not reachable.' }, 503));
    await expect(generateScreenplay(demoAlbum.id, { directorIntent: 'Keep it quiet.' }, 3)).rejects.toThrow('Ollama is not reachable.');
  });

  it('reports a revision conflict as a 409 ApiError', async () => {
    vi.stubGlobal('fetch', respondWith({ message: 'This album changed somewhere else.' }, 409));
    await expect(generateScreenplay(demoAlbum.id, { directorIntent: 'Keep it quiet.' }, 2)).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      message: 'This album changed somewhere else.',
    });
  });

  it('explains when the API is not running', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    await expect(listAlbums()).rejects.toThrow('The Elsewhere studio API is not running');
  });

  it('rejects a response that does not match the contract', async () => {
    vi.stubGlobal('fetch', respondWith([{ id: 'broken' }]));
    await expect(listAlbums()).rejects.toThrow();
  });
});
