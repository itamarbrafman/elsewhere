import { randomUUID } from 'node:crypto';
import { fallbackMemoryLighting, isAlbumQuestion, type DirectorNote, type MemoryAlbum, type MemoryLighting, type NarrativeAnalysis } from '@elsewhere/contracts';
import { narrativeDirectorAgent } from '../agents/story-agents.js';
import { runStructuredAgent } from '../agents/run-structured-agent.js';
import { isAiEnabled } from '../config/env.js';
import type { AlbumRepository } from '../repositories/album-repository.js';
import { AlbumService, NarrativeStudioError } from './album-service.js';
import { cleanModelText, evidenceFor, isSupportedByEvidence } from './provenance.js';

type DirectorQuestionDraft = Omit<DirectorNote, 'id' | 'status' | 'response' | 'becameMemoryId' | 'memoryId' | 'createdAt' | 'updatedAt'>;

/** Memories shorter than this get an "expand" question so a one-line memory can grow. */
export const SHORT_MEMORY_LENGTH = 60;
const MAX_QUESTIONS = 3;

export class NarrativeDirectorService {
  readonly #albumService: AlbumService;

  constructor(private readonly albums: AlbumRepository) {
    this.#albumService = new AlbumService(albums);
  }

  async direct(albumId: string, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    if (album.memories.length < 1) {
      throw new NarrativeStudioError('Place one memory on the timeline before beginning the director interview.', 400);
    }

    const generated = isAiEnabled
      ? await runStructuredAgent(
          narrativeDirectorAgent,
          JSON.stringify(
            {
              interviewRule: 'Ask exactly one new question. Do not repeat or ask for supplied information.',
              album: { title: album.title, theme: album.theme, logline: album.logline, revision: album.revision },
              orderedMemories: [...album.memories]
                .sort((left, right) => left.position - right.position)
                .map((memory) => ({
                  id: memory.id,
                  position: memory.position,
                  title: memory.title,
                  sourceText: memory.sourceText,
                  occurredOn: memory.occurredOn,
                  timeLabel: memory.timeLabel,
                  location: memory.location,
                  people: memory.people,
                  sensoryDetails: memory.sensoryDetails,
                  rememberedImage: memory.rememberedImage,
                  factualAnchors: memory.factualAnchors,
                  isShort: memory.sourceText.length < SHORT_MEMORY_LENGTH,
                  hasPhoto: Boolean(memory.photoId),
                  photoDescription: memory.photoReference,
                })),
              answeredDirectorQuestions: album.directorNotes
                .filter((note) => note.status === 'answered')
                .map((note) => ({
                  approach: note.approach,
                  observation: note.observation,
                  question: note.question,
                  response: note.response,
                })),
            },
            null,
            2,
          ),
          { maxTurns: 3 },
        )
      : this.#fallback(album);

    // Generation can take minutes, so apply the result to the latest stored album instead of the snapshot above.
    const latest = await this.#albumService.get(albumId);
    const loadedAt = latest.updatedAt;
    const now = new Date().toISOString();
    const validIds = new Set(latest.memories.map((memory) => memory.id));
    // A new reading replaces the album's unanswered questions, never a question waiting in a memory's remembering session.
    const preservedNotes = latest.directorNotes.filter((note) => note.status !== 'open' || !isAlbumQuestion(note));
    latest.analysis = {
      ...generated.analysis,
      basedOnRevision: album.revision,
      cinematicAnchors: generated.analysis.cinematicAnchors.map((anchor) => ({
        ...anchor,
        memoryIds: anchor.memoryIds.filter((id) => validIds.has(id)),
      })),
      narrativeGaps: generated.analysis.narrativeGaps.map((gap) => ({
        ...gap,
        betweenMemoryIds: gap.betweenMemoryIds.filter((id) => validIds.has(id)),
      })),
      characterThreads: generated.analysis.characterThreads.map((thread) => ({
        ...thread,
        memoryIds: thread.memoryIds.filter((id) => validIds.has(id)),
      })),
      memoryLights: this.#checkedLights(latest, generated.analysis.memoryLights),
    };
    latest.directorNotes = [
      ...preservedNotes,
      ...generated.notes
        .sort((left, right) => left.priority - right.priority)
        .map((note) => ({
          id: randomUUID(),
          ...note,
          question: cleanModelText(note.question),
          observation: cleanModelText(note.observation),
          whyItMatters: cleanModelText(note.whyItMatters),
          relatedMemoryIds: note.relatedMemoryIds.filter((id) => validIds.has(id)),
          status: 'open' as const,
          response: null,
          becameMemoryId: null,
          memoryId: null,
          createdAt: now,
          updatedAt: now,
        })),
    ];
    latest.status = 'directing';
    latest.updatedAt = now;
    await this.albums.save(latest, loadedAt);
    return latest;
  }

