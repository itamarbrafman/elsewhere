import { Trash2 } from 'lucide-react';
import type { AlbumSummary } from '@elsewhere/contracts';
import { StudioModal } from '../studio-ui';

export function DeleteAlbumDialog({ album, pending, error, onClose, onConfirm }: { album: AlbumSummary; pending: boolean; error: string | null; onClose: () => void; onConfirm: () => void }) {
  return (
    <StudioModal title={`Delete “${album.title}”?`} eyebrow="Delete album">
      <p className="text-sm leading-6 text-white/60">
        This removes the album with its {album.memoryCount} {album.memoryCount === 1 ? 'memory' : 'memories'}, director questions and every screenplay cut. It cannot be undone.
      </p>
      {error ? <p role="alert" className="mt-5 rounded-xl border border-rose-300/20 bg-rose-300/8 px-4 py-3 text-sm text-rose-100">{error}</p> : null}
      <div className="mt-8 flex justify-end gap-3">
        <button type="button" onClick={onClose} className="studio-button">Cancel</button>
        <button type="button" disabled={pending} onClick={onConfirm} className="studio-button studio-button-danger"><Trash2 size={15} />{pending ? 'Deleting…' : 'Delete album'}</button>
      </div>
    </StudioModal>
  );
}
