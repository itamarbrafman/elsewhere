import { useState, type FormEvent } from 'react';
import { MAX_SESSION_QUESTIONS, NOTEBOOK_OFFER_AFTER, type AlbumMemory, type DirectorNote } from '@elsewhere/contracts';
import { MicButton } from '@/containers/narrative-studio/components/studio-ui';

export function QuestionStep({
  memory,
  question,
  answered,
  asking,
  answering,
  building,
  onAnswer,
  onSkip,
  onKeepGoing,
  onShowNotebook,
}: {
  memory: AlbumMemory;
  question: DirectorNote | null;
  answered: number;
  asking: boolean;
  answering: boolean;
  building: boolean;
  onAnswer: (noteId: string, response: string) => Promise<unknown>;
  onSkip: (noteId: string) => void;
  onKeepGoing: () => void;
  onShowNotebook: () => void;
}) {
  const [answer, setAnswer] = useState('');
  const offerNotebook = answered >= NOTEBOOK_OFFER_AFTER;
  const resting = !question && !asking && answered >= MAX_SESSION_QUESTIONS;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!question || answer.trim().length < 2) return;
    void onAnswer(question.id, answer.trim()).then(() => setAnswer('')).catch(() => undefined);
  }

  return (
    <div className="mx-auto max-w-xl px-5 pb-24 pt-14 md:pt-20">
      <p className="text-center font-serif text-base italic text-[var(--haze-soft)]">{memory.title}</p>
      <div className="mt-5 flex justify-center gap-1.5" aria-label={`${answered} answered`}>
        {Array.from({ length: Math.max(NOTEBOOK_OFFER_AFTER, Math.min(answered + 1, MAX_SESSION_QUESTIONS)) }, (_, index) => (
          <span key={index} className={`haze-dot ${index < answered ? 'haze-dot-filled' : ''}`} />
        ))}
      </div>

      {question ? (
        <form key={question.id} onSubmit={submit} className="haze-in mt-12">
          <label htmlFor="answer" className="block text-center font-serif text-3xl leading-snug md:text-4xl">{question.question}</label>
          <textarea
            id="answer"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            rows={3}
            className="haze-input mt-8 text-center text-lg"
            autoFocus
          />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <MicButton value={answer} onChange={setAnswer} />
            <button type="button" className="haze-link ml-auto text-sm" onClick={() => onSkip(question.id)} disabled={answering}>Skip</button>
            <button className="haze-button" disabled={answering || answer.trim().length < 2}>{answering ? 'Keeping it…' : 'Answer'}</button>
          </div>
        </form>
      ) : asking ? (
        <p className="haze-breathe mt-16 text-center font-serif text-xl italic text-[var(--haze-soft)]" role="status">The director is listening…</p>
      ) : resting ? (
        <p className="haze-in mt-16 text-center font-serif text-2xl">That&rsquo;s a lot to have remembered.</p>
      ) : (
        <div className="haze-in mt-16 text-center">
          <button className="haze-button" onClick={onKeepGoing}>Ask me another question</button>
        </div>
      )}

      {offerNotebook || resting ? (
        <div className="haze-in mt-14 flex flex-col items-center gap-3">
          <button className="haze-button" onClick={onShowNotebook} disabled={building}>{building ? 'Writing your notebook…' : 'See your notebook'}</button>
          {resting ? <button className="haze-link text-sm" onClick={onKeepGoing}>Keep going</button> : <p className="text-xs text-[var(--haze-soft)]">or keep answering</p>}
        </div>
      ) : (
        <div className="mt-14 text-center">
          <button className="haze-link text-sm" onClick={onShowNotebook} disabled={building || answered === 0}>
            {building ? 'Writing your notebook…' : 'Show me what you have'}
          </button>
        </div>
      )}
    </div>
  );
}
