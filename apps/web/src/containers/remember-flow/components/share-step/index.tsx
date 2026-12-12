import { useState, type FormEvent } from 'react';
import type { AlbumMemory } from '@elsewhere/contracts';
import { MicButton } from '@/containers/narrative-studio/components/studio-ui';

export function ShareStep({
  pending,
  earlier,
  onShare,
  onOpen,
}: {
  pending: boolean;
  earlier: AlbumMemory[];
  onShare: (text: string) => void;
  onOpen: (memoryId: string) => void;
}) {
  const [text, setText] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    if (text.trim().length >= 3) onShare(text.trim());
  }

  return (
    <div className="mx-auto max-w-xl px-5 pb-24 pt-16 md:pt-24">
      <form onSubmit={submit} className="haze-in">
        <label htmlFor="memory-text" className="block text-center font-serif text-3xl leading-snug md:text-4xl">
          Share one memory.
        </label>
        <p className="mt-3 text-center text-sm text-[var(--haze-soft)]">One line is enough. The director will ask the rest, one question at a time.</p>
        <textarea
          id="memory-text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={4}
          placeholder="My grandmother gave me her coat on the bakery steps…"
          className="haze-input mt-8 text-lg"
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <MicButton value={text} onChange={setText} />
          <button className="haze-button ml-auto" disabled={pending || text.trim().length < 3}>
            {pending ? 'Settling in…' : 'Begin'}
          </button>
        </div>
      </form>

      {earlier.length ? (
        <section className="haze-in mt-20" style={{ animationDelay: '500ms' }}>
          <p className="text-center text-xs uppercase tracking-[0.2em] text-[var(--haze-soft)]">Earlier memories</p>
          <ul className="mt-4 space-y-2 text-center">
            {earlier.map((memory) => (
              <li key={memory.id}>
                <button className="haze-link font-serif text-lg" onClick={() => onOpen(memory.id)}>{memory.title}</button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
