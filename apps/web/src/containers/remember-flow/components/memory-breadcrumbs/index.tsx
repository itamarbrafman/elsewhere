import type { AlbumMemory, MemoryAlbum } from '@elsewhere/contracts';
import { Breadcrumbs, type Crumb } from '@/components/common/breadcrumbs';
import { navigate, type MemoryStage } from '@/hooks/use-app-route';

const STAGE_LABELS: Record<MemoryStage, string> = { questions: 'Remembering session', notebook: 'Notebook', story: 'Story' };

export function MemoryBreadcrumbs({ album, memory, stage }: { album: MemoryAlbum; memory: AlbumMemory; stage: MemoryStage }) {
  const crumbs: Crumb[] = [
    { label: album.title, onSelect: () => navigate({ kind: 'studio', albumId: album.id, view: 'timeline' }) },
    { label: memory.title, onSelect: () => navigate({ kind: 'studio', albumId: album.id, view: 'timeline', memoryId: memory.id }) },
    ...(stage === 'story' ? [{ label: STAGE_LABELS.notebook, onSelect: () => navigate({ kind: 'memory', albumId: album.id, memoryId: memory.id, stage: 'notebook' }) }] : []),
    { label: STAGE_LABELS[stage] },
  ];
  return <Breadcrumbs crumbs={crumbs} />;
}
