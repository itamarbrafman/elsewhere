import { useRef, useState, type FormEvent } from 'react';
import type { AlbumSummary, RecentMemory } from '@elsewhere/contracts';
import { MicButton } from '@/containers/narrative-studio/components/studio-ui';
import { DreamSky } from '@/components/common/dream-sky';

/** Where a shared memory goes; with no choice it joins the scattered "Memories" album. */
export type AlbumChoiceValue = { kind: 'existing'; album: AlbumSummary } | { kind: 'new'; title: string };

const MAX_SHOWN = 8;

function choiceLabel(choice: AlbumChoiceValue) {
  return choice.kind === 'existing' ? choice.album.title : choice.title.trim() || 'a new album';
}

export function ShareStep({
  initialChoice,
  albums: shelves,
  earlier,
  pending,
  onShare,
  onOpen,
}: {
  initialChoice: AlbumChoiceValue | null;
  albums: AlbumSummary[];
  earlier: RecentMemory[];
  pending: boolean;
  onShare: (text: string, choice: AlbumChoiceValue | null) => void;
  onOpen: (memory: RecentMemory) => void;
}) {
  const [text, setText] = useState('');
  const [choice, setChoice] = useState<AlbumChoiceValue | null>(initialChoice);
  const [choosing, setChoosing] = useState(false);
  const [shelf, setShelf] = useState<string | null>(null);
  const albumsWithMemories = [...new Map(earlier.map((memory) => [memory.albumId, memory.albumTitle])).entries()];
  const shown = earlier.filter((memory) => shelf === null || memory.albumId === shelf).slice(0, MAX_SHOWN);
  const aura = useRef<HTMLDivElement>(null);
  const newAlbum = useRef<HTMLInputElement>(null);

  // Slowing the running animations through their playback rate eases them down without the jump a CSS duration change causes.
  function easeAura(rate: number) {
    aura.current?.getAnimations?.({ subtree: true }).forEach((animation) => animation.updatePlaybackRate(rate));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (text.trim().length >= 3 && ready) onShare(text.trim(), choice);
  }

  const ready = choice?.kind !== 'new' || choice.title.trim().length >= 2;
  const pick = (next: AlbumChoiceValue | null) => {
    setChoice(next);
    setChoosing(next?.kind === 'new');
    if (next?.kind === 'new') requestAnimationFrame(() => newAlbum.current?.focus({ preventScroll: true }));
  };

  return (
    <div className="mx-auto max-w-xl px-5 pb-24 pt-16 md:pt-24">
      <DreamSky />
      <form onSubmit={submit} className="haze-in relative z-[1]">
        <label htmlFor="memory-text" className="block text-center font-serif text-3xl leading-snug md:text-4xl">
          Share one memory.
        </label>
        <p className="mt-3 text-center text-sm text-[var(--haze-soft)]">One line is enough. The director will ask the rest, one question at a time.</p>
        <div className="mt-6 text-center text-sm text-[var(--haze-soft)]">
          <p key={choice ? choiceLabel(choice) : 'none'} className="haze-swap">
            {choice ? (
              <>
                Keeping it in <span className="font-serif text-base italic text-[var(--haze-ink)]">{choiceLabel(choice)}</span>
                {' · '}
                <button type="button" className="haze-link" onClick={() => setChoosing(!choosing)} aria-expanded={choosing}>change</button>
              </>
            ) : (
              <button type="button" className="haze-link" onClick={() => setChoosing(!choosing)} aria-expanded={choosing}>You can choose a memory album if you want.</button>
            )}
          </p>
          <div className="haze-collapse" data-open={choosing} inert={!choosing}>
            <div>
              <div className="flex flex-wrap justify-center gap-2 pt-4" role="group" aria-label="Keep this memory in">
                <button type="button" className="haze-chip" aria-pressed={choice === null} onClick={() => pick(null)}>Scattered memories</button>
                {shelves.map((album) => (
                  <button key={album.id} type="button" className="haze-chip" aria-pressed={choice?.kind === 'existing' && choice.album.id === album.id} onClick={() => pick({ kind: 'existing', album })}>
                    {album.title}
                  </button>
                ))}
                <button type="button" className="haze-chip" aria-pressed={choice?.kind === 'new'} onClick={() => pick({ kind: 'new', title: choice?.kind === 'new' ? choice.title : '' })}>+ New album</button>
              </div>
              <div className="haze-collapse" data-open={choice?.kind === 'new'} inert={choice?.kind !== 'new'}>
                <div>
                  <div className="pt-3">
                    <label className="sr-only" htmlFor="share-new-album">New album name</label>
                    <input
                      ref={newAlbum}
                      id="share-new-album"
                      value={choice?.kind === 'new' ? choice.title : ''}
                      onChange={(event) => setChoice({ kind: 'new', title: event.target.value })}
                      placeholder="Midburn 2027, Grandma's kitchen…"
                      className="haze-input !w-64 text-center"
                      maxLength={120}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="memory-aura mt-20">
          <div ref={aura} className="aura-field" aria-hidden="true">
            <span className="aura-core" />
            <span className="aura-rings">
              <span className="aura-ring" />
              <span className="aura-ring aura-ring-2" />
              <span className="aura-ring aura-ring-3" />
            </span>
          </div>
          <textarea
            id="memory-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onFocus={() => easeAura(0.4)}
            onBlur={() => easeAura(1)}
            rows={4}
            maxLength={8_000}
            placeholder="My grandmother gave me her coat on the bakery steps…"
            className="aura-input"
          />
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <MicButton value={text} onChange={setText} />
          <button className="haze-button ml-auto" disabled={pending || !ready || text.trim().length < 3}>{pending ? 'Settling it in…' : 'Begin'}</button>
        </div>
      </form>

      {earlier.length ? (
        <section className="haze-in relative z-[1] mt-20" style={{ animationDelay: '500ms' }} aria-labelledby="earlier-title">
          <p id="earlier-title" className="text-center text-xs uppercase tracking-[0.2em] text-[var(--haze-soft)]">Earlier memories</p>
          {albumsWithMemories.length > 1 ? (
            <div className="mt-4 flex flex-wrap justify-center gap-2" role="group" aria-label="Show memories from">
              <button className="haze-chip" aria-pressed={shelf === null} onClick={() => setShelf(null)}>All</button>
              {albumsWithMemories.map(([albumId, albumTitle]) => (
                <button key={albumId} className="haze-chip" aria-pressed={shelf === albumId} onClick={() => setShelf(albumId)}>{albumTitle}</button>
              ))}
            </div>
          ) : null}
          <ul key={shelf ?? 'all'} className="haze-swap mt-5 space-y-3 text-center">
            {shown.map((memory) => (
              <li key={memory.memoryId}>
                <button className="haze-link font-serif text-lg" onClick={() => onOpen(memory)}>{memory.title}</button>
                {shelf === null && albumsWithMemories.length > 1 ? (
                  <span className="mt-0.5 block text-[0.68rem] uppercase tracking-[0.18em] text-[var(--haze-soft)]">{memory.albumTitle}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
