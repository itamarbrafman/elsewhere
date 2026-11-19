import { useState } from 'react';
import { ArrowLeft, Clapperboard, LoaderCircle, RefreshCw } from 'lucide-react';
import { type AlbumScreenplay, type MemoryAlbum, type ScreenplayLine } from '@elsewhere/contracts';

export function ScreenplayView({ album, stale, onGenerate, generating, onBack }: { album: MemoryAlbum; stale: boolean; onGenerate: () => void; generating: boolean; onBack: () => void }) {
  const cuts = album.screenplay ? [album.screenplay, ...album.previousScreenplays] : album.previousScreenplays;
  const [selectedCutId, setSelectedCutId] = useState(cuts[0]?.id ?? null);
  const screenplay = cuts.find((cut) => cut.id === selectedCutId) ?? cuts[0] ?? null;
  const viewingLatest = Boolean(screenplay && screenplay.id === album.screenplay?.id);
  const answeredNoteCount = album.directorNotes.filter((note) => note.status === 'answered' && note.response).length;
  return (
    <div className="p-4 md:p-8 xl:p-10">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4">
        <button onClick={onBack} className="studio-button"><ArrowLeft size={15} />Back to timeline</button>
        <button onClick={onGenerate} disabled={album.memories.length < 2 || generating} className="studio-button studio-button-gold">
          {generating ? <LoaderCircle size={15} className="animate-spin" /> : screenplay ? <RefreshCw size={15} /> : <Clapperboard size={15} />}
          {generating ? 'Building from timeline…' : screenplay ? 'Rebuild from timeline' : 'Generate screenplay'}
        </button>
      </div>

      <p className="mx-auto mt-5 max-w-4xl text-xs leading-5 text-white/32">
        Scene order comes from the timeline. {answeredNoteCount ? `${answeredNoteCount} director ${answeredNoteCount === 1 ? 'clarification is' : 'clarifications are'} available as supporting source material.` : 'You can optionally answer a director note before building to add supporting source detail.'}
      </p>

      {cuts.length > 1 ? (
        <label className="mx-auto mt-5 flex max-w-4xl flex-wrap items-center gap-3 text-xs text-white/45">
          <span className="uppercase tracking-[0.12em]">Screenplay cut</span>
          <select
            className="studio-input !w-auto !py-2 text-sm"
            value={screenplay?.id ?? ''}
            onChange={(event) => setSelectedCutId(event.target.value)}
          >
            {cuts.map((cut, index) => (
              <option key={cut.id} value={cut.id}>
                {index === 0 && album.screenplay ? 'Latest · ' : ''}Timeline cut {cut.albumRevision} · {new Date(cut.createdAt).toLocaleString()}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {viewingLatest && stale ? <div className="mx-auto mt-5 max-w-4xl rounded-2xl border border-amber-200/18 bg-amber-100/7 px-5 py-4 text-sm text-amber-50/72">The timeline or its source clarifications have changed since this screenplay was generated. Rebuild it to use the current cut.</div> : null}
      {screenplay && !viewingLatest ? <div className="mx-auto mt-5 max-w-4xl rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 text-sm text-white/60">You are reading an earlier cut, built from timeline cut {screenplay.albumRevision}. It is kept for comparison and is not changed by rebuilding.</div> : null}

      {screenplay ? (
        <article className="screenplay-paper mx-auto mt-7 max-w-4xl rounded-sm bg-[#f2eee4] px-6 py-10 text-[#191919] shadow-[0_35px_120px_rgba(0,0,0,.45)] md:px-16 md:py-16">
          <header className="border-b border-black/12 pb-10 text-center">
            <p className="text-xs uppercase tracking-[0.22em] text-black/45">Built from timeline cut {screenplay.albumRevision}</p>
            <h1 className="mt-8 font-mono text-2xl font-bold uppercase md:text-4xl">{screenplay.title}</h1>
            <p className="mt-3 font-mono text-sm uppercase">{screenplay.episodeTitle}</p>
            <p className="mx-auto mt-7 max-w-xl font-serif text-base italic leading-7 text-black/62">{screenplay.logline}</p>
            <dl className="mx-auto mt-8 max-w-xl space-y-4 text-left text-sm leading-6 text-black/60">
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-black/40">Series promise</dt>
                <dd className="mt-1">{screenplay.seriesPromise}</dd>
              </div>
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-black/40">Director intention</dt>
                <dd className="mt-1">{screenplay.directorIntent}</dd>
              </div>
            </dl>
          </header>
          <div className="space-y-16 pt-12">
            {screenplay.scenes.map((scene) => (
              <section key={scene.id}>
                <div className="mb-8 border-b border-black/10 pb-4">
                  <p className="font-mono text-sm font-bold">{scene.slugline}</p>
                  <p className="mt-2 font-serif text-lg">{scene.sequence}. {scene.title}</p>
                  <SceneNotes scene={scene} album={album} />
                </div>
                <div className="space-y-5 font-mono text-[0.82rem] leading-6 md:text-sm">{scene.lines.map((line, index) => <ScreenplayLineView key={`${scene.id}-${index}`} line={line} />)}</div>
              </section>
            ))}
          </div>
        </article>
      ) : (
        <div className="mx-auto mt-7 grid min-h-[420px] max-w-4xl place-items-center rounded-[2rem] border border-dashed border-white/12 bg-white/[0.02] p-8 text-center">
          <div><Clapperboard className="mx-auto text-amber-100/50" size={28} /><h2 className="mt-5 font-serif text-2xl">No screenplay yet</h2><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/40">Add at least two memories, put them in the right order, optionally answer a director note, then generate from the timeline.</p></div>
        </div>
      )}
    </div>
  );
}

function SceneNotes({ scene, album }: { scene: AlbumScreenplay['scenes'][number]; album: MemoryAlbum }) {
  const sourceTitles = scene.sourceMemoryIds
    .map((id) => album.memories.find((memory) => memory.id === id)?.title)
    .filter((title): title is string => Boolean(title));
  return (
    <details className="group mt-4 rounded-md border border-black/10 bg-black/[0.03] px-4 py-3 font-sans text-sm leading-6 text-black/65">
      <summary className="cursor-pointer list-none text-xs uppercase tracking-[0.14em] text-black/45">
        <span className="group-open:hidden">Show scene notes</span><span className="hidden group-open:inline">Hide scene notes</span>
      </summary>
      <dl className="mt-3 space-y-3">
        <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-black/40">Emotional turn</dt><dd>{scene.emotionalTurn}</dd></div>
        <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-black/40">Visual motif</dt><dd>{scene.visualMotif}</dd></div>
        {sourceTitles.length ? <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-black/40">Built from</dt><dd>{sourceTitles.join(' · ')}</dd></div> : null}
        {scene.groundedDetails.length ? (
          <div>
            <dt className="text-[0.65rem] uppercase tracking-[0.14em] text-black/40">Grounded in</dt>
            <dd><ul className="mt-1 list-disc space-y-1 pl-5">{scene.groundedDetails.map((detail) => <li key={detail}>{detail}</li>)}</ul></dd>
          </div>
        ) : null}
        <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-black/40">Illustration brief</dt><dd className="italic">{scene.illustrationPrompt}</dd></div>
      </dl>
    </details>
  );
}

function ScreenplayLineView({ line }: { line: ScreenplayLine }) {
  if (line.type === 'action') return <p>{line.text}</p>;
  if (line.type === 'transition') return <p className="text-right font-bold uppercase">{line.text}</p>;
  return <div className="mx-auto max-w-md pl-10 pr-4"><p className="ml-16 uppercase">{line.character}</p>{line.parenthetical ? <p className="ml-12">({line.parenthetical})</p> : null}<p>{line.text}</p></div>;
}
