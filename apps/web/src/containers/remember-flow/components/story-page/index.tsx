import type { NotebookStory } from '@elsewhere/contracts';
import { useReadAloud } from '@/hooks/use-read-aloud';

export function StoryPage({
  story,
  stale,
  telling,
  onTellAgain,
  onBack,
}: {
  story: NotebookStory;
  stale: boolean;
  telling: boolean;
  onTellAgain: () => void;
  onBack: () => void;
}) {
  const voice = useReadAloud();

  return (
    <article className="mx-auto max-w-xl px-5 pb-24 pt-10 md:pt-16">
      <h1 className="haze-in text-center font-serif text-3xl leading-tight md:text-5xl">{story.title}</h1>

      {stale ? (
        <p className="haze-in mt-6 text-center text-sm text-[var(--haze-soft)]">
          The notebook has changed since this was told.{' '}
          <button className="haze-link" onClick={onTellAgain} disabled={telling}>{telling ? 'Telling it again…' : 'Tell it again'}</button>
        </p>
      ) : null}

      <div className="mt-12 space-y-6 font-serif text-xl leading-relaxed md:text-[1.35rem]">
        {story.paragraphs.map((paragraph, index) => (
          <p key={`${story.createdAt}-${index}`} className="haze-in" style={{ animationDelay: `${400 + index * 900}ms` }}>
            {paragraph}
          </p>
        ))}
      </div>

      <div className="mt-16 flex flex-col items-center gap-4">
        {voice.available ? (
          <button className="haze-button" onClick={() => (voice.speaking ? voice.stop() : voice.speak([story.title, ...story.paragraphs]))}>
            {voice.speaking ? 'Stop' : 'Read it to me'}
          </button>
        ) : null}
        <button className="haze-link text-sm" onClick={onBack}>Back to the notebook</button>
      </div>
    </article>
  );
}