  /**
   * One light per memory. The model picks the light; a subtitle is kept only when the person's own words for that
   * memory back it, otherwise the subtitle falls back to a detail they supplied.
   */
  #checkedLights(album: MemoryAlbum, generated: MemoryLighting[]): MemoryLighting[] {
    return album.memories.map((memory) => {
      const fallback = fallbackMemoryLighting(memory);
      const proposed = generated.find((lighting) => lighting.memoryId === memory.id);
      if (!proposed) return fallback;
      const subtitle = cleanModelText(proposed.subtitle);
      const backed = subtitle.length > 0 && subtitle.split(/\s+/u).length <= 9 && isSupportedByEvidence(subtitle, evidenceFor(album, [memory.id]));
      return { memoryId: memory.id, light: proposed.light, subtitle: backed ? subtitle : fallback.subtitle };
    });
  }

  #fallback(album: MemoryAlbum): {
    analysis: Omit<NarrativeAnalysis, 'basedOnRevision'>;
    notes: DirectorQuestionDraft[];
  } {
    const ordered = [...album.memories].sort((left, right) => left.position - right.position);
    const first = ordered[0];
    const last = ordered.at(-1);
    if (!first || !last) throw new NarrativeStudioError('The album has no playable chronology.', 400);
    const people = [...new Set(ordered.flatMap((memory) => memory.people))];
    const suppliedImages = ordered.flatMap((memory) => [memory.rememberedImage, ...memory.sensoryDetails, ...memory.factualAnchors]).filter((detail): detail is string => Boolean(detail));
    const motifs = [...new Set(suppliedImages)].slice(0, 6);
    while (motifs.length < 2) motifs.push(motifs.length ? 'No second recurring image has been supplied yet.' : 'No visual anchor has been supplied yet.');
    const causalSpine = ordered.map((memory, index) => `${index + 1}. “${memory.title}” is the next supplied event in the album chronology.`);
    if (causalSpine.length === 1) causalSpine.push('What happens immediately around this memory remains open evidence.');

    const cinematicAnchors = ordered
      .flatMap((memory) => {
        const anchors = [memory.rememberedImage, ...memory.sensoryDetails].filter((detail): detail is string => Boolean(detail));
        return anchors.map((anchor) => ({ anchor, evidence: `Supplied in “${memory.title}.”`, memoryIds: [memory.id] }));
      })
      .slice(0, 6);
    const narrativeGaps = ordered.length === 1
      ? [{
          description: `The moments immediately before and after “${first.title}” have not been supplied.`,
          betweenMemoryIds: [first.id],
          whyItMatters: 'The edge of the remembered scene may reveal how to enter or leave it without inventing connective facts.',
        }]
      : ordered.slice(0, -1).map((memory, index) => ({
          description: `The transition from “${memory.title}” to “${ordered[index + 1]?.title}” is not yet described.`,
          betweenMemoryIds: [memory.id, ordered[index + 1]!.id],
          whyItMatters: 'The pathway between supplied memories is where causality must be discovered rather than assumed.',
        })).slice(0, 6);

    return {
      analysis: {
        thesis: ordered.length === 1
          ? `The current cut is built around how “${first.title}” is remembered; its larger meaning remains open.`
          : `The current evidence moves from “${first.title}” to “${last.title}”; the film must discover that pathway without inventing it.`,
        causalSpine,
        emotionalArc: {
          openingState: `The chapter opens with the supplied memory “${first.title}.”`,
          pressure: 'The emotional movement remains grounded in the details and omissions the user has supplied.',
          turningPoint: ordered.find((memory) => memory.turningPoint)?.title ?? 'No turning point has been established yet.',
          emergingPayoff: ordered.length > 1 ? `The final supplied image belongs to “${last.title}.”` : 'A later image or consequence has not been supplied yet.',
        },
        motifs,
        cinematicAnchors,
        narrativeGaps,
        characterThreads: people.map((name) => ({
          name,
          dramaticRole: 'A real person present in the supplied material; no fictional role is assumed.',
          evolution: 'Their path remains limited to actions and changes the user has described.',
          memoryIds: ordered.filter((memory) => memory.people.includes(name)).map((memory) => memory.id),
        })),
        directorStatement: 'Stay close to the remembered image. Let framing, sequence, and silence create feeling; do not improve the facts.',
        memoryLights: ordered.map((memory) => fallbackMemoryLighting(memory)),
      },
      notes: this.#fallbackQuestions(album, ordered),
    };
  }

  #fallbackQuestions(album: MemoryAlbum, ordered: MemoryAlbum['memories']): DirectorQuestionDraft[] {
    // A question is settled once it was answered or dismissed for the same memories.
    const settled = (approach: DirectorNote['approach'], memoryIds: string[]) =>
      album.directorNotes.some(
        (note) => note.status !== 'open' && note.approach === approach && memoryIds.every((id) => note.relatedMemoryIds.includes(id)),
      );
    const questions: DirectorQuestionDraft[] = [];
    const add = (question: DirectorQuestionDraft) => {
      if (questions.length < MAX_QUESTIONS && !settled(question.approach, question.relatedMemoryIds)) questions.push(question);
    };

    for (const memory of ordered.filter((item) => item.photoId)) {
      add({
        type: 'missing_scene',
        approach: 'photo',
        observation: `“${memory.title}” has a photo.`,
        question: 'Look at the photo. Who took it, and what happened just after it was taken?',
        whyItMatters: 'A photo freezes one frame; the film needs the moment around it.',
        relatedMemoryIds: [memory.id],
        priority: 1,
      });
    }
    for (const memory of ordered.filter((item) => item.sourceText.length < SHORT_MEMORY_LENGTH)) {
      add({
        type: 'context',
        approach: 'expand',
        observation: `“${memory.title}” is only a line so far.`,
        question: `Take me into “${memory.title}”. Where were you, and what is the first thing you remember happening?`,
        whyItMatters: 'A scene needs a place and a first moment before it can move.',
        relatedMemoryIds: [memory.id],
        priority: 1,
      });
    }
    for (const memory of ordered.filter((item) => !item.rememberedImage)) {
      add({
        type: 'emotional_beat',
        approach: 'image',
        observation: `“${memory.title}” describes what happened, but no single remembered frame has been named yet.`,
        question: 'If this memory were one still frame, what is inside it—and what detail does your eye keep returning to?',
        whyItMatters: 'The image the memory preserves can carry emotion without the screenplay naming it.',
        relatedMemoryIds: [memory.id],
        priority: 2,
      });
    }
    if (ordered.length === 1) {
      const only = ordered[0]!;
      add({
        type: 'missing_scene',
        approach: 'transition',
        observation: `“${only.title}” currently has no supplied scene immediately before or after it.`,
        question: 'What happened immediately before this memory begins, and what is the first thing you remember after it ends?',
        whyItMatters: 'The answer gives the edit a truthful transition instead of an invented bridge.',
        relatedMemoryIds: [only.id],
        priority: 2,
      });
    }
    ordered.slice(0, -1).forEach((memory, index) => {
      const next = ordered[index + 1]!;
      add({
        type: 'missing_scene',
        approach: 'transition',
        observation: `The album cuts from “${memory.title}” to “${next.title}” without supplied connective action.`,
        question: `What is the last thing you remember before “${memory.title}” gives way to “${next.title}”?`,
        whyItMatters: 'The answer gives the edit a truthful transition instead of an invented bridge.',
        relatedMemoryIds: [memory.id, next.id],
        priority: 2,
      });
    });
    for (const memory of ordered) {
      add({
        type: 'character',
        approach: 'behavior',
        observation: memory.people.length
          ? `“${memory.title}” names ${memory.people.join(', ')}, but says little about how they physically held the moment.`
          : `“${memory.title}” supplies the event, but the physical behavior inside the frame is still sparse.`,
        question: 'If the scene played with the sound off, what small gesture or movement would tell us what mattered?',
        whyItMatters: 'Behavior can reveal the emotional beat without explaining it.',
        relatedMemoryIds: [memory.id],
        priority: 3,
      });
      add({
        type: 'context',
        approach: 'silence',
        observation: `The account of “${memory.title}” leaves the pauses and hesitations open.`,
        question: 'Is there a silence, hesitation, or unfinished sentence you still remember from this moment?',
        whyItMatters: 'What was not said may set the rhythm of the scene without requiring an interpretation.',
        relatedMemoryIds: [memory.id],
        priority: 3,
      });
      add({
        type: 'emotional_beat',
        approach: 'direct_emotion',
        observation: `The image and behavior of “${memory.title}” are becoming clear, but the immediate desire inside the moment is not yet supplied.`,
        question: 'At that exact moment, what did you most want to happen next?',
        whyItMatters: 'A concrete desire gives the scene direction without assigning meaning to the memory.',
        relatedMemoryIds: [memory.id],
        priority: 4,
      });
    }
    return questions;
  }
}
