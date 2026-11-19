import { randomUUID } from 'node:crypto';
import type { DirectorNote, MemoryAlbum, NarrativeAnalysis } from '@elsewhere/contracts';
import { narrativeDirectorAgent } from '../agents/story-agents.js';
import { runStructuredAgent } from '../agents/run-structured-agent.js';
import { isAiEnabled } from '../config/env.js';
import type { AlbumRepository } from '../repositories/album-repository.js';
import { AlbumService, NarrativeStudioError } from './album-service.js';

type DirectorQuestionDraft = Omit<DirectorNote, 'id' | 'status' | 'response' | 'createdAt' | 'updatedAt'>;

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
    const preservedNotes = latest.directorNotes.filter((note) => note.status !== 'open');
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
    };
    latest.directorNotes = [
      ...preservedNotes,
      ...generated.notes
        .sort((left, right) => left.priority - right.priority)
        .map((note) => ({
          id: randomUUID(),
          ...note,
          relatedMemoryIds: note.relatedMemoryIds.filter((id) => validIds.has(id)),
          status: 'open' as const,
          response: null,
          createdAt: now,
          updatedAt: now,
        })),
    ];
    latest.status = 'directing';
    latest.updatedAt = now;
    await this.albums.save(latest, loadedAt);
    return latest;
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
      },
      notes: [this.#nextFallbackQuestion(album, ordered)],
    };
  }

  #nextFallbackQuestion(album: MemoryAlbum, ordered: MemoryAlbum['memories']): DirectorQuestionDraft {
    const first = ordered[0]!;
    const second = ordered[1];
    const answeredApproaches = new Set(
      album.directorNotes.filter((note) => note.status === 'answered').map((note) => note.approach),
    );

    if (!first.rememberedImage && !answeredApproaches.has('image')) {
      return {
        type: 'emotional_beat',
        approach: 'image',
        observation: `“${first.title}” describes what happened, but no single remembered frame has been named yet.`,
        question: 'If this memory were one still frame, what is inside it—and what detail does your eye keep returning to?',
        whyItMatters: 'The image the memory preserves can carry emotion without the screenplay naming it.',
        relatedMemoryIds: [first.id],
        priority: 1,
      };
    }

    if (!answeredApproaches.has('transition')) {
      return {
        type: 'missing_scene',
        approach: 'transition',
        observation: second
          ? `The album cuts from “${first.title}” to “${second.title}” without supplied connective action.`
          : `“${first.title}” currently has no supplied scene immediately before or after it.`,
        question: second
          ? `What is the last thing you remember before “${first.title}” gives way to “${second.title}”?`
          : 'What happened immediately before this memory begins, and what is the first thing you remember after it ends?',
        whyItMatters: 'The answer gives the edit a truthful transition instead of an invented bridge.',
        relatedMemoryIds: second ? [first.id, second.id] : [first.id],
        priority: 1,
      };
    }

    if (!answeredApproaches.has('behavior')) {
      return {
        type: 'character',
        approach: 'behavior',
        observation: first.people.length
          ? `The memory names ${first.people.join(', ')}, but the frame contains little about how they physically held the moment.`
          : `The memory supplies the event, but the physical behavior inside the frame is still sparse.`,
        question: 'If the scene played with the sound off, what small gesture or movement would tell us what mattered?',
        whyItMatters: 'Behavior can reveal the emotional beat without turning the interview into an explanation.',
        relatedMemoryIds: [first.id],
        priority: 1,
      };
    }

    if (!answeredApproaches.has('silence')) {
      return {
        type: 'context',
        approach: 'silence',
        observation: `The supplied account of “${first.title}” leaves the pauses and hesitations open.`,
        question: 'Is there a silence, hesitation, or unfinished sentence you still remember from this moment?',
        whyItMatters: 'What was not said may determine the rhythm of the scene without requiring an interpretation.',
        relatedMemoryIds: [first.id],
        priority: 1,
      };
    }

    return {
      type: 'emotional_beat',
      approach: 'direct_emotion',
      observation: `The image and behavior of “${first.title}” are becoming clear, but the immediate desire inside the moment is not yet supplied.`,
      question: 'At that exact moment, what did you most want to happen next?',
      whyItMatters: 'A concrete desire gives the scene direction without assigning meaning to the memory.',
      relatedMemoryIds: [first.id],
      priority: 1,
    };
  }
}
