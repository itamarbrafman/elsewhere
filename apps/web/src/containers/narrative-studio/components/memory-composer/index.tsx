import { useState, type FormEvent } from 'react';
import { PenLine, X } from 'lucide-react';
import { emotionalBeatSchema, type AddMemoryInput, type AlbumMemory, type EmotionalBeat } from '@elsewhere/contracts';
import { StudioModal, Field, MemoryPhoto, MicButton, PhotoPicker } from '../studio-ui';

const EMOTIONAL_BEATS = emotionalBeatSchema.options;

function titleFrom(text: string): string {
  const words = text.trim().split(/\s+/);
  return words.length > 5 ? `${words.slice(0, 5).join(' ')}…` : words.join(' ');
}

export function MemoryComposer({
  memory,
  initialPhotoId,
  pending,
  uploading,
  onUploadPhoto,
  onClose,
  onSave,
}: {
  memory: AlbumMemory | null;
  initialPhotoId: string | null;
  pending: boolean;
  uploading: boolean;
  onUploadPhoto: (photo: File) => Promise<string>;
  onClose: () => void;
  onSave: (input: AddMemoryInput) => Promise<void>;
}) {
  const [title, setTitle] = useState(memory?.title ?? '');
  const [sourceText, setSourceText] = useState(memory?.sourceText ?? '');
  const [sensoryDetails, setSensoryDetails] = useState(memory?.sensoryDetails.join('\n') ?? '');
  const [emotionalContext, setEmotionalContext] = useState(memory?.emotionalContext ?? '');
  const [photoReference, setPhotoReference] = useState(memory?.photoReference ?? '');
  const [photoId, setPhotoId] = useState(memory?.photoId ?? initialPhotoId);
  const [occurredOn, setOccurredOn] = useState(memory?.occurredOn ?? '');
  const [timeLabel, setTimeLabel] = useState(memory?.timeLabel ?? '');
  const [location, setLocation] = useState(memory?.location ?? '');
  const [people, setPeople] = useState(memory?.people.join(', ') ?? '');
  const [rememberedImage, setRememberedImage] = useState(memory?.rememberedImage ?? '');
  const [factualAnchors, setFactualAnchors] = useState(memory?.factualAnchors.join('\n') ?? '');
  const [emotionalBeat, setEmotionalBeat] = useState<EmotionalBeat>(memory?.emotionalBeat ?? 'connection');
  const [emotionalIntensity, setEmotionalIntensity] = useState(memory?.emotionalIntensity ?? 3);
  const [turningPoint, setTurningPoint] = useState(memory?.turningPoint ?? false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    await onSave({
      title: title.trim().length >= 2 ? title.trim() : titleFrom(sourceText),
      sourceText,
      photoId,
      sensoryDetails: sensoryDetails.split('\n').map((item) => item.trim()).filter(Boolean),
      emotionalContext: emotionalContext || null,
      photoReference: photoReference || null,
      occurredOn: occurredOn || null,
      timeLabel: timeLabel || null,
      location: location || null,
      people: people.split(',').map((item) => item.trim()).filter(Boolean),
      rememberedImage: rememberedImage.trim() || null,
      factualAnchors: factualAnchors.split('\n').map((item) => item.trim()).filter(Boolean),
      emotionalBeat,
      emotionalIntensity,
      turningPoint,
    });
  }

  return (
    <StudioModal title={memory ? 'Edit memory' : 'Add a memory'} eyebrow="Guided memory">
      <form onSubmit={(event) => void submit(event)} className="space-y-6">
        {photoId ? (
          <div className="relative w-fit">
            <MemoryPhoto photoId={photoId} className="max-h-72" />
            <button type="button" onClick={() => setPhotoId(null)} className="icon-button absolute right-2 top-2 !size-8 bg-[var(--haze-bg)]" aria-label="Remove photo"><X size={14} /></button>
          </div>
        ) : null}
        <Field number="1" label="What happened? A line is enough to start">
          <textarea className="studio-input resize-none font-serif text-lg leading-7" rows={6} value={sourceText} onChange={(event) => setSourceText(event.target.value)} required minLength={3} placeholder="Tell the memory simply, in your own words…" />
        </Field>
        <MicButton value={sourceText} onChange={setSourceText} />
        <Field number="2" label="A short title (optional)">
          <input className="studio-input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={140} placeholder="Breakfast at dawn" />
        </Field>
        <Field number="3" label="What sensory details do you remember? One per line.">
          <textarea className="studio-input resize-none" rows={4} value={sensoryDetails} onChange={(event) => setSensoryDetails(event.target.value)} placeholder={'Cold coffee\nPink light on the windows\nThe sound of a camera shutter'} />
        </Field>
        <Field number="4" label="What were you feeling then?">
          <textarea className="studio-input resize-none" rows={3} value={emotionalContext} onChange={(event) => setEmotionalContext(event.target.value)} placeholder="You can answer directly or describe how it showed up in the moment." />
        </Field>
        <Field number="5" label="Does this memory connect to a specific photo?">
          <input className="studio-input" value={photoReference} onChange={(event) => setPhotoReference(event.target.value)} placeholder="Describe the photo, or paste a link" />
        </Field>
        {!photoId ? (
          <div className="flex flex-wrap items-center gap-3">
            <PhotoPicker label="Attach the photo" uploading={uploading} onPick={(photo) => void onUploadPhoto(photo).then(setPhotoId).catch(() => undefined)} />
            <span className="text-xs text-[var(--haze-soft)]">Photos stay on this computer. The AI does not see them.</span>
          </div>
        ) : null}

        <details className="rounded-2xl border border-[var(--haze-line)] bg-[var(--haze-card)] p-4">
          <summary className="cursor-pointer text-xs uppercase tracking-[0.12em] text-[var(--haze-soft)]">Optional date, place, and people</summary>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Date"><input type="date" className="studio-input" value={occurredOn} onChange={(event) => setOccurredOn(event.target.value)} /></Field>
            <Field label="Time"><input className="studio-input" value={timeLabel} onChange={(event) => setTimeLabel(event.target.value)} placeholder="Near dawn" /></Field>
            <Field label="Place"><input className="studio-input" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="The hotel roof" /></Field>
            <Field label="People, comma separated"><input className="studio-input" value={people} onChange={(event) => setPeople(event.target.value)} placeholder="Maya, Jonah" /></Field>
          </div>
        </details>

        <details className="rounded-2xl border border-[var(--haze-line)] bg-[var(--haze-card)] p-4">
          <summary className="cursor-pointer text-xs uppercase tracking-[0.12em] text-[var(--haze-soft)]">Optional details for the director</summary>
          <div className="mt-5 space-y-4">
            <Field label="If this memory were one still frame, what is in it?">
              <input className="studio-input" value={rememberedImage} maxLength={500} onChange={(event) => setRememberedImage(event.target.value)} placeholder="Her reflection staying in the glass after she walked away" />
            </Field>
            <Field label="Facts that must not change. One per line.">
              <textarea className="studio-input resize-none" rows={3} value={factualAnchors} onChange={(event) => setFactualAnchors(event.target.value)} placeholder={'We missed the last train\nNobody said whose fault it was'} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Emotional beat">
                <select className="studio-input" value={emotionalBeat} onChange={(event) => setEmotionalBeat(event.target.value as EmotionalBeat)}>
                  {EMOTIONAL_BEATS.map((beat) => <option key={beat} value={beat}>{beat.charAt(0).toUpperCase() + beat.slice(1)}</option>)}
                </select>
              </Field>
              <Field label={`Intensity: ${emotionalIntensity} of 5`}>
                <input type="range" min={1} max={5} step={1} className="mt-3 w-full accent-[var(--haze-accent)]" value={emotionalIntensity} onChange={(event) => setEmotionalIntensity(Number(event.target.value))} />
              </Field>
            </div>
            <label className="flex items-center gap-3 text-sm text-[var(--haze-soft)]">
              <input type="checkbox" className="size-4 accent-[var(--haze-accent)]" checked={turningPoint} onChange={(event) => setTurningPoint(event.target.checked)} />
              This memory is a turning point
            </label>
          </div>
        </details>

        <div className="flex justify-center gap-3">
          <button type="button" onClick={onClose} className="studio-button">Cancel</button>
          <button disabled={pending || sourceText.trim().length < 3} className="studio-button studio-button-gold"><PenLine size={15} />{pending ? 'Saving…' : memory ? 'Save changes' : 'Add to timeline'}</button>
        </div>
      </form>
    </StudioModal>
  );
}
