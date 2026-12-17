import { describe, expect, it } from 'vitest';
import { formatRoute, parseRoute, type AppRoute } from './use-app-route';

describe('app routes', () => {
  const routes: [string, AppRoute][] = [
    ['/', { kind: 'share', into: null }],
    ['/albums/album-1/new-memory', { kind: 'share', into: 'album-1' }],
    ['/albums/album-1/memories/memory-1', { kind: 'memory', albumId: 'album-1', memoryId: 'memory-1', stage: 'questions' }],
    ['/albums/album-1/memories/memory-1/notebook', { kind: 'memory', albumId: 'album-1', memoryId: 'memory-1', stage: 'notebook' }],
    ['/albums/album-1/memories/memory-1/story', { kind: 'memory', albumId: 'album-1', memoryId: 'memory-1', stage: 'story' }],
    ['/albums', { kind: 'studio', albumId: null, view: 'timeline' }],
    ['/albums/album-1', { kind: 'studio', albumId: 'album-1', view: 'timeline' }],
    ['/albums/album-1/screenplay', { kind: 'studio', albumId: 'album-1', view: 'screenplay' }],
    ['/albums/album-1/questions', { kind: 'studio', albumId: 'album-1', view: 'session' }],
    ['/albums/album-1?memory=memory-1', { kind: 'studio', albumId: 'album-1', view: 'timeline', memoryId: 'memory-1' }],
  ];

  it.each(routes)('reads and writes %s', (path, route) => {
    expect(parseRoute(path)).toEqual(route);
    expect(formatRoute(route)).toBe(path);
  });

  it('sends unknown paths to the share page and keeps odd ids intact', () => {
    expect(parseRoute('/somewhere/else')).toEqual({ kind: 'share', into: null });
    expect(parseRoute('/albums/a1/nonsense')).toEqual({ kind: 'studio', albumId: 'a1', view: 'timeline' });
    expect(parseRoute('/albums/a1/nonsense?memory=m1')).toEqual({ kind: 'studio', albumId: 'a1', view: 'timeline', memoryId: 'm1' });
    expect(parseRoute('/albums/a1%E0/screenplay')).toEqual({ kind: 'studio', albumId: 'a1%E0', view: 'screenplay' });
    const route: AppRoute = { kind: 'studio', albumId: 'a b/c', view: 'screenplay' };
    expect(parseRoute(formatRoute(route))).toEqual(route);
  });
});
