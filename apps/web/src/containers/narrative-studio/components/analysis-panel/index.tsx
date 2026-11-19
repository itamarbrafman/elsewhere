import { BookOpen } from 'lucide-react';
import { type MemoryAlbum, type NarrativeAnalysis } from '@elsewhere/contracts';

export function AnalysisPanel({ album, analysis }: { album: MemoryAlbum; analysis: NarrativeAnalysis }) {
  const stale = analysis.basedOnRevision !== album.revision;
  const titlesFor = (ids: string[]) =>
    ids.map((id) => album.memories.find((memory) => memory.id === id)?.title).filter((title): title is string => Boolean(title));
  const arc = [
    ['Opening', analysis.emotionalArc.openingState],
    ['Pressure', analysis.emotionalArc.pressure],
    ['Turning point', analysis.emotionalArc.turningPoint],
    ['Emerging payoff', analysis.emotionalArc.emergingPayoff],
  ] as const;

  return (
    <details className="group mt-8 rounded-[2rem] border border-white/9 bg-[#11151d]/80 p-6 md:p-8">
      <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-3">
        <span>
          <span className="eyebrow flex items-center gap-2"><BookOpen size={13} />Director’s reading</span>
          <span className="mt-3 block font-serif text-xl leading-8 text-white/85">{analysis.thesis}</span>
        </span>
        <span className="text-xs text-white/30">
          From timeline cut {analysis.basedOnRevision}
          {stale ? ' · the timeline has changed since' : ''} · <span className="group-open:hidden">Show</span><span className="hidden group-open:inline">Hide</span>
        </span>
      </summary>

      <div className="mt-7 space-y-8 border-t border-white/8 pt-7 text-sm leading-6 text-white/55">
        <p className="border-l border-amber-100/20 pl-4 font-serif italic text-amber-50/60">{analysis.directorStatement}</p>

        <div>
          <h3 className="eyebrow">Emotional arc</h3>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {arc.map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                <dt className="text-[0.68rem] uppercase tracking-[0.1em] text-white/30">{label}</dt>
                <dd className="mt-1 text-white/62">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div>
          <h3 className="eyebrow">Causal spine</h3>
          <ol className="mt-3 list-decimal space-y-1 pl-5">{analysis.causalSpine.map((step) => <li key={step}>{step}</li>)}</ol>
        </div>

        <div>
          <h3 className="eyebrow">Motifs</h3>
          <div className="mt-3 flex flex-wrap gap-2">{analysis.motifs.map((motif) => <span key={motif} className="rounded-full border border-white/8 bg-white/[0.03] px-3 py-1 text-xs text-white/45">{motif}</span>)}</div>
        </div>

        {analysis.cinematicAnchors.length ? (
          <div>
            <h3 className="eyebrow">Cinematic anchors</h3>
            <ul className="mt-3 space-y-3">
              {analysis.cinematicAnchors.map((anchor) => (
                <li key={anchor.anchor}>
                  <p className="text-white/72">{anchor.anchor}</p>
                  <p className="text-xs text-white/38">{anchor.evidence}{titlesFor(anchor.memoryIds).length ? ` · ${titlesFor(anchor.memoryIds).join(' · ')}` : ''}</p>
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
                  <p className="text-white/72">{gap.description}</p>
                  <p className="text-xs text-white/38">{gap.whyItMatters}</p>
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
                <li key={thread.name} className="rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                  <p className="font-serif text-base text-white/80">{thread.name}</p>
                  <p className="mt-1 text-white/55">{thread.dramaticRole}</p>
                  <p className="mt-1 text-xs text-white/38">{thread.evolution}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </details>
  );
}
