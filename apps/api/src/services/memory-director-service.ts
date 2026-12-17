import { randomUUID } from 'node:crypto';
import type { AlbumMemory, DirectorNote, MemoryAlbum } from '@elsewhere/contracts';
import type { z } from 'zod';
import { memoryDirectorOutputSchema, type sessionApproachSchema } from '../agents/narrative-schemas.js';
import { memoryDirectorAgent } from '../agents/story-agents.js';
import { AiProviderError, runStructuredAgent } from '../agents/run-structured-agent.js';
import { isAiEnabled } from '../config/env.js';
import type { AlbumRepository } from '../repositories/album-repository.js';
import { AlbumService, NarrativeStudioError } from './album-service.js';
import { cleanModelText, evidenceFor, matchesRemoved, unsuppliedNames } from './provenance.js';

type SessionApproach = z.infer<typeof sessionApproachSchema>;
type DirectorTurn = z.infer<typeof memoryDirectorOutputSchema>;

const STATES_MEANING = /\bmemory\b[^?.]*\babout\b|\b(?:is|was) (?:it|this) (?:really )?about\b|\bwhat (?:did|does) (?:it|this) mean\b|\bmeant to you\b/i;

/** Questions the demo director asks, in the order a sense-memory session would reach for them. */
const QUESTION_BANK: Array<{ approach: SessionApproach; question: string }> = [
  { approach: 'light', question: 'What was the light like?' },
  { approach: 'hands', question: 'What were your hands doing?' },
  { approach: 'smell', question: 'Was there a smell in the air?' },
  { approach: 'who', question: 'Who else was there, even at the edge of it?' },
  { approach: 'sound', question: 'What could you hear?' },
  { approach: 'wearing', question: 'What was someone wearing?' },
  { approach: 'temperature', question: 'Were you warm or cold?' },
  { approach: 'said', question: 'Do you remember any words someone said, exactly?' },
  { approach: 'before', question: 'What happened just before?' },
  { approach: 'outside_frame', question: 'What was just outside the frame?' },
  { approach: 'after', question: 'What is the first thing you remember after?' },
];

const DEMO_SUBTEXTS: Array<{ pattern: RegExp; subtext: string }> = [
  { pattern: /\b(coat|blanket|soup|tea|carried|held|tucked|fed|cooked|hand)\b/i, subtext: 'Being looked after.' },
  { pattern: /\b(last|left|leave|leaving|goodbye|overseas|moved|gone|before everything)\b/i, subtext: 'The last time something was whole.' },
  { pattern: /\b(first|new|began|start)\b/i, subtext: 'The moment before everything changed.' },
];

export function sessionNotes(album: MemoryAlbum, memoryId: string): DirectorNote[] {
  return album.directorNotes.filter(
    (note) => note.memoryId === memoryId && note.approach !== 'not_quite' && note.approach !== 'confirmation' && note.approach !== 'correction',
  );
}

export class MemoryDirectorService {
  readonly #albumService: AlbumService;

  constructor(private readonly albums: AlbumRepository) {
    this.#albumService = new AlbumService(albums);
  }

  /** Asks the next single question about one memory, and quietly updates the director's private subtext. */
  async next(albumId: string, memoryId: string, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    const memory = album.memories.find((item) => item.id === memoryId);
    if (!memory) throw new NarrativeStudioError('Memory not found.');
    const notes = sessionNotes(album, memoryId);
    if (notes.some((note) => note.status === 'open')) return album;

    const turn = isAiEnabled ? await this.#askOrFallBack(album, memory, notes) : this.#fallback(memory, notes);

    // While the question was being written the memory may have been deleted, or another request may have asked first.
    const latest = await this.#albumService.get(albumId);
    if (!latest.memories.some((item) => item.id === memoryId)) throw new NarrativeStudioError('Memory not found.');
    if (sessionNotes(latest, memoryId).some((note) => note.status === 'open')) return latest;
    const loadedAt = latest.updatedAt;
    const now = new Date().toISOString();
    latest.directorNotes.push({
      id: randomUUID(),
      type: 'context',
      approach: turn.approach,
      question: cleanModelText(turn.question),
      whyItMatters: '',
      observation: '',
      relatedMemoryIds: [memoryId],
      memoryId,
      priority: 1,
      status: 'open',
      response: null,
      becameMemoryId: null,
      createdAt: now,
      updatedAt: now,
    });
    latest.directorPrivate = [
      ...latest.directorPrivate.filter((entry) => entry.memoryId !== memoryId),
      { memoryId, subtext: turn.subtext, lingerOn: turn.lingerOn, updatedAt: now },
    ];
    latest.status = 'directing';
    latest.updatedAt = now;
    await this.albums.save(latest, loadedAt);
    return latest;
  }

