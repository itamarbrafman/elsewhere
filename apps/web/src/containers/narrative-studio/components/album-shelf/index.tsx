import { Trash2 } from 'lucide-react';
import type { AlbumSummary } from '@elsewhere/contracts';

/** Albums as a quiet row of names; the current one is pressed, and hovering it reveals a trash can beneath to delete it. */
export function AlbumShelf({
  albums,
  currentId,
  onSelect,
  onNew,
  onDelete,
}: {
  albums: AlbumSummary[];
  currentId: string;
  onSelect: (albumId: string) => void;
  onNew: () => void;
  onDelete: ((album: AlbumSummary) => void) | null;
}) {
  return (
    <nav className="album-shelf haze-in mx-auto max-w-4xl px-5 text-center" aria-label="Albums">
      <p className="text-xs uppercase tracking-[0.2em] text-[var(--haze-soft)]">Your albums</p>
      <div className="mt-3 flex flex-wrap items-start justify-center gap-x-2 gap-y-7">
        {albums.map((album) =>
          album.id === currentId ? (
            <span key={album.id} className="album-current">
              <button className="haze-chip" aria-pressed onClick={() => onSelect(album.id)}>
                {album.title}
              </button>
              {onDelete ? (
                <button className="album-trash" onClick={() => onDelete(album)} aria-label={`Delete ${album.title}`} title="Delete this album">
                  <Trash2 size={14} />
                </button>
              ) : null}
            </span>
          ) : (
            <button key={album.id} className="haze-chip" aria-pressed={false} onClick={() => onSelect(album.id)}>
              {album.title}
            </button>
          ),
        )}
        <button className="haze-chip haze-chip-quiet" onClick={onNew} aria-label="Create album">+ New album</button>
      </div>
    </nav>
  );
}
