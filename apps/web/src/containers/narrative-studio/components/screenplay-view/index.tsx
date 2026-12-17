import { useState } from 'react';
import { Clapperboard, LoaderCircle, RefreshCw } from 'lucide-react';
import { Breadcrumbs } from '@/components/common/breadcrumbs';
import { type AlbumScreenplay, type LineProvenance, type MemoryAlbum, type ScreenplayLine } from '@elsewhere/contracts';
import { MicButton } from '../studio-ui';

export type LineReview = { action: 'keep' } | { action: 'rewrite' | 'correct'; text: string };

/** Certainty is shown as clarity, as in the notebook: remembered lines are crisp, imagined ones faint and italic. */
const PROVENANCE: Record<LineProvenance, { label: string; clarity: string }> = {
  remembered: { label: 'Remembered', clarity: 'sp-remembered' },
  corrected: { label: 'Corrected by you', clarity: 'sp-remembered' },
  imagined: { label: 'Imagined', clarity: 'sp-imagined' },
  kept: { label: 'Imagined · kept', clarity: 'sp-kept' },
  rewritten: { label: 'Your words', clarity: 'sp-yours' },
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
    <div className="haze-in px-5 pb-24 pt-8">
      <Breadcrumbs crumbs={[{ label: album.title, onSelect: onBack }, { label: 'Screenplay' }]} />
      <div className="mx-auto mt-8 flex max-w-4xl flex-wrap items-center justify-center gap-4">
        <button onClick={onGenerate} disabled={album.memories.length < 2 || generating} className="studio-button studio-button-gold">
          {generating ? <LoaderCircle size={15} className="animate-spin" /> : screenplay ? <RefreshCw size={15} /> : <Clapperboard size={15} />}
          {generating ? 'Writing the screenplay…' : screenplay ? 'Write it again' : 'Write the screenplay'}
        </button>
      </div>

      <p className="mx-auto mt-6 max-w-4xl text-center text-sm leading-6 text-[var(--haze-soft)]">
        Scenes follow your timeline and are told from each memory&rsquo;s notebook.{answeredNoteCount ? ` ${answeredNoteCount} ${answeredNoteCount === 1 ? 'answer' : 'answers'} to the director add detail.` : ''}
      </p>

      {cuts.length > 1 ? (
        <label className="mx-auto mt-5 flex max-w-4xl flex-wrap items-center justify-center gap-3 text-xs text-[var(--haze-soft)]">
          <span className="uppercase tracking-[0.12em]">Screenplay cut</span>
          <select
            className="studio-input text-sm"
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

      {viewingLatest && stale ? <p className="mx-auto mt-5 max-w-4xl text-center font-serif text-sm italic text-[var(--haze-accent)]">Your memories have changed since this was written. Write it again to include them.</p> : null}
      {screenplay && !viewingLatest ? <p className="mx-auto mt-5 max-w-4xl text-center font-serif text-sm italic text-[var(--haze-soft)]">You are reading an earlier telling. It stays as it was.</p> : null}

      {screenplay ? (
        <div className="mx-auto mt-5 flex max-w-4xl flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[var(--haze-soft)]">
          <p>
            <span className="text-[var(--haze-ink)]">{counts.remembered} remembered</span> ·{' '}
            <span className="italic">{counts.imagined} imagined</span>
            {counts.yours ? <> · <span className="text-[var(--haze-accent)]">{counts.yours} in your words</span></> : null}
            {viewingLatest && counts.toReview ? <> · tap any line to change it</> : null}
          </p>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-[var(--haze-accent)]" checked={showSources} onChange={(event) => setShowSources(event.target.checked)} />
            Show certainty
          </label>
        </div>
      ) : null}

      {screenplay ? (
        <article className="haze-in mx-auto mt-8 max-w-4xl rounded-[2rem] border border-[var(--haze-line)] bg-[var(--haze-paper)] px-6 py-12 text-[var(--haze-ink)] md:px-16 md:py-16">
          <header className="border-b border-[var(--haze-line)] pb-10 text-center">
            <p className="text-xs uppercase tracking-[0.22em] text-[var(--haze-soft)]">Built from timeline cut {screenplay.albumRevision}</p>
            <h1 className="mt-8 font-mono text-2xl font-bold uppercase md:text-4xl">{screenplay.title}</h1>
            <p className="mt-3 font-mono text-sm uppercase">{screenplay.episodeTitle}</p>
            <p className="mx-auto mt-7 max-w-xl font-serif text-base italic leading-7 text-[var(--haze-soft)]">{screenplay.logline}</p>
            <dl className="mx-auto mt-8 max-w-xl space-y-4 text-left text-sm leading-6 text-[var(--haze-soft)]">
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-[var(--haze-soft)]">Series promise</dt>
                <dd className="mt-1">{screenplay.seriesPromise}</dd>
              </div>
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-[var(--haze-soft)]">Director intention</dt>
                <dd className="mt-1">{screenplay.directorIntent}</dd>
              </div>
            </dl>
          </header>
          <div className="space-y-16 pt-12">
            {screenplay.scenes.map((scene) => (
              <section key={scene.id}>
                <div className="mb-8 border-b border-[var(--haze-line)] pb-4">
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
        <div className="mx-auto mt-7 grid min-h-[420px] max-w-4xl place-items-center rounded-[2rem] border border-dashed border-[var(--haze-line)] bg-[var(--haze-card)] p-8 text-center">
          <div><Clapperboard className="mx-auto text-[var(--haze-accent)]" size={28} /><h2 className="mt-5 font-serif text-2xl">No screenplay yet</h2><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[var(--haze-soft)]">Once an album holds two memories, the screenplay can be told from them, in the order of your timeline.</p></div>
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
    <details className="group mt-4 rounded-md border border-[var(--haze-line)] bg-[var(--haze-card)] px-4 py-3 font-sans text-sm leading-6 text-[var(--haze-soft)]">
      <summary className="cursor-pointer list-none text-xs uppercase tracking-[0.14em] text-[var(--haze-soft)]">
        <span className="group-open:hidden">Show scene notes</span><span className="hidden group-open:inline">Hide scene notes</span>
      </summary>
      <dl className="mt-3 space-y-3">
        <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-[var(--haze-soft)]">Emotional turn</dt><dd>{scene.emotionalTurn}</dd></div>
        <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-[var(--haze-soft)]">Visual motif</dt><dd>{scene.visualMotif}</dd></div>
        {sourceTitles.length ? <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-[var(--haze-soft)]">Built from</dt><dd>{sourceTitles.join(' · ')}</dd></div> : null}
        {scene.groundedDetails.length ? (
          <div>
            <dt className="text-[0.65rem] uppercase tracking-[0.14em] text-[var(--haze-soft)]">Grounded in</dt>
            <dd><ul className="mt-1 list-disc space-y-1 pl-5">{scene.groundedDetails.map((detail) => <li key={detail}>{detail}</li>)}</ul></dd>
          </div>
        ) : null}
        <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-[var(--haze-soft)]">Illustration brief</dt><dd className="italic">{scene.illustrationPrompt}</dd></div>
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
    try {
      await onReview(review);
    } catch {
      // The error shows in the page banner; the editor stays open so the words are not lost.
      return;
    }
    setOpen(false);
    setEditing(null);
  }

  return (
    <div className={`relative rounded-md px-2 py-1 transition ${open ? 'bg-[var(--haze-card)]' : ''}`}>
      <button
        type="button"
        disabled={!canReview}
        onClick={() => {
          setOpen(!open);
          setEditing(null);
        }}
        aria-expanded={open}
        className={`sp-line block w-full text-left disabled:cursor-default ${showSources ? provenance.clarity : ''}`}
        aria-label={`${provenance.label} line. ${canReview ? 'Change it.' : ''}`}
      >
        {content}
      </button>

      {open && canReview ? (
        <div className="haze-in mt-2 font-sans">
          {editing ? (
            <form
              className="border-l border-[var(--haze-accent)]/40 pl-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (draft.trim()) void submit({ action: editing, text: draft.trim() });
              }}
            >
              <label className="block font-serif text-lg italic text-[var(--haze-soft)]" htmlFor={`line-${line.text.length}-${editing}`}>
                {editing === 'correct' ? 'What really happened?' : 'How would you put it?'}
              </label>
              <textarea
                id={`line-${line.text.length}-${editing}`}
                autoFocus
                className="haze-input mt-2"
                rows={2}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <p className="mt-1 text-xs text-[var(--haze-soft)]">
                {editing === 'correct' ? 'It becomes part of your memory and every later telling.' : 'It stays imagined, in your words.'}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {editing === 'correct' ? <MicButton value={draft} onChange={setDraft} /> : null}
                <button type="button" className="haze-link ml-auto text-xs" onClick={() => setEditing(null)}>Cancel</button>
                <button disabled={busy || !draft.trim()} className="haze-chip">{busy ? 'Keeping it…' : 'Save'}</button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Change this line">
              <span className="mr-1 text-xs text-[var(--haze-soft)]">{provenance.label}</span>
              <button type="button" disabled={busy} className="haze-chip" onClick={() => { setDraft(''); setEditing('correct'); }}>Not quite</button>
              <button type="button" disabled={busy} className="haze-chip" onClick={() => { setDraft(line.text); setEditing('rewrite'); }}>Rewrite</button>
              {line.provenance === 'imagined' ? (
                <button type="button" disabled={busy} className="haze-chip haze-chip-quiet" onClick={() => void submit({ action: 'keep' })}>Keep it</button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
