'use client';

import { useSyncExternalStore } from 'react';

const KEY = 'elsewhere.album';
const listeners = new Set<() => void>();
// Private windows can refuse storage; the choice is then held here and lasts only for this visit.
let storageRefused = false;
let heldAlbumId: string | null = null;

function read(): string | null {
  if (storageRefused) return heldAlbumId;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return heldAlbumId;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The album the person last chose to keep memories in, remembered in this browser across reloads. */
export function useRememberedAlbum(): [string | null, (albumId: string | null) => void] {
  const albumId = useSyncExternalStore(subscribe, read, () => null);
  function remember(next: string | null) {
    heldAlbumId = next;
    try {
      if (next) window.localStorage.setItem(KEY, next);
      else window.localStorage.removeItem(KEY);
    } catch {
      storageRefused = true;
    }
    listeners.forEach((listener) => listener());
  }
  return [albumId, remember];
}
