import { randomUUID } from 'node:crypto';
import {
  MAX_PREVIOUS_SCREENPLAYS,
  type AlbumMemory,
  type AlbumScreenplay,
  type GenerateScreenplayInput,
  type MemoryAlbum,
  type ScreenplayLine,
} from '@elsewhere/contracts';
import { albumScreenplayAgent } from '../agents/story-agents.js';
import { runStructuredAgent } from '../agents/run-structured-agent.js';
import { isAiEnabled } from '../config/env.js';
import type { AlbumRepository } from '../repositories/album-repository.js';
import { AlbumService, NarrativeStudioError } from './album-service.js';

const MAX_SCENES = 8;
const MAX_SCENE_LINES = 40;

type GeneratedScreenplay = {
  title: string;
  episodeTitle: string;
  logline: string;
  seriesPromise: string;
  scenes: Array<Omit<AlbumScreenplay['scenes'][number], 'id' | 'sequence'>>;
};

export class AlbumScreenplayService {
  readonly #albumService: AlbumService;

  constructor(private readonly albums: AlbumRepository) {
    this.#albumService = new AlbumService(albums);
  }

  async generate(albumId: string, input: GenerateScreenplayInput, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    if (album.memories.length < 2) {
      throw new NarrativeStudioError('A screenplay needs at least two ordered memories.', 400);
    }
    const generated = isAiEnabled
      ? await runStructuredAgent(
          albumScreenplayAgent,
          JSON.stringify(
            {
              evidenceContract: {
                suppliedDetailsAreBinding: true,
                inventedFactsAreForbidden: true,
                missingMaterialMustRemainMissing: true,
                dramatizedDialogueCannotAssertNewEvents: true,
              },
              directorIntent: input.directorIntent,
              album: { title: album.title, theme: album.theme, logline: album.logline, revision: album.revision },
              orderedMemories: [...album.memories].sort((left, right) => left.position - right.position),
              answeredDirectorNotes: album.directorNotes
                .filter((note) => note.status === 'answered' && note.response)
                .map((note) => ({
                  question: note.question,
                  response: note.response,
                  relatedMemoryIds: note.relatedMemoryIds,
                })),
            },
            null,
            2,
          ),
          { maxTurns: 4 },
        )
      : this.#fallback(album);

    const now = new Date().toISOString();
    const validMemoryIds = new Set(album.memories.map((memory) => memory.id));
    const screenplay: AlbumScreenplay = {
      id: randomUUID(),
      albumId: album.id,
      albumRevision: album.revision,
      title: generated.title,
      episodeTitle: generated.episodeTitle,
      logline: generated.logline,
      seriesPromise: generated.seriesPromise,
      directorIntent: input.directorIntent,
      createdAt: now,
      scenes: generated.scenes.map((scene, index) => {
        const sourceMemoryIds = scene.sourceMemoryIds.filter((id) => validMemoryIds.has(id));
        if (!sourceMemoryIds.length) {
          throw new NarrativeStudioError('The director returned a scene without supplied memory evidence. No screenplay was saved.', 502);
        }
        return {
          ...scene,
          sourceMemoryIds,
          groundedDetails: this.#groundedDetails(album, sourceMemoryIds),
          id: randomUUID(),
          sequence: index + 1,
        };
      }),
    };
    // Generation can take minutes, so store the cut on the latest album. If the timeline changed meanwhile,
    // the cut keeps the revision it was built from and shows as stale instead of discarding either side.
    const latest = await this.#albumService.get(albumId);
    const loadedAt = latest.updatedAt;
    if (latest.screenplay) {
      latest.previousScreenplays = [latest.screenplay, ...latest.previousScreenplays].slice(0, MAX_PREVIOUS_SCREENPLAYS);
    }
    latest.screenplay = screenplay;
    if (latest.revision === album.revision) latest.status = 'screenplay';
    latest.updatedAt = now;
    await this.albums.save(latest, loadedAt);
    return latest;
  }

