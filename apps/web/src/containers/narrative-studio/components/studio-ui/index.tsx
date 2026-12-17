import { useEffect, useRef, type ReactNode } from 'react';
import { Camera, Image as ImageIcon, LoaderCircle, Mic, Square } from 'lucide-react';
import { appendDictation, useSpeechInput } from '@/hooks/use-speech-input';
import { photoUrl } from '@/services/album-service';

export function StudioModal({ title, eyebrow, children }: { title: string; eyebrow: string; children: ReactNode }) {
  return (
    <div className="haze-modal" role="dialog" aria-modal="true" aria-label={title}>
      <section className="haze-modal-panel haze-in md:p-10">
        <p className="eyebrow text-center">{eyebrow}</p>
        <h2 className="mb-10 mt-3 text-center font-serif text-3xl md:text-4xl">{title}</h2>
        {children}
      </section>
    </div>
  );
}

export function Field({ label, number, children }: { label: string; number?: string; children: ReactNode }) {
  return <label className="block"><span className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-[var(--haze-soft)]">{number ? <span className="font-serif text-sm italic text-[var(--haze-accent)]">{number}</span> : null}{label}</span>{children}</label>;
}

export function PhotoReference({ value }: { value: string }) {
  const isUrl = /^https?:\/\//i.test(value);
  return isUrl ? <a href={value} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-[var(--haze-soft)] underline decoration-white/20 underline-offset-4 hover:text-[var(--haze-ink)]"><ImageIcon size={13} />Photo</a> : <span className="flex items-center gap-2"><ImageIcon size={13} />{value}</span>;
}

/** Appends dictated text to a field. Hidden when the browser has no speech recognition. */
export function MicButton({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });
  const speech = useSpeechInput((text) => onChange(appendDictation(latest.current, text)));
  if (!speech.supported) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={speech.listening ? speech.stop : speech.start}
        className={`studio-button !py-2 ${speech.listening ? 'border-rose-300/40 text-rose-100' : ''}`}
        title="Uses your browser's speech recognition. In Chrome, audio is sent to Google to be transcribed."
      >
        {speech.listening ? <Square size={13} /> : <Mic size={14} />}
        {speech.listening ? 'Stop' : 'Speak instead'}
      </button>
      {speech.listening ? <span className="text-xs italic text-[var(--haze-soft)]">{speech.interim || 'Listening…'}</span> : null}
      {speech.error ? <span className="text-xs text-rose-200/70">{speech.error}</span> : null}
    </div>
  );
}

export function PhotoPicker({ label, uploading, onPick }: { label: string; uploading: boolean; onPick: (photo: File) => void }) {
  return (
    <label className={`studio-button cursor-pointer !py-2 ${uploading ? 'pointer-events-none opacity-50' : ''}`}>
      {uploading ? <LoaderCircle size={14} className="animate-spin" /> : <Camera size={14} />}
      {uploading ? 'Uploading…' : label}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={(event) => {
          const photo = event.target.files?.[0];
          event.target.value = '';
          if (photo) onPick(photo);
        }}
      />
    </label>
  );
}

export function MemoryPhoto({ photoId, className = '' }: { photoId: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- photos come from the local API, not Next's image optimizer
  return <img src={photoUrl(photoId)} alt="Photo attached to this memory" className={`rounded-2xl border border-[var(--haze-line)] object-cover ${className}`} />;
}
