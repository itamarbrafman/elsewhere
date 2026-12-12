import { useState } from 'react';
import { ArrowLeft, Check, Clapperboard, LoaderCircle, PenLine, RefreshCw, Undo2 } from 'lucide-react';
import { type AlbumScreenplay, type LineProvenance, type MemoryAlbum, type ScreenplayLine } from '@elsewhere/contracts';
import { MicButton } from '../studio-ui';

export type LineReview = { action: 'keep' } | { action: 'rewrite' | 'correct'; text: string };

const PROVENANCE: Record<LineProvenance, { label: string; mark: string }> = {
  remembered: { label: 'Remembered', mark: 'border-l-2 border-[#3f6b4f]' },
  corrected: { label: 'Corrected by you', mark: 'border-l-2 border-[#3f6b4f]' },
  imagined: { label: 'Imagined', mark: 'border-l-2 border-dashed border-[#b7791f] bg-[#b7791f]/[0.06]' },
  kept: { label: 'Imagined · kept', mark: 'border-l-2 border-dashed border-[#b7791f]/50' },
  rewritten: { label: 'Your words', mark: 'border-l-2 border-[#6b4fa0]' },
};

export function ScreenplayView({
  album,
  stale,
  onGenerate,
  generating,
  onBack,
  onReviewLine,
  reviewing,
}: {
  album: MemoryAlbum;
  stale: boolean;
  onGenerate: () => void;
  generating: boolean;
  onBack: () => void;
  onReviewLine: (sceneId: string, lineIndex: number, review: LineReview) => Promise<void>;
  reviewing: boolean;
}) {
  const [showSources, setShowSources] = useState(true);
  const cuts = album.screenplay ? [album.screenplay, ...album.previousScreenplays] : album.previousScreenplays;
  const [selectedCutId, setSelectedCutId] = useState(cuts[0]?.id ?? null);
  const screenplay = cuts.find((cut) => cut.id === selectedCutId) ?? cuts[0] ?? null;
  const viewingLatest = Boolean(screenplay && screenplay.id === album.screenplay?.id);
  const answeredNoteCount = album.directorNotes.filter((note) => note.status === 'answered' && note.response).length;
  const counts = countProvenance(screenplay);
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
        <div className="mx-auto mt-5 flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.025] px-5 py-3 text-xs text-white/50">
          <p>
            <span className="text-emerald-200/80">{counts.remembered} remembered</span> ·{' '}
            <span className="text-amber-200/80">{counts.imagined} imagined</span>
            {counts.yours ? <> · <span className="text-violet-200/80">{counts.yours} in your words</span></> : null}
            {viewingLatest && counts.toReview ? <> · {counts.toReview} imagined {counts.toReview === 1 ? 'line' : 'lines'} to review. Click a line to keep, rewrite, or correct it.</> : null}
          </p>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-amber-200" checked={showSources} onChange={(event) => setShowSources(event.target.checked)} />
            Show where lines come from
          </label>
        </div>
      ) : null}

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
                <div className="space-y-3 font-mono text-[0.82rem] leading-6 md:text-sm">
                  {scene.lines.map((line, index) => (
                    <ReviewableLine
                      key={`${scene.id}-${index}-${line.text}`}
                      line={line}
                      showSources={showSources}
                      canReview={viewingLatest}
                      busy={reviewing}
                      onReview={(review) => onReviewLine(scene.id, index, review)}
                    />
                  ))}
                </div>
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

function countProvenance(screenplay: AlbumScreenplay | null) {
  const lines = screenplay?.scenes.flatMap((scene) => scene.lines).filter((line) => line.type !== 'transition') ?? [];
  const provenance = lines.map((line) => ('provenance' in line ? line.provenance : 'imagined'));
  return {
    remembered: provenance.filter((value) => value === 'remembered' || value === 'corrected').length,
    imagined: provenance.filter((value) => value === 'imagined' || value === 'kept').length,
    yours: provenance.filter((value) => value === 'rewritten').length,
    toReview: provenance.filter((value) => value === 'imagined').length,
  };
}