  #fallback(album: MemoryAlbum): GeneratedScreenplay {
    const memories = [...album.memories].sort((left, right) => left.position - right.position);
    const first = memories[0];
    const last = memories.at(-1);
    if (!first || !last) throw new NarrativeStudioError('The album has no screenplay scenes.', 400);
    return {
      title: album.title.toUpperCase(),
      episodeTitle: `Pilot — ${first.title}`,
      logline: album.logline,
      seriesPromise: `Each episode returns to ${album.theme.toLowerCase()}, revealing how one remembered event changes the meaning of another.`,
      scenes: this.#groupIntoScenes(memories).map((group) => {
        const memory = group[0]!;
        return {
          title: group.map((item) => item.title).join(' / '),
          slugline: `EXT. ${(memory.location ?? 'A REMEMBERED PLACE').toUpperCase()} — ${memory.timeLabel?.toUpperCase() ?? 'DAY'}`,
          sourceMemoryIds: group.map((item) => item.id),
          emotionalTurn: 'The scene preserves the supplied sequence without assigning an unspoken change.',
          visualMotif: memory.rememberedImage ?? memory.sensoryDetails[0] ?? 'No recurring image has been supplied yet.',
          groundedDetails: this.#groundedDetails(album, group.map((item) => item.id)),
          illustrationPrompt: `Cinematic framing of this supplied memory: ${memory.rememberedImage ?? memory.sourceText}. Location: ${memory.location ?? 'unspecified'}. Visible details: ${memory.sensoryDetails.join(', ') || 'none supplied'}. Do not add people, objects, or events. No text.`,
          lines: group
            .flatMap((item, index) => {
              const lines = this.#fallbackLines(album, item);
              return index < group.length - 1 ? lines.filter((line) => line.type !== 'transition') : lines;
            })
            .slice(0, MAX_SCENE_LINES),
        };
      }),
    };
  }

  // The screenplay schema allows at most MAX_SCENES scenes, so longer albums share scenes instead of losing memories.
  #groupIntoScenes(memories: AlbumMemory[]): AlbumMemory[][] {
    const perScene = Math.ceil(memories.length / MAX_SCENES);
    const groups: AlbumMemory[][] = [];
    for (let index = 0; index < memories.length; index += perScene) groups.push(memories.slice(index, index + perScene));
    return groups;
  }

  #groundedDetails(album: MemoryAlbum, memoryIds: string[]): string[] {
    const memoryDetails = memoryIds
      .flatMap((id) => {
        const memory = album.memories.find((item) => item.id === id);
        if (!memory) return [];
        return [
          `From “${memory.title}”: ${memory.sourceText}`,
          memory.sensoryDetails.length ? `Sensory details: ${memory.sensoryDetails.join(', ')}` : null,
          memory.emotionalContext ? `Emotion as remembered: ${memory.emotionalContext}` : null,
          memory.photoReference ? `Photo reference: ${memory.photoReference}` : null,
          memory.rememberedImage ? `Remembered image: ${memory.rememberedImage}` : null,
          ...memory.factualAnchors.map((fact) => `Protected fact: ${fact}`),
        ];
      })
      .filter((detail): detail is string => Boolean(detail));
    const directorClarifications = album.directorNotes
      .filter(
        (note) =>
          note.status === 'answered' &&
          Boolean(note.response) &&
          note.relatedMemoryIds.some((id) => memoryIds.includes(id)),
      )
      .map((note) => `Director clarification — ${note.question}: ${note.response}`);
    const includedClarifications = directorClarifications.slice(0, 3);
    return [
      ...memoryDetails.slice(0, Math.max(0, 10 - includedClarifications.length)),
      ...includedClarifications,
    ];
  }

  #fallbackLines(album: MemoryAlbum, memory: AlbumMemory): ScreenplayLine[] {
    const coordinates = [memory.location, memory.timeLabel, memory.occurredOn].filter(Boolean).join(' · ');
    const directorClarifications = album.directorNotes
      .filter(
        (note) =>
          note.status === 'answered' &&
          Boolean(note.response) &&
          note.relatedMemoryIds.includes(memory.id),
      )
      .slice(0, 2)
      .map(
        (note): ScreenplayLine => ({
          type: 'action',
          text: `Additional supplied context: ${note.response}`,
        }),
      );
    return [
      { type: 'action', text: memory.sourceText },
      ...directorClarifications,
      { type: 'action', text: memory.rememberedImage ? `The remembered frame holds on: ${memory.rememberedImage}` : 'The cut stays with only what has been supplied.' },
      { type: 'action', text: coordinates ? `The supplied scene coordinates are ${coordinates}.` : 'No time or location is added to the remembered event.' },
      { type: 'action', text: memory.factualAnchors.length ? `The facts that cannot change: ${memory.factualAnchors.join('; ')}.` : 'No additional factual action is introduced.' },
      { type: 'transition', text: 'CUT TO:' },
    ];
  }
}
