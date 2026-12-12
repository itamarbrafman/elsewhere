import type { DirectorNote, MemoryAlbum, NotebookCertainty } from '@elsewhere/contracts';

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

/** Strips common English endings so "gives" and "giving" meet as "giv". */
function stem(word: string): string {
  const bare = word.replace(/(?:ing|ed|es|s|ly)$/, '');
  return bare.length >= 3 ? bare : word;
}

/**
 * A cheap guard on the model's own labels: a "remembered" line must mostly reuse the user's words. Stems and
 * five-letter prefixes tolerate tense and plural changes ("pulled"/"pulls", "giving"/"gives"). It errs toward "imagined".
 */
export function isSupportedByEvidence(text: string, evidence: string[], threshold = 0.6): boolean {
  const words = contentWords(text);
  if (!words.length) return false;
  const pool = new Set(evidence.flatMap(contentWords));
  const prefixes = new Set([...pool].map((word) => word.slice(0, 5)));
  const stems = new Set([...pool].map(stem));
  const supported = words.filter((word) => pool.has(word) || prefixes.has(word.slice(0, 5)) || stems.has(stem(word))).length;
  return supported / words.length >= threshold;
}

const LABEL_IN_TEXT = /\s*\((?:remembered|imagined|hazy)\)/gi;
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

const HEDGE =
  /\b(maybe|perhaps|probably|possibly|i think|i guess|i believe|not sure|unsure|might have|might|or was it|or maybe|i don'?t (?:really )?remember|i can'?t (?:really )?remember|something like|sort of|kind of|i forget)\b/i;

export function isHedged(text: string): boolean {
  return HEDGE.test(text);
}

function sentencesOf(texts: string[]): string[] {
  return texts.flatMap((text) => text.match(/[^.!?\n]+[.!?]*/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? []);
}

/**
 * Checks the model's certainty label against the user's words. Unbacked lines become "imagined"; a "remembered" line
 * backed only by sentences where the user hedged becomes "hazy", so their doubt survives into every telling.
 */
export function checkCertainty(text: string, claimed: NotebookCertainty, evidence: string[]): NotebookCertainty {
  if (claimed === 'imagined' || !isSupportedByEvidence(text, evidence)) return 'imagined';
  if (claimed === 'hazy') return 'hazy';
  const firm = sentencesOf(evidence).filter((sentence) => !isHedged(sentence));
  return isSupportedByEvidence(text, firm) ? 'remembered' : 'hazy';
}

/** A detail is elicited when only the director's questions brought it back, not the memory as first told. */
export function isElicited(text: string, memoryEvidence: string[], answers: string[]): boolean {
  return !isSupportedByEvidence(text, memoryEvidence) && isSupportedByEvidence(text, answers);
}

function normalized(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[“”"‘’'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Quoted words survive only when the user gave them word for word. */
export function isQuotedInEvidence(words: string, evidence: string[]): boolean {
  const needle = normalized(words);
  return needle.length > 0 && evidence.some((text) => normalized(text).includes(needle));
}

/** A line matches a removed one when they share nearly all their words, so light rewording cannot bring it back. */
export function matchesRemoved(text: string, removed: string[]): boolean {
  return removed.some(
    (gone) =>
      normalized(gone) === normalized(text) ||
      (isSupportedByEvidence(text, [gone], 0.75) && isSupportedByEvidence(gone, [text], 0.75)),
  );
}

const ALWAYS_ALLOWED = new Set(['i', 'me', 'you', 'your', 'ok', 'okay']);

/**
 * Capitalised words and numbers in `text` that never appear in the evidence: likely an invented name, place or date.
 * Words that open a sentence are skipped because they are capitalised anyway.
 */
export function unsuppliedNames(text: string, evidence: string[]): string[] {
  const known = new Set(evidence.flatMap((item) => normalized(item).split(' ')));
  const found = new Set<string>();
  for (const sentence of sentencesOf([text])) {
    const words = sentence.match(/[\p{L}\p{N}'’]+/gu) ?? [];
    words.slice(1).forEach((word) => {
      const bare = normalized(word);
      if (!bare || ALWAYS_ALLOWED.has(bare) || known.has(bare)) return;
      if (/^\p{Lu}/u.test(word) || /\d/.test(word)) found.add(word);
    });
  }
  return [...found];
}
