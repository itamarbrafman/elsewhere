import type { DirectorNote, MemoryAlbum } from '@elsewhere/contracts';

const STOP_WORDS = new Set(
  'the and but for nor yet with from into onto upon over under about after before then than that this these those there here what when where which while who whom whose why how was were are is been being have has had his her hers him she they them their theirs our ours you your yours its not all any each one just only very can could would should will shall may might must did does doing done out off down again once also too more most some such own same both few other until because through during above below between'.split(
    ' ',
  ),
);

function contentWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .match(/[\p{L}\p{N}]+/gu);
  return (words ?? []).filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
}

/**
 * A cheap guard on the model's own labels: a "remembered" line must mostly reuse the user's words. Comparing
 * five-letter prefixes tolerates tense and plural changes ("pulled"/"pulls"). It errs toward "imagined".
 */
export function isSupportedByEvidence(text: string, evidence: string[], threshold = 0.6): boolean {
  const words = contentWords(text);
  if (!words.length) return false;
  const pool = new Set(evidence.flatMap(contentWords));
  const prefixes = new Set([...pool].map((word) => word.slice(0, 5)));
  const supported = words.filter((word) => pool.has(word) || prefixes.has(word.slice(0, 5))).length;
  return supported / words.length >= threshold;
}

const LABEL_IN_TEXT = /\s*\((?:remembered|imagined)\)/gi;
const MEMORY_ID_IN_TEXT = /\s*\(?\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b\)?/gi;

/** Models sometimes copy their own bookkeeping into prose: "(remembered)" labels or raw memory ids. */
export function cleanModelText(text: string): string {
  return text.replace(LABEL_IN_TEXT, '').replace(MEMORY_ID_IN_TEXT, '').replace(/\s+([.,:;?!])/g, '$1').trim();
}

/** Answers that add context to existing memories. Answers that became their own memory are already in the timeline. */
export function sourceClarifications(album: MemoryAlbum, memoryIds?: string[]): DirectorNote[] {
  return album.directorNotes.filter(
    (note) =>
      note.status === 'answered' &&
      Boolean(note.response) &&
      note.becameMemoryId === null &&
      (!memoryIds || note.relatedMemoryIds.some((id) => memoryIds.includes(id))),
  );
}

export function evidenceFor(album: MemoryAlbum, memoryIds: string[]): string[] {
  const memories = album.memories.filter((memory) => memoryIds.includes(memory.id));
  return [
    ...memories.flatMap((memory) => [
      memory.sourceText,
      memory.emotionalContext ?? '',
      memory.photoReference ?? '',
      memory.rememberedImage ?? '',
      memory.location ?? '',
      memory.timeLabel ?? '',
      ...memory.people,
      ...memory.sensoryDetails,
      ...memory.factualAnchors,
    ]),
    ...sourceClarifications(album, memoryIds).map((note) => note.response ?? ''),
  ];
}
