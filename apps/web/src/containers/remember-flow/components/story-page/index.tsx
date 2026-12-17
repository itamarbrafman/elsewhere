import type { NotebookStory } from '@elsewhere/contracts';
import { useReadAloud } from '@/hooks/use-read-aloud';

export function StoryPage({
  story,
  behind,
  stale,
  telling,
  onRewrite,
  onTellAgain,
  onBack,
}: {
  story: NotebookStory;
  /** The notebook itself is behind what was remembered, so the story needs the notebook written again first. */
  behind: boolean;
  stale: boolean;
  telling: boolean;
  onRewrite: () => void;
  onTellAgain: () => void;
  onBack: () => void;
}) {
  const voice = useReadAloud();

  return (
    <article className="mx-auto max-w-xl px-5 pb-24 pt-10 md:pt-16">
      <h1 className="haze-in text-center font-serif text-3xl leading-tight md:text-5xl">{story.title}</h1>

      {behind ? (
        <p className="haze-in mt-6 text-center text-sm text-[var(--haze-soft)]">
          You have remembered more since this was written.{' '}
          <button className="haze-link" onClick={onRewrite} disabled={telling}>{telling ? 'Writing it again…' : 'Write it again'}</button>
        </p>
      ) : stale ? (
        <p className="haze-in mt-6 text-center text-sm text-[var(--haze-soft)]">
          You have remembered more since this was written.{' '}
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
