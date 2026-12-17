'use client';

import { useSyncExternalStore } from 'react';

export type StudioView = 'timeline' | 'screenplay' | 'session';
export type MemoryStage = 'questions' | 'notebook' | 'story';

export type AppRoute =
  | { kind: 'share'; into: string | null }
  | { kind: 'memory'; albumId: string; memoryId: string; stage: MemoryStage }
  /** `memoryId` is the memory opened on the album's timeline, kept in `?memory=` so a notebook can lead back to it. */
  | { kind: 'studio'; albumId: string | null; view: StudioView; memoryId?: string };

const VIEW_SEGMENTS: Record<StudioView, string> = { timeline: '', screenplay: 'screenplay', session: 'questions' };

// A mistyped or truncated link can hold a broken escape like "%E0"; it is kept as typed instead of crashing the app.
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function parseRoute(url: string): AppRoute {
  const [pathname = '', search = ''] = url.split('?');
  const parts = pathname.split('/').filter(Boolean).map(decodeSegment);
  if (parts[0] !== 'albums') return { kind: 'share', into: null };
  const [, albumId, section, memoryId, stage] = parts;
  if (!albumId) return { kind: 'studio', albumId: null, view: 'timeline' };
  if (section === 'new-memory') return { kind: 'share', into: albumId };
  if (section === 'memories' && memoryId) {
    return { kind: 'memory', albumId, memoryId, stage: stage === 'notebook' || stage === 'story' ? stage : 'questions' };
  }
  const view = (Object.keys(VIEW_SEGMENTS) as StudioView[]).find((key) => VIEW_SEGMENTS[key] === (section ?? '')) ?? 'timeline';
  const openMemory = new URLSearchParams(search).get('memory');
  return { kind: 'studio', albumId, view, ...(openMemory && view === 'timeline' ? { memoryId: openMemory } : {}) };
}

export function formatRoute(route: AppRoute): string {
  const id = (value: string) => encodeURIComponent(value);
  if (route.kind === 'share') return route.into ? `/albums/${id(route.into)}/new-memory` : '/';
  if (route.kind === 'memory') {
    const base = `/albums/${id(route.albumId)}/memories/${id(route.memoryId)}`;
    return route.stage === 'questions' ? base : `${base}/${route.stage}`;
  }
  if (!route.albumId) return '/albums';
  const segment = VIEW_SEGMENTS[route.view];
  const open = route.view === 'timeline' && route.memoryId ? `?memory=${id(route.memoryId)}` : '';
  return `/albums/${id(route.albumId)}${segment ? `/${segment}` : ''}${open}`;
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

export function navigate(route: AppRoute, { replace = false, scroll = true } = {}) {
  const path = formatRoute(route);
  if (path === currentUrl()) return;
  window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
  listeners.forEach((listener) => listener());
  if (scroll) window.scrollTo({ top: 0 });
}

function currentUrl() {
  return window.location.pathname + window.location.search;
}

/**
 * The page the person is on, kept in the address bar so back and forward work.
 * Every path renders the same client app; the server passes the requested path so the first paint matches it.
 */
export function useAppRoute(serverPath = '/'): AppRoute {
  const url = useSyncExternalStore(subscribe, currentUrl, () => serverPath);
  return parseRoute(url);
}
