import { useState, type FormEvent } from 'react';
import type { AlbumSummary } from '@elsewhere/contracts';

export type AlbumChoiceValue = { kind: 'scattered' } | { kind: 'existing'; album: AlbumSummary } | { kind: 'new'; title: string };

export function AlbumChoice({
  albums,
  pending,
  onChoose,
  onBack,
}: {
  albums: AlbumSummary[];
  pending: boolean;
  onChoose: (choice: AlbumChoiceValue) => void;
  onBack: () => void;
}) {
  const [naming, setNaming] = useState(false);
  const [title, setTitle] = useState('');

  function create(event: FormEvent) {
    event.preventDefault();
    if (title.trim().length >= 2) onChoose({ kind: 'new', title: title.trim() });
  }

  return (
    <div className="mx-auto max-w-xl px-5 pb-24 pt-16 md:pt-24">
      <section className="haze-in" aria-labelledby="album-choice-title">
        <h1 id="album-choice-title" className="text-center font-serif text-3xl leading-snug md:text-4xl">Where should this memory live?</h1>
        <p className="mt-3 text-center text-sm text-[var(--haze-soft)]">You can keep it on its own, or put it with others.</p>

        <div className="mt-10 flex flex-col items-center gap-3">
          <button className="haze-button" onClick={() => onChoose({ kind: 'scattered' })} disabled={pending}>
            Keep it with my scattered memories
          </button>

          {albums.length ? (
            <div className="mt-6 w-full text-center">
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--haze-soft)]">Or in an album</p>
              <ul className="mt-3 flex flex-wrap justify-center gap-2">
                {albums.map((album) => (
                  <li key={album.id}>
                    <button className="haze-chip" onClick={() => onChoose({ kind: 'existing', album })} disabled={pending}>
                      {album.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="mt-6 w-full text-center">
            {naming ? (
              <form className="haze-in flex flex-wrap items-end justify-center gap-3" onSubmit={create}>
                <label className="sr-only" htmlFor="new-album-title">New album name</label>
                <input
                  id="new-album-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Midburn 2027, Grandma's kitchen…"
                  className="haze-input !w-64 text-center"
                  maxLength={120}
                  autoFocus
                />
                <button className="haze-chip" disabled={pending || title.trim().length < 2}>Create and continue</button>
              </form>
            ) : (
              <button className="haze-link text-sm" onClick={() => setNaming(true)} disabled={pending}>Start a new album</button>
            )}
          </div>
        </div>

        <div className="mt-14 text-center">
          <button className="haze-link text-sm" onClick={onBack} disabled={pending}>Back to the memory</button>
        </div>
        {pending ? <p className="haze-breathe mt-6 text-center text-sm italic text-[var(--haze-soft)]" role="status">Settling it in…</p> : null}
      </section>
    </div>
  );
}