  /**
   * A session must never stall on a malformed answer from a small model: when its output fails validation twice, the
   * director asks the next grounded question from the bank and keeps its previous subtext. An unreachable model is still reported.
   */
  async #askOrFallBack(album: MemoryAlbum, memory: AlbumMemory, notes: DirectorNote[]): Promise<DirectorTurn> {
    try {
      return await this.#ask(album, memory, notes);
    } catch (error) {
      if (!(error instanceof AiProviderError) || error.statusCode !== 502) throw error;
      const previous = album.directorPrivate.find((entry) => entry.memoryId === memory.id);
      const fallback = this.#fallback(memory, notes);
      return previous ? { ...fallback, subtext: previous.subtext, lingerOn: previous.lingerOn } : fallback;
    }
  }

  async #ask(album: MemoryAlbum, memory: AlbumMemory, notes: DirectorNote[]): Promise<DirectorTurn> {
    const evidence = evidenceFor(album, [memory.id]);
    // A question may only build on what the person said, so names, places and numbers they never gave are rejected and retried.
    const agent = {
      ...memoryDirectorAgent,
      outputType: memoryDirectorOutputSchema.superRefine((turn, context) => {
        const invented = unsuppliedNames(turn.question, evidence);
        if (invented.length) context.addIssue({ code: 'custom', path: ['question'], message: `The question assumes details the person never gave: ${invented.join(', ')}.` });
        if (STATES_MEANING.test(turn.question)) context.addIssue({ code: 'custom', path: ['question'], message: 'Never ask or state what the memory is about or means.' });
        if (!turn.question.trim().endsWith('?')) context.addIssue({ code: 'custom', path: ['question'], message: 'Ask exactly one question ending with "?".' });
        // Following up on the last answer is good direction even under a repeated label; only a near-repeat of an earlier question is not.
        if (matchesRemoved(turn.question, notes.map((note) => note.question))) {
          context.addIssue({ code: 'custom', path: ['question'], message: 'This question was already asked. Ask about something new.' });
        }
      }),
    };
    const removedLines = album.notebooks.find((notebook) => notebook.memoryId === memory.id)?.removedLines.map((line) => line.text) ?? [];
    return runStructuredAgent(
      agent,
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
            hasPhoto: Boolean(memory.photoId),
          },
          answers: notes.filter((note) => note.status === 'answered').map((note) => ({ question: note.question, answer: note.response })),
          skippedQuestions: notes.filter((note) => note.status === 'dismissed').map((note) => note.question),
          approachesUsed: notes.map((note) => note.approach),
          previousSubtext: album.directorPrivate.find((entry) => entry.memoryId === memory.id)?.subtext ?? null,
          removedLines,
        },
        null,
        2,
      ),
      { maxTurns: 2 },
    );
  }

  #fallback(memory: AlbumMemory, notes: DirectorNote[]): DirectorTurn {
    const used = new Set(notes.map((note) => note.approach));
    const told = [memory.sourceText, ...notes.map((note) => note.response ?? '')].join(' ');
    const skip = new Set<SessionApproach>();
    if (memory.people.length) skip.add('who');
    if (memory.photoId) skip.add('outside_frame');
    const candidates = QUESTION_BANK.filter((item) => !skip.has(item.approach));
    const next = candidates.find((item) => !used.has(item.approach)) ?? candidates[notes.length % candidates.length]!;
    const lastAnswer = [...notes].reverse().find((note) => note.response)?.response;
    const lingerOn = memory.rememberedImage ?? memory.sensoryDetails[0] ?? (lastAnswer ? (lastAnswer.match(/[^.!?]+[.!?]?/)?.[0].trim() ?? null) : null);
    return {
      approach: next.approach,
      question: next.question,
      subtext: DEMO_SUBTEXTS.find((item) => item.pattern.test(told))?.subtext ?? 'A moment worth keeping still.',
      lingerOn: lingerOn?.slice(0, 200) ?? null,
    };
  }
}
