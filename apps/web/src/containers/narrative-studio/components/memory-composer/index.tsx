import { useState, type FormEvent } from 'react';
import { PenLine } from 'lucide-react';
import { emotionalBeatSchema, type AddMemoryInput, type AlbumMemory, type EmotionalBeat } from '@elsewhere/contracts';
import { StudioModal, Field } from '../studio-ui';

const EMOTIONAL_BEATS = emotionalBeatSchema.options;

export function MemoryComposer({ memory, pending, onClose, onSave }: { memory: AlbumMemory | null; pending: boolean; onClose: () => void; onSave: (input: AddMemoryInput) => Promise<void> }) {
  const [title, setTitle] = useState(memory?.title ?? '');
  const [sourceText, setSourceText] = useState(memory?.sourceText ?? '');
  const [sensoryDetails, setSensoryDetails] = useState(memory?.sensoryDetails.join('\n') ?? '');
  const [emotionalContext, setEmotionalContext] = useState(memory?.emotionalContext ?? '');
  const [photoReference, setPhotoReference] = useState(memory?.photoReference ?? '');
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
      title,
      sourceText,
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
        <Field number="1" label="Give this memory a short title">
          <input className="studio-input" value={title} onChange={(event) => setTitle(event.target.value)} required minLength={2} placeholder="Breakfast at dawn" />
        </Field>
        <Field number="2" label="What happened?">
          <textarea className="studio-input resize-none font-serif text-lg leading-7" rows={7} value={sourceText} onChange={(event) => setSourceText(event.target.value)} required minLength={20} placeholder="Tell the memory simply, in your own words…" />
        </Field>
        <Field number="3" label="What sensory details do you remember? One per line.">
          <textarea className="studio-input resize-none" rows={4} value={sensoryDetails} onChange={(event) => setSensoryDetails(event.target.value)} placeholder={'Cold coffee\nPink light on the windows\nThe sound of a camera shutter'} />
        </Field>
        <Field number="4" label="What were you feeling then?">
          <textarea className="studio-input resize-none" rows={3} value={emotionalContext} onChange={(event) => setEmotionalContext(event.target.value)} placeholder="You can answer directly or describe how it showed up in the moment." />
        </Field>
        <Field number="5" label="Does this memory connect to a specific photo?">
          <input className="studio-input" value={photoReference} onChange={(event) => setPhotoReference(event.target.value)} placeholder="Paste a link or describe the photo" />
        </Field>

        <details className="rounded-2xl border border-white/8 bg-black/10 p-4">
          <summary className="cursor-pointer text-xs uppercase tracking-[0.12em] text-white/42">Optional date, place, and people</summary>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Date"><input type="date" className="studio-input" value={occurredOn} onChange={(event) => setOccurredOn(event.target.value)} /></Field>
            <Field label="Time"><input className="studio-input" value={timeLabel} onChange={(event) => setTimeLabel(event.target.value)} placeholder="Near dawn" /></Field>
            <Field label="Place"><input className="studio-input" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="The hotel roof" /></Field>
            <Field label="People, comma separated"><input className="studio-input" value={people} onChange={(event) => setPeople(event.target.value)} placeholder="Maya, Jonah" /></Field>
          </div>
        </details>

        <details className="rounded-2xl border border-white/8 bg-black/10 p-4">
          <summary className="cursor-pointer text-xs uppercase tracking-[0.12em] text-white/42">Optional details for the director</summary>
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
                <input type="range" min={1} max={5} step={1} className="mt-3 w-full accent-amber-200" value={emotionalIntensity} onChange={(event) => setEmotionalIntensity(Number(event.target.value))} />
              </Field>
            </div>
            <label className="flex items-center gap-3 text-sm text-white/60">
              <input type="checkbox" className="size-4 accent-amber-200" checked={turningPoint} onChange={(event) => setTurningPoint(event.target.checked)} />
              This memory is a turning point
            </label>
          </div>
        </details>

        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="studio-button">Cancel</button>
          <button disabled={pending || sourceText.trim().length < 20} className="studio-button studio-button-gold"><PenLine size={15} />{pending ? 'Saving…' : memory ? 'Save changes' : 'Add to timeline'}</button>
        </div>
      </form>
    </StudioModal>
  );
}