function ReviewableLine({
  line,
  showSources,
  canReview,
  busy,
  onReview,
}: {
  line: ScreenplayLine;
  showSources: boolean;
  canReview: boolean;
  busy: boolean;
  onReview: (review: LineReview) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<'rewrite' | 'correct' | null>(null);
  const [draft, setDraft] = useState('');

  if (line.type === 'transition') return <p className="pt-2 text-right font-bold uppercase">{line.text}</p>;

  const provenance = PROVENANCE[line.provenance];
  const content =
    line.type === 'action' ? (
      <p>{line.text}</p>
    ) : (
      <div className="mx-auto max-w-md pl-10 pr-4"><p className="ml-16 uppercase">{line.character}</p>{line.parenthetical ? <p className="ml-12">({line.parenthetical})</p> : null}<p>{line.text}</p></div>
    );

  async function submit(review: LineReview) {
    await onReview(review).catch(() => undefined);
    setOpen(false);
    setEditing(null);
  }

  return (
    <div className={`group relative rounded-sm py-1 pl-3 pr-2 ${showSources ? provenance.mark : 'border-l-2 border-transparent'}`}>
      <button
        type="button"
        disabled={!canReview}
        onClick={() => setOpen(!open)}
        className="block w-full text-left disabled:cursor-default"
        aria-label={`${provenance.label} line. ${canReview ? 'Review it.' : ''}`}
      >
        {content}
        {showSources ? (
          <span className="absolute right-1 top-1 hidden font-sans text-[0.58rem] uppercase tracking-[0.14em] text-black/40 group-hover:inline">{provenance.label}</span>
        ) : null}
      </button>

      {open && canReview ? (
        <div className="mt-3 rounded-md border border-black/10 bg-white/60 p-3 font-sans text-sm text-black/70">
          {editing ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (draft.trim()) void submit({ action: editing, text: draft.trim() });
              }}
            >
              <p className="text-xs text-black/50">
                {editing === 'correct'
                  ? 'What really happened, or what was actually said? This is saved as part of your memory and used in every later cut.'
                  : 'Reword this line. It stays imagined; it does not change your memories.'}
              </p>
              <textarea
                autoFocus
                className="mt-2 w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm text-black/80 outline-none focus:border-black/35"
                rows={2}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              {editing === 'correct' ? <div className="mt-2 [&_.studio-button]:border-black/15 [&_.studio-button]:text-black/60"><MicButton value={draft} onChange={setDraft} /></div> : null}
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" className="rounded-full px-3 py-1.5 text-xs text-black/50 hover:text-black" onClick={() => setEditing(null)}>Cancel</button>
                <button disabled={busy || !draft.trim()} className="rounded-full bg-black/80 px-3 py-1.5 text-xs text-white disabled:opacity-40">Save</button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto text-xs text-black/50">{provenance.label}</span>
              {line.provenance === 'imagined' ? (
                <button type="button" disabled={busy} className="flex items-center gap-1 rounded-full border border-black/15 px-3 py-1.5 text-xs hover:bg-black/5" onClick={() => void submit({ action: 'keep' })}><Check size={12} />Keep it</button>
              ) : null}
              <button type="button" disabled={busy} className="flex items-center gap-1 rounded-full border border-black/15 px-3 py-1.5 text-xs hover:bg-black/5" onClick={() => { setDraft(line.text); setEditing('rewrite'); }}><PenLine size={12} />Rewrite</button>
              <button type="button" disabled={busy} className="flex items-center gap-1 rounded-full border border-black/15 px-3 py-1.5 text-xs hover:bg-black/5" onClick={() => { setDraft(''); setEditing('correct'); }}><Undo2 size={12} />That’s not what happened</button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
