import { randomUUID } from 'node:crypto';
import {
  MAX_PREVIOUS_SCREENPLAYS,
  type AlbumMemory,
  type AlbumScreenplay,
  type GenerateScreenplayInput,
  type MemoryAlbum,
  type ReviewScreenplayLineInput,
  type ScreenplayLine,
} from '@elsewhere/contracts';
import { albumScreenplayAgent } from '../agents/story-agents.js';
import { runStructuredAgent } from '../agents/run-structured-agent.js';
import { isAiEnabled } from '../config/env.js';
import type { AlbumRepository } from '../repositories/album-repository.js';
import { AlbumService, NarrativeStudioError } from './album-service.js';
import { cleanModelText, evidenceFor, isSupportedByEvidence, sourceClarifications } from './provenance.js';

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
              answeredDirectorNotes: sourceClarifications(album)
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
        // The model labels its own lines; a "remembered" line that mostly isn't in the user's words is treated as imagined.
        const evidence = evidenceFor(album, sourceMemoryIds);
        const checked = scene.lines
          .map((line): ScreenplayLine => ({ ...line, text: cleanModelText(line.text) }))
          .filter((line) => line.text.length > 0)
          .map((line): ScreenplayLine =>
            line.type !== 'transition' && line.provenance === 'remembered' && !isSupportedByEvidence(line.text, evidence)
              ? { ...line, provenance: 'imagined' }
              : line,
          );
        // Weak models sometimes write a scene of pure imagined dialogue. What really happened must always be on screen,
        // so any source memory the scene does not stage is added at the start in the user's own words.
        const unstaged = sourceMemoryIds.filter(
          (id) =>
            !checked.some(
              (line) => line.type !== 'transition' && line.provenance === 'remembered' && isSupportedByEvidence(line.text, evidenceFor(album, [id])),
            ),
        );
        const lines = [
          ...unstaged.flatMap((id) => {
            const memory = album.memories.find((item) => item.id === id);
            return memory ? this.#rememberedLines(album, memory) : [];
          }),
          ...checked,
        ].slice(0, MAX_SCENE_LINES);
        return {
          ...scene,
          lines,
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

  async reviewLine(albumId: string, input: ReviewScreenplayLineInput, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const screenplay = album.screenplay;
    if (!screenplay) throw new NarrativeStudioError('There is no screenplay to review yet.');
    const scene = screenplay.scenes.find((item) => item.id === input.sceneId);
    if (!scene) throw new NarrativeStudioError('Scene not found.');
    const line = scene.lines[input.lineIndex];
    if (!line || line.type === 'transition') throw new NarrativeStudioError('Only action and dialogue lines can be reviewed.', 400);
    const now = new Date().toISOString();

    if (input.action === 'keep') {
      if (line.provenance !== 'imagined') throw new NarrativeStudioError('Only an imagined line can be kept as it is.', 400);
      line.provenance = 'kept';
    } else if (input.action === 'rewrite') {
      line.text = input.text;
      line.provenance = 'rewritten';
    } else {
      const original = line.text;
      line.text = input.text;
      line.provenance = 'corrected';
      // A correction is what really happened, so it becomes source material for every later cut.
      album.directorNotes.push({
        id: randomUUID(),
        type: 'context',
        approach: 'correction',
        question: `What really happened instead of: “${original}”`,
        whyItMatters: 'Corrected while reviewing the screenplay.',
        relatedMemoryIds: scene.sourceMemoryIds,
        observation: '',
        priority: 5,
        status: 'answered',
        response: input.text,
        becameMemoryId: null,
        createdAt: now,
        updatedAt: now,
      });
      const screenplayWasCurrent = screenplay.albumRevision === album.revision;
      album.revision += 1;
      if (screenplayWasCurrent) screenplay.albumRevision = album.revision;
      scene.groundedDetails = this.#groundedDetails(album, scene.sourceMemoryIds);
    }

    album.updatedAt = now;
    await this.albums.save(album, loadedAt);
    return album;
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
    const directorClarifications = sourceClarifications(album, memoryIds).map(
      (note) => `Director clarification — ${note.question}: ${note.response}`,
    );
    const includedClarifications = directorClarifications.slice(0, 3);
    return [
      ...memoryDetails.slice(0, Math.max(0, 10 - includedClarifications.length)),
      ...includedClarifications,
    ];
  }

  /** The memory's own sentences and its added details, as remembered action lines. */
  #rememberedLines(album: MemoryAlbum, memory: AlbumMemory): ScreenplayLine[] {
    const sentences = memory.sourceText.match(/[^.!?]+[.!?]*/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [memory.sourceText];
    const clarifications = sourceClarifications(album, [memory.id]).slice(0, 2);
    return [
      ...sentences.map((text): ScreenplayLine => ({ type: 'action', text, provenance: 'remembered' })),
      ...clarifications.map((note): ScreenplayLine => ({ type: 'action', text: note.response ?? '', provenance: 'remembered' })),
    ];
  }

  // Without a model, the scene is only the user's own material, so every line is remembered.
  #fallbackLines(album: MemoryAlbum, memory: AlbumMemory): ScreenplayLine[] {
    return [
      ...this.#rememberedLines(album, memory),
      ...(memory.rememberedImage ? [{ type: 'action', text: memory.rememberedImage, provenance: 'remembered' } as const] : []),
      { type: 'transition', text: 'CUT TO:' },
    ];
  }
}
