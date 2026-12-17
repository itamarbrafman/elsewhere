import { randomUUID } from 'node:crypto';
import type {
  AlbumMemory,
  AnswerNotQuiteInput,
  DirectorNote,
  MemoryAlbum,
  MemoryNotebook,
  NotebookCertainty,
  NotebookLine,
  UpdateNotebookPersonInput,
} from '@elsewhere/contracts';
import { notebookAgent } from '../agents/story-agents.js';
import { runStructuredAgent } from '../agents/run-structured-agent.js';
import { isAiEnabled } from '../config/env.js';
import type { AlbumRepository } from '../repositories/album-repository.js';
import { AlbumService, NarrativeStudioError } from './album-service.js';
import {
  checkCertainty,
  cleanModelText,
  isElicited,
  isHedged,
  isQuotedInEvidence,
  isSupportedByEvidence,
  matchesRemoved,
  sourceClarifications,
} from './provenance.js';

type DraftLine = { text: string; certainty: NotebookCertainty; spoken: { speaker: string; words: string } | null };
type DraftNotebook = { title: string; people: string[]; moments: Array<{ lines: DraftLine[] }> };

const STATES_MEANING = /\b(?:this|the) memory (?:is|was) about\b|\bit (?:meant|means)\b/i;

/** Turns the person's first-person words into the notebook's second person. Quoted words and tense stay as told. */
export function toSecondPerson(text: string): string {
  return text
    .split(/([“"][^”"]*[”"])/)
    .map((part, index) =>
      index % 2
        ? part
        : part
            .replace(/\bI am\b/g, 'you are')
            .replace(/\bI'm\b/g, "you're")
            .replace(/\bI was\b/g, 'you were')
            .replace(/\bI\b/g, 'you')
            .replace(/\bmy\b/g, 'your')
            .replace(/\bMy\b/g, 'Your')
            .replace(/\bmine\b/g, 'yours')
            .replace(/\bmyself\b/g, 'yourself')
            .replace(/\bme\b/g, 'you')
            .replace(/(^|[.!?]\s+)you\b/g, (_match, start: string) => `${start}You`),
    )
    .join('');
}

const KIN = /\b(Grandma|Grandpa|Granny|Nana|Savta|Saba|Mum|Mom|Mother|Dad|Father|Auntie|Aunt|Uncle)\b/g;

const PRONOUNS = new Set(['He', 'She', 'They', 'We', 'You', 'It', 'Someone', 'Nobody', 'Everyone']);
const ACTOR = /\b(\p{Lu}\p{Ll}+)\s+(?:said|says|gave|gives|told|asked|laughed|smiled|took|held|hugged|called|sang|cried)\b/gu;

/** People the demo notebook can see in the person's words: kin words, and names doing something ("Maya said"). */
function namesIn(texts: string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) {
    for (const match of text.matchAll(KIN)) found.add(match[1]!);
    for (const match of text.matchAll(ACTOR)) if (!PRONOUNS.has(match[1]!)) found.add(match[1]!);
  }
  return [...found];
}

/** A concrete demo title: the first thing someone owned ("Her Coat") or the first thing named ("The Bike"). */
function demoTitle(memory: AlbumMemory): string {
  const owned = memory.sourceText.match(/\b(her|his|their|our|my)\s+([a-z]{3,})\b/i);
  if (!owned) {
    const thing = memory.sourceText.match(/\b(?:a|an|the)\s+([a-z]{3,})\b/i)?.[1];
    return thing ? `The ${thing.charAt(0).toUpperCase()}${thing.slice(1)}` : memory.title;
  }
  const owner = owned[1]!.toLowerCase() === 'my' ? 'your' : owned[1]!.toLowerCase();
  return `${owner.charAt(0).toUpperCase()}${owner.slice(1)} ${owned[2]!.charAt(0).toUpperCase()}${owned[2]!.slice(1)}`;
}

export function sentences(text: string): string[] {
  return text.match(/[^.!?\n]+[.!?]*["”]?/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [];
}

/** The memory as first told, before any director question. */
export function memoryEvidence(memory: AlbumMemory): string[] {
  return [
    memory.title,
    memory.sourceText,
    memory.emotionalContext ?? '',
    memory.photoReference ?? '',
    memory.rememberedImage ?? '',
    memory.location ?? '',
    memory.timeLabel ?? '',
    ...memory.people,
    ...memory.sensoryDetails,
    ...memory.factualAnchors,
  ].filter(Boolean);
}

/** Every answer and correction the person gave about this memory. */
export function answerEvidence(album: MemoryAlbum, memoryId: string): string[] {
  return sourceClarifications(album, [memoryId]).map((note) => note.response ?? '');
}

export function findNotebook(album: MemoryAlbum, memoryId: string): MemoryNotebook {
  const notebook = album.notebooks.find((item) => item.memoryId === memoryId);
  if (!notebook) throw new NarrativeStudioError('This memory has no notebook yet.');
  return notebook;
}

function findLine(notebook: MemoryNotebook, lineId: string): NotebookLine {
  const line = notebook.moments.flatMap((moment) => moment.lines).find((item) => item.id === lineId);
  if (!line) throw new NarrativeStudioError('Line not found.');
  return line;
}

const QUOTE = /[“"]([^”"]{2,300})[”"]/g;

function quotedWords(text: string, people: string[]): DraftLine['spoken'] {
  const match = QUOTE.exec(text);
  QUOTE.lastIndex = 0;
  if (!match) return null;
  const speaker = people.find((person) => text.includes(person)) ?? (/\bI said\b/.test(text) ? 'You' : 'Someone');
  return { speaker, words: match[1]!.trim() };
}

/** Quoted words the model wrote into a line without marking them, kept only when the person gave them verbatim. */
function quotedIn(text: string, evidence: string[], people: string[]): NotebookLine['spoken'] {
  const words = text.match(/[“"'‘]([^”"'’]{2,300})[”"'’]/)?.[1]?.trim();
  if (!words || !isQuotedInEvidence(words, evidence)) return null;
  return { speaker: people.find((person) => text.includes(person)) ?? (people.length === 1 ? people[0]! : 'Someone'), words };
}

export class NotebookService {
  readonly #albumService: AlbumService;

  constructor(private readonly albums: AlbumRepository) {
    this.#albumService = new AlbumService(albums);
  }

  /** Builds or rebuilds the notebook. Lines the person already confirmed or corrected are kept as they are. */
  async build(albumId: string, memoryId: string, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    const memory = album.memories.find((item) => item.id === memoryId);
    if (!memory) throw new NarrativeStudioError('Memory not found.');
    const previous = album.notebooks.find((item) => item.memoryId === memoryId) ?? null;
    const removed = previous?.removedLines.map((line) => line.text) ?? [];
    const reviewed = previous?.moments.flatMap((moment) => moment.lines).filter((line) => line.review !== null) ?? [];
    const subtext = album.directorPrivate.find((entry) => entry.memoryId === memoryId) ?? null;
    const startedAt = new Date().toISOString();

    const draft = isAiEnabled
      ? await runStructuredAgent(
          notebookAgent,
          JSON.stringify(
            {
              memory: {
                title: memory.title,
                sourceText: memory.sourceText,
                location: memory.location,
                timeLabel: memory.timeLabel,
                people: memory.people,
                sensoryDetails: memory.sensoryDetails,
                emotionalContext: memory.emotionalContext,
                rememberedImage: memory.rememberedImage,
              },
              answers: album.directorNotes
                .filter((note) => note.status === 'answered' && note.relatedMemoryIds.includes(memoryId) && note.becameMemoryId === null)
                .map((note) => ({ question: note.question, answer: note.response })),
              privateSubtext: subtext?.subtext ?? null,
              lingerOn: subtext?.lingerOn ?? null,
              keptLines: reviewed.map((line) => line.text),
              removedLines: removed,
              removedPeople: previous?.removedPeople ?? [],
            },
            null,
            2,
          ),
          { maxTurns: 2 },
        )
      : this.#fallback(album, memory);

    // Generation can take minutes: lines removed or corrected meanwhile must hold, so the draft is checked against the
    // latest notebook. It is dated from when it started, so anything remembered meanwhile still shows it as behind.
    const latest = await this.#albumService.get(albumId);
    const loadedAt = latest.updatedAt;
    const latestMemory = latest.memories.find((item) => item.id === memoryId);
    if (!latestMemory) throw new NarrativeStudioError('Memory not found.');
    const latestPrevious = latest.notebooks.find((item) => item.memoryId === memoryId) ?? null;
    const notebook = this.#check(latest, latestMemory, draft, latestPrevious, startedAt);
    latest.notebooks = [...latest.notebooks.filter((item) => item.memoryId !== memoryId), notebook];
    latest.updatedAt = new Date().toISOString();
    await this.albums.save(latest, loadedAt);
    return latest;
  }

  /** Turns the model's draft into a notebook the person's words can stand behind. */
  #check(album: MemoryAlbum, memory: AlbumMemory, draft: DraftNotebook, previous: MemoryNotebook | null, now: string): MemoryNotebook {
    const told = memoryEvidence(memory);
    const answers = answerEvidence(album, memory.id);
    const evidence = [...told, ...answers];
    const removed = previous?.removedLines.map((line) => line.text) ?? [];
    const reviewed = previous?.moments.flatMap((moment) => moment.lines).filter((line) => line.review !== null) ?? [];
    const placed = new Set<string>();
    const removedPeople = previous?.removedPeople ?? [];
    const people = [...new Set([...memory.people, ...draft.people.map((person) => person.trim())])].filter(
      (person) => person && !removedPeople.includes(person) && isQuotedInEvidence(person, evidence),
    );

    const moments = draft.moments
      .map((moment) => ({
        id: randomUUID(),
        lines: moment.lines
          .map((line): NotebookLine | null => {
            const text = cleanModelText(line.text);
            if (!text || matchesRemoved(text, removed) || STATES_MEANING.test(text)) return null;
            const kept = reviewed.find((item) => !placed.has(item.id) && matchesRemoved(text, [item.text]));
            if (kept) {
              placed.add(kept.id);
              return kept;
            }
            const spoken = line.spoken && isQuotedInEvidence(line.spoken.words, evidence) ? line.spoken : quotedIn(text, evidence, people);
            return {
              id: randomUUID(),
              text,
              certainty: checkCertainty(text, line.certainty, evidence),
              elicited: isElicited(text, told, answers),
              review: null,
              spoken,
            };
          })
          .filter((line): line is NotebookLine => line !== null),
      }))
      .filter((moment) => moment.lines.length > 0);

    const unplaced = reviewed.filter((line) => !placed.has(line.id));
    if (unplaced.length) {
      const last = moments.at(-1);
      if (last && last.lines.length + unplaced.length <= 12) last.lines.push(...unplaced);
      else moments.push({ id: randomUUID(), lines: unplaced.slice(0, 12) });
    }
    if (!moments.length) throw new NarrativeStudioError('The director could not write a notebook from this memory yet. Try again.', 502);

    const title = cleanModelText(draft.title);
    return {
      memoryId: memory.id,
      revision: previous ? previous.revision + 1 : 1,
      title: title && !STATES_MEANING.test(title) ? title : memory.title,
      people: people.slice(0, 20),
      moments: moments.slice(0, 12),
      removedLines: previous?.removedLines ?? [],
      removedPeople,
      openQuestion: null,
      story: previous?.story ?? null,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
    };
  }

  #fallback(album: MemoryAlbum, memory: AlbumMemory): DraftNotebook {
    const subtext = album.directorPrivate.find((entry) => entry.memoryId === memory.id) ?? null;
    const asLine = (text: string): DraftLine => ({
      text: toSecondPerson(text),
      certainty: isHedged(text) ? 'hazy' : 'remembered',
      spoken: quotedWords(text, memory.people),
    });
    const answers = album.directorNotes.filter(
      (note) => note.status === 'answered' && note.relatedMemoryIds.includes(memory.id) && note.becameMemoryId === null && note.response,
    );
    const moments: DraftNotebook['moments'] = [
      { lines: sentences(memory.sourceText).slice(0, 6).map(asLine) },
      { lines: [...memory.sensoryDetails.slice(0, 4).map((detail) => asLine(`${detail[0]!.toUpperCase()}${detail.slice(1)}.`))] },
      {
        lines: [
          { text: 'For a moment, nobody moves.', certainty: 'imagined', spoken: null },
          ...answers.flatMap((note) => sentences(note.response!)).slice(0, 6).map(asLine),
        ],
      },
    ];
    const written = moments.flatMap((moment) => moment.lines.map((line) => line.text));
    if (subtext?.lingerOn && !isSupportedByEvidence(toSecondPerson(subtext.lingerOn), written, 0.8)) {
      moments.push({ lines: [asLine(subtext.lingerOn)] });
    }
    return {
      title: demoTitle(memory),
      people: [...new Set([...memory.people, ...namesIn([memory.sourceText, ...answers.map((note) => note.response!)])])],
      moments: moments.filter((moment) => moment.lines.length > 0),
    };
  }

  /** "Not quite" opens one director question about the line instead of an edit box. */
  async notQuite(albumId: string, memoryId: string, lineId: string, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const notebook = findNotebook(album, memoryId);
    const line = findLine(notebook, lineId);
    notebook.openQuestion = { lineId, question: notQuiteQuestion(line) };
    album.updatedAt = new Date().toISOString();
    await this.albums.save(album, loadedAt);
    return album;
  }

  /** The answer replaces the line and becomes source material. The old wording is never brought back. */
  async answerNotQuite(albumId: string, memoryId: string, lineId: string, input: AnswerNotQuiteInput, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const notebook = findNotebook(album, memoryId);
    const line = findLine(notebook, lineId);
    const now = new Date().toISOString();
    const question = notebook.openQuestion?.lineId === lineId ? notebook.openQuestion.question : notQuiteQuestion(line);
    album.directorNotes.push(this.#answeredNote(memoryId, 'correction', `${question} (about: “${line.text}”)`, input.response, now));
    notebook.removedLines.push({ text: line.text, removedAt: now });
    Object.assign(line, {
      text: toSecondPerson(input.response),
      certainty: isHedged(input.response) ? 'hazy' : 'remembered',
      elicited: true,
      review: 'corrected',
      spoken: quotedWords(input.response, notebook.people),
    } satisfies Partial<NotebookLine>);
    notebook.openQuestion = null;
    this.#notebookChanged(notebook, now);
    this.#sourceChanged(album, now);
    await this.albums.save(album, loadedAt);
    return album;
  }

  async remove(albumId: string, memoryId: string, lineId: string, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const notebook = findNotebook(album, memoryId);
    const line = findLine(notebook, lineId);
    const now = new Date().toISOString();
    notebook.removedLines.push({ text: line.text, removedAt: now });
    notebook.moments = notebook.moments
      .map((moment) => ({ ...moment, lines: moment.lines.filter((item) => item.id !== lineId) }))
      .filter((moment) => moment.lines.length > 0);
    if (notebook.openQuestion?.lineId === lineId) notebook.openQuestion = null;
    this.#notebookChanged(notebook, now);
    album.updatedAt = now;
    await this.albums.save(album, loadedAt);
    return album;
  }

  /** "That's true" makes an imagined line the person's own words. */
  async confirm(albumId: string, memoryId: string, lineId: string, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const notebook = findNotebook(album, memoryId);
    const line = findLine(notebook, lineId);
    if (line.certainty !== 'imagined') throw new NarrativeStudioError('Only an imagined line can be confirmed.', 400);
    const now = new Date().toISOString();
    album.directorNotes.push(this.#answeredNote(memoryId, 'confirmation', 'Is this true?', line.text, now));
    line.certainty = 'remembered';
    line.review = 'confirmed';
    this.#notebookChanged(notebook, now);
    this.#sourceChanged(album, now);
    await this.albums.save(album, loadedAt);
    return album;
  }

  async updatePerson(albumId: string, memoryId: string, input: UpdateNotebookPersonInput, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const notebook = findNotebook(album, memoryId);
    const memory = album.memories.find((item) => item.id === memoryId)!;
    if (!notebook.people.includes(input.name)) throw new NarrativeStudioError('That person is not in this notebook.');
    const now = new Date().toISOString();
    if (input.action === 'rename') {
      // \b only knows ASCII letters, so names like "Zoë" or Hebrew names need Unicode-aware edges.
      const name = new RegExp(`(?<![\\p{L}\\p{N}])${input.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
      notebook.people = [...new Set(notebook.people.map((person) => (person === input.name ? input.to : person)))];
      notebook.removedPeople = [...notebook.removedPeople.filter((person) => person !== input.to), input.name];
      memory.people = [...new Set(memory.people.filter((person) => person !== input.name).concat(input.to))];
      notebook.moments.forEach((moment) =>
        moment.lines.forEach((line) => {
          line.text = line.text.replace(name, input.to);
          if (line.spoken?.speaker === input.name) line.spoken.speaker = input.to;
        }),
      );
      album.directorNotes.push(this.#answeredNote(memoryId, 'correction', `Who was it, really, instead of ${input.name}?`, `It was ${input.to}, not ${input.name}.`, now));
    } else {
      notebook.people = notebook.people.filter((person) => person !== input.name);
      notebook.removedPeople.push(input.name);
      memory.people = memory.people.filter((person) => person !== input.name);
    }
    memory.updatedAt = now;
    this.#notebookChanged(notebook, now);
    this.#sourceChanged(album, now);
    await this.albums.save(album, loadedAt);
    return album;
  }

  #answeredNote(memoryId: string, approach: 'correction' | 'confirmation', question: string, response: string, now: string): DirectorNote {
    return {
      id: randomUUID(),
      type: 'context',
      approach,
      question,
      whyItMatters: '',
      observation: '',
      relatedMemoryIds: [memoryId],
      memoryId,
      priority: 5,
      status: 'answered',
      response,
      becameMemoryId: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  #notebookChanged(notebook: MemoryNotebook, now: string) {
    notebook.revision += 1;
    notebook.updatedAt = now;
  }

  #sourceChanged(album: MemoryAlbum, now: string) {
    album.revision += 1;
    album.updatedAt = now;
  }
}

export function notQuiteQuestion(line: NotebookLine): string {
  if (line.spoken) return 'What did they really say, as near as you can remember?';
  if (line.certainty === 'imagined') return 'What was really there instead?';
  if (line.certainty === 'hazy') return 'What do you remember of it, even roughly?';
  return 'What was it really like?';
}
