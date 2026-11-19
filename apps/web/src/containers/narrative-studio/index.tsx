'use client';

import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Clapperboard,
  Layers3,
  LoaderCircle,
  Menu,
  Plus,
  X,
} from 'lucide-react';
import {
  demoAlbum,
  type AddMemoryInput,
  type AlbumMemory,
} from '@elsewhere/contracts';
import { BrandMark } from '@/components/common/brand-mark';
import { TimelineView } from './components/timeline-view';
import { ScreenplayView } from './components/screenplay-view';
import { MemoryComposer } from './components/memory-composer';
import { AlbumComposer } from './components/album-composer';
import { ModeButton } from './components/studio-ui';
import {
  useAddMemory,
  useAlbum,
  useAlbums,
  useAnswerDirectorNote,
  useCreateAlbum,
  useDirectAlbum,
  useDismissDirectorNote,
  useGenerateScreenplay,
  useReorderMemories,
  useUpdateMemory,
} from '@/hooks/use-narrative-studio';

type StudioMode = 'timeline' | 'screenplay';

const DEFAULT_DIRECTOR_INTENT = 'Build the screenplay directly from this ordered memory timeline.';

export function NarrativeStudio() {
  const [albumId, setAlbumId] = useState(demoAlbum.id);
  const [mode, setMode] = useState<StudioMode>('timeline');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [albumComposerOpen, setAlbumComposerOpen] = useState(false);
  const [memoryComposer, setMemoryComposer] = useState<AlbumMemory | 'new' | null>(null);
  const [draggedMemoryId, setDraggedMemoryId] = useState<string | null>(null);
  const [directorIntent, setDirectorIntent] = useState('');

  const albumQuery = useAlbum(albumId);
  const albumsQuery = useAlbums();
  const createAlbum = useCreateAlbum();
  const addMemory = useAddMemory();
  const updateMemory = useUpdateMemory();
  const reorder = useReorderMemories();
  const directAlbum = useDirectAlbum();
  const answerDirectorNote = useAnswerDirectorNote();
  const dismissDirectorNote = useDismissDirectorNote();
  const generateScreenplay = useGenerateScreenplay();
  const album = albumQuery.data ?? (albumId === demoAlbum.id ? demoAlbum : null);
  const orderedMemories = useMemo(
    () => [...(album?.memories ?? [])].sort((left, right) => left.position - right.position),
    [album?.memories],
  );
  const screenplayStale = Boolean(album?.screenplay && album.screenplay.albumRevision !== album.revision);
  const activeError =
    albumQuery.error ??
    createAlbum.error ??
    addMemory.error ??
    updateMemory.error ??
    reorder.error ??
    directAlbum.error ??
    answerDirectorNote.error ??
    dismissDirectorNote.error ??
    generateScreenplay.error;

  function clearErrors() {
    for (const mutation of [createAlbum, addMemory, updateMemory, reorder, directAlbum, answerDirectorNote, dismissDirectorNote, generateScreenplay]) {
      mutation.reset();
    }
  }

  function selectAlbum(id: string) {
    clearErrors();
    setAlbumId(id);
    setDirectorIntent('');
    setMode('timeline');
  }

  async function handleCreateAlbum(input: { title: string; theme: string; logline: string }) {
    clearErrors();
    const created = await createAlbum.mutateAsync(input);
    selectAlbum(created.id);
    setAlbumComposerOpen(false);
  }

  async function handleMemorySave(input: AddMemoryInput) {
    if (!album) return;
    clearErrors();
    if (memoryComposer === 'new') await addMemory.mutateAsync({ albumId: album.id, expectedRevision: album.revision, input });
    else if (memoryComposer) await updateMemory.mutateAsync({ albumId: album.id, expectedRevision: album.revision, memoryId: memoryComposer.id, input });
    setMemoryComposer(null);
  }

  async function moveMemory(memoryId: string, direction: -1 | 1) {
    if (!album) return;
    const index = orderedMemories.findIndex((memory) => memory.id === memoryId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= orderedMemories.length) return;
    const next = orderedMemories.map((memory) => memory.id);
    [next[index], next[target]] = [next[target]!, next[index]!];
    clearErrors();
    await reorder.mutateAsync({ albumId: album.id, expectedRevision: album.revision, memoryIds: next });
  }

  async function dropMemory(targetId: string) {
    if (!album || !draggedMemoryId || draggedMemoryId === targetId) return;
    const next = orderedMemories.map((memory) => memory.id).filter((id) => id !== draggedMemoryId);
    next.splice(next.indexOf(targetId), 0, draggedMemoryId);
    setDraggedMemoryId(null);
    clearErrors();
    await reorder.mutateAsync({ albumId: album.id, expectedRevision: album.revision, memoryIds: next });
  }

  async function handleGenerateScreenplay() {
    if (!album) return;
    clearErrors();
    await generateScreenplay.mutateAsync({
      albumId: album.id,
      expectedRevision: album.revision,
      input: { directorIntent: directorIntent.trim().length >= 2 ? directorIntent.trim() : DEFAULT_DIRECTOR_INTENT },
    });
    setMode('screenplay');
  }

  async function handleDirectAlbum() {
    if (!album) return;
    clearErrors();
    await directAlbum.mutateAsync({ albumId: album.id, expectedRevision: album.revision });
  }

  async function handleAnswerDirectorNote(noteId: string, response: string) {
    if (!album) return;
    clearErrors();
    await answerDirectorNote.mutateAsync({ albumId: album.id, expectedRevision: album.revision, noteId, input: { response } });
  }

  async function handleDismissDirectorNote(noteId: string) {
    if (!album) return;
    clearErrors();
    await dismissDirectorNote.mutateAsync({ albumId: album.id, expectedRevision: album.revision, noteId });
  }

  return (
    <main className="min-h-screen bg-[#0b0d12] text-[#f5f1e8]">
      <div className="studio-shell mx-auto min-h-screen max-w-[1800px] lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className={`fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r border-white/8 bg-[#0d1017]/98 px-5 py-6 backdrop-blur-xl transition-transform lg:static lg:w-auto lg:translate-x-0 ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="flex items-center justify-between px-1">
            <BrandMark />
            <button className="icon-button lg:hidden" onClick={() => setMobileNavOpen(false)} aria-label="Close albums"><X size={17} /></button>
          </div>

          <div className="mt-10 flex items-center justify-between px-2">
            <p className="eyebrow">Albums</p>
            <button className="icon-button !size-8" onClick={() => setAlbumComposerOpen(true)} aria-label="Create album"><Plus size={15} /></button>
          </div>
          <div className="mt-4 space-y-2">
            {(albumsQuery.data ?? [{ ...demoAlbum, memoryCount: demoAlbum.memories.length }]).map((summary) => (
              <button
                key={summary.id}
                onClick={() => {
                  selectAlbum(summary.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full rounded-2xl border p-4 text-left transition ${summary.id === albumId ? 'border-amber-100/15 bg-white/[0.055]' : 'border-transparent hover:bg-white/[0.035]'}`}
              >
                <span className="block font-serif text-[0.98rem] leading-5 text-white/90">{summary.title}</span>
                <span className="mt-2 flex items-center gap-2 text-[0.67rem] uppercase tracking-[0.11em] text-white/30"><Layers3 size={12} />{summary.memoryCount} memories</span>
              </button>
            ))}
          </div>

          <button onClick={() => setAlbumComposerOpen(true)} className="mt-5 flex items-center justify-center gap-2 rounded-2xl border border-dashed border-white/12 px-4 py-3 text-xs text-white/45 transition hover:border-amber-100/25 hover:text-amber-50"><Plus size={14} />New album</button>

          <p className="mt-auto px-2 text-xs leading-5 text-white/28">Albums hold memories. The timeline order is the source of truth for every screenplay.</p>
        </aside>

        <section className="min-w-0">
          <header className="sticky top-0 z-30 flex min-h-20 items-center justify-between gap-4 border-b border-white/7 bg-[#0b0d12]/88 px-4 py-3 backdrop-blur-xl md:px-8 xl:px-10">
            <div className="flex min-w-0 items-center gap-4">
              <button className="icon-button shrink-0 lg:hidden" onClick={() => setMobileNavOpen(true)} aria-label="Open albums"><Menu size={17} /></button>
              <div className="min-w-0">
                <p className="eyebrow">{mode === 'timeline' ? 'Memory timeline' : 'Screenplay'}</p>
                <p className="mt-1 truncate font-serif text-base text-white/85">{album?.title ?? 'Loading album…'}</p>
              </div>
            </div>

            <div className="rounded-full border border-white/10 bg-black/20 p-1 sm:flex" role="tablist" aria-label="Album view">
              <ModeButton active={mode === 'timeline'} onClick={() => setMode('timeline')} icon={<CalendarDays size={14} />} label="Timeline" />
              <ModeButton active={mode === 'screenplay'} onClick={() => setMode('screenplay')} icon={<Clapperboard size={14} />} label="Screenplay" />
            </div>

            <button onClick={() => setMemoryComposer('new')} disabled={!album} className="studio-button studio-button-light"><Plus size={15} /><span className="hidden sm:inline">Add memory</span></button>
          </header>

          {activeError ? (
            <div role="alert" className="mx-4 mt-4 flex items-start justify-between gap-4 rounded-xl border border-rose-300/20 bg-rose-300/8 px-4 py-3 text-sm text-rose-100 md:mx-8 xl:mx-10">
              <span>{activeError.message}</span>
              <button className="shrink-0 text-rose-100/60 transition hover:text-rose-100" onClick={clearErrors} aria-label="Dismiss error"><X size={15} /></button>
            </div>
          ) : null}

          {album ? mode === 'timeline' ? (
            <TimelineView
              album={album}
              memories={orderedMemories}
              draggedMemoryId={draggedMemoryId}
              setDraggedMemoryId={setDraggedMemoryId}
              onDrop={(id) => void dropMemory(id).catch(() => undefined)}
              onMove={(id, direction) => void moveMemory(id, direction).catch(() => undefined)}
              onEdit={setMemoryComposer}
              onAdd={() => setMemoryComposer('new')}
              onGenerate={() => void handleGenerateScreenplay().catch(() => undefined)}
              directorIntent={directorIntent}
              onDirectorIntentChange={setDirectorIntent}
              onDirect={() => void handleDirectAlbum().catch(() => undefined)}
              onAnswerDirectorNote={(noteId, response) => void handleAnswerDirectorNote(noteId, response).catch(() => undefined)}
              onDismissDirectorNote={(noteId) => void handleDismissDirectorNote(noteId).catch(() => undefined)}
              generating={generateScreenplay.isPending}
              directing={directAlbum.isPending}
              answeringDirectorNote={answerDirectorNote.isPending}
              dismissingDirectorNote={dismissDirectorNote.isPending}
            />
          ) : (
            <ScreenplayView
              key={`${album.id}-${album.screenplay?.id ?? 'none'}`}
              album={album}
              stale={screenplayStale}
              onGenerate={() => void handleGenerateScreenplay().catch(() => undefined)}
              generating={generateScreenplay.isPending}
              onBack={() => setMode('timeline')}
            />
          ) : <div className="grid min-h-[70vh] place-items-center text-white/40"><LoaderCircle className="animate-spin" /></div>}
        </section>
      </div>

      {albumComposerOpen ? <AlbumComposer pending={createAlbum.isPending} onClose={() => setAlbumComposerOpen(false)} onSave={(input) => handleCreateAlbum(input).catch(() => undefined)} /> : null}
      {memoryComposer && album ? <MemoryComposer memory={memoryComposer === 'new' ? null : memoryComposer} pending={addMemory.isPending || updateMemory.isPending} onClose={() => setMemoryComposer(null)} onSave={(input) => handleMemorySave(input).catch(() => undefined)} /> : null}
    </main>
  );
}
