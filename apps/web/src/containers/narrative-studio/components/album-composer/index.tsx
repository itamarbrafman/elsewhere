import { useState, type FormEvent } from 'react';
import { BookOpen } from 'lucide-react';
import { StudioModal, Field } from '../studio-ui';

export function AlbumComposer({ pending, onClose, onSave }: { pending: boolean; onClose: () => void; onSave: (input: { title: string; theme: string; logline: string }) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [theme, setTheme] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    await onSave({ title, theme, logline: 'A screenplay built from an ordered timeline of memories.' });
  }
  return (
    <StudioModal title="Create an album" eyebrow="New album">
      <form onSubmit={(event) => void submit(event)} className="space-y-5">
        <Field label="Album name"><input className="studio-input" value={title} onChange={(event) => setTitle(event.target.value)} required minLength={2} placeholder="Australia 2025" /></Field>
        <Field label="What connects these memories?"><input className="studio-input" value={theme} onChange={(event) => setTheme(event.target.value)} required minLength={2} placeholder="A few words are enough" /></Field>
        <div className="flex justify-center gap-3"><button type="button" onClick={onClose} className="studio-button">Cancel</button><button disabled={pending} className="studio-button studio-button-gold"><BookOpen size={15} />{pending ? 'Creating…' : 'Create album'}</button></div>
      </form>
    </StudioModal>
  );
}
