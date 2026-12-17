import { Trash2 } from 'lucide-react';
import type { AlbumMemory, MemoryAlbum } from '@elsewhere/contracts';
import { StudioModal } from '../studio-ui';

export function DeleteMemoryDialog({
  album,
  memory,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  album: MemoryAlbum;
  memory: AlbumMemory;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const notebook = album.notebooks.find((item) => item.memoryId === memory.id);
  return (
    <StudioModal title={`Delete “${memory.title}”?`} eyebrow="Delete memory">
      <p className="text-center text-sm leading-6 text-[var(--haze-soft)]">
        This removes the memory from {album.title}
        {notebook ? (notebook.story ? ', with its notebook and story,' : ', with its notebook,') : ''} and the director’s questions that were only about it. Earlier screenplay cuts keep their scenes; the
        next one will be written without it. It cannot be undone.
      </p>
      {error ? <p role="alert" className="haze-alert mt-5">{error}</p> : null}
      <div className="mt-8 flex justify-center gap-3">
        <button type="button" onClick={onClose} className="studio-button">Cancel</button>
        <button type="button" disabled={pending} onClick={onConfirm} className="studio-button studio-button-danger"><Trash2 size={15} />{pending ? 'Deleting…' : 'Delete memory'}</button>
      </div>
    </StudioModal>
  );
}
