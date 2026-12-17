import { BookOpen, Sparkles } from 'lucide-react';
import { isAlbumQuestion, type MemoryAlbum, type NarrativeAnalysis } from '@elsewhere/contracts';

/**
 * One invitation to talk with the director about the album: what they see in it so far, the way into their
 * questions, and (folded away) the rest of their reading.
 */
export function DirectorInvitation({ album, onOpenSession }: { album: MemoryAlbum; onOpenSession: () => void }) {
  const openQuestions = album.directorNotes.filter((note) => note.status === 'open' && isAlbumQuestion(note)).length;
  const analysis = album.analysis;
  return (
    <section className="director-invitation mt-12 text-center" aria-labelledby="director-invitation-title">
      <p id="director-invitation-title" className="eyebrow flex items-center justify-center gap-2"><BookOpen size={13} />The director</p>
      {analysis ? (
        <>
          <p className="mx-auto mt-4 max-w-2xl font-serif text-xl italic leading-8 text-[var(--haze-ink)] md:text-2xl md:leading-9">“{analysis.thesis}”</p>
          <p className="mt-3 text-xs text-[var(--haze-soft)]">
            What they see so far, from timeline cut {analysis.basedOnRevision}
            {analysis.basedOnRevision !== album.revision ? ' · the timeline has changed since' : ''}
          </p>
        </>
      ) : (
        <p className="mx-auto mt-4 max-w-xl font-serif text-xl italic leading-8 text-[var(--haze-soft)]">The director hasn’t read these memories yet.</p>
      )}
      <button onClick={onOpenSession} className="studio-button studio-button-gold mt-6">
        <Sparkles size={15} className="text-[var(--haze-accent)]" />
        <em>
          {openQuestions
            ? `${openQuestions} ${openQuestions === 1 ? 'question' : 'questions'} from the director`
            : analysis
              ? 'Talk with the director about this album'
              : 'Let the director read these memories'}
        </em>
      </button>
      <p className="mt-2 text-xs text-[var(--haze-soft)]">Between the memories: questions about how they connect. Each memory also has its own remembering session.</p>
      {analysis ? <FullReading album={album} analysis={analysis} /> : null}
    </section>
  );
}

function FullReading({ album, analysis }: { album: MemoryAlbum; analysis: NarrativeAnalysis }) {
  const titlesFor = (ids: string[]) =>
    ids.map((id) => album.memories.find((memory) => memory.id === id)?.title).filter((title): title is string => Boolean(title));
  const arc = [
    ['Opening', analysis.emotionalArc.openingState],
    ['Pressure', analysis.emotionalArc.pressure],
    ['Turning point', analysis.emotionalArc.turningPoint],
    ['Emerging payoff', analysis.emotionalArc.emergingPayoff],
  ] as const;

  return (
    <details className="group mx-auto mt-5 max-w-3xl text-center">
      <summary className="cursor-pointer list-none text-center text-xs text-[var(--haze-soft)]">
        <span className="group-open:hidden">Read the whole reading</span>
        <span className="hidden group-open:inline">Fold the reading away</span>
      </summary>
      <div className="mt-10 space-y-10 text-sm leading-6 text-[var(--haze-soft)]">
        <p className="mx-auto max-w-xl font-serif text-base italic leading-7 text-[var(--haze-accent)]">“{analysis.directorStatement}”</p>

        <div>
          <h3 className="eyebrow">Emotional arc</h3>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {arc.map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-[var(--haze-line)] bg-[var(--haze-card)] p-4">
                <dt className="text-[0.68rem] uppercase tracking-[0.1em] text-[var(--haze-soft)]">{label}</dt>
                <dd className="mt-1 text-[var(--haze-soft)]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div>
          <h3 className="eyebrow">Causal spine</h3>
          <ol className="mx-auto mt-3 max-w-xl list-inside list-decimal space-y-1">{analysis.causalSpine.map((step) => <li key={step}>{step}</li>)}</ol>
        </div>

        <div>
          <h3 className="eyebrow">Motifs</h3>
          <p className="haze-detail-line mx-auto mt-3 max-w-xl">{analysis.motifs.join(' · ')}</p>
        </div>

        {analysis.cinematicAnchors.length ? (
          <div>
            <h3 className="eyebrow">Cinematic anchors</h3>
            <ul className="mt-3 space-y-3">
              {analysis.cinematicAnchors.map((anchor) => (
                <li key={anchor.anchor}>
                  <p className="text-[var(--haze-ink)]">{anchor.anchor}</p>
                  <p className="text-xs text-[var(--haze-soft)]">{anchor.evidence}{titlesFor(anchor.memoryIds).length ? ` · ${titlesFor(anchor.memoryIds).join(' · ')}` : ''}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {analysis.narrativeGaps.length ? (
          <div>
            <h3 className="eyebrow">Narrative gaps</h3>
            <ul className="mt-3 space-y-3">
              {analysis.narrativeGaps.map((gap) => (
                <li key={gap.description}>
                  <p className="text-[var(--haze-ink)]">{gap.description}</p>
                  <p className="text-xs text-[var(--haze-soft)]">{gap.whyItMatters}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {analysis.characterThreads.length ? (
          <div>
            <h3 className="eyebrow">People</h3>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {analysis.characterThreads.map((thread) => (
                <li key={thread.name} className="rounded-2xl border border-[var(--haze-line)] bg-[var(--haze-card)] p-4">
                  <p className="font-serif text-base text-[var(--haze-ink)]">{thread.name}</p>
                  <p className="mt-1 text-[var(--haze-soft)]">{thread.dramaticRole}</p>
                  <p className="mt-1 text-xs text-[var(--haze-soft)]">{thread.evolution}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </details>
  );
}
