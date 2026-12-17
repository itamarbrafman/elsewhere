import { Trash2 } from 'lucide-react';
import type { AlbumSummary } from '@elsewhere/contracts';
import { StudioModal } from '../studio-ui';

export function DeleteAlbumDialog({ album, pending, error, onClose, onConfirm }: { album: AlbumSummary; pending: boolean; error: string | null; onClose: () => void; onConfirm: () => void }) {
  return (
    <StudioModal title={`Delete “${album.title}”?`} eyebrow="Delete album">
      <p className="text-center text-sm leading-6 text-[var(--haze-soft)]">
        This removes the album with its {album.memoryCount} {album.memoryCount === 1 ? 'memory' : 'memories'}, director questions and every screenplay cut. It cannot be undone.
      </p>
      {error ? <p role="alert" className="haze-alert mt-5">{error}</p> : null}
      <div className="mt-8 flex justify-center gap-3">
        <button type="button" onClick={onClose} className="studio-button">Cancel</button>
        <button type="button" disabled={pending} onClick={onConfirm} className="studio-button studio-button-danger"><Trash2 size={15} />{pending ? 'Deleting…' : 'Delete album'}</button>
      </div>
    </StudioModal>
  );
}
