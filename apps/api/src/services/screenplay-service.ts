import { randomUUID } from 'node:crypto';
import {
  MAX_PREVIOUS_SCREENPLAYS,
  isNotebookBehind,
  type AlbumMemory,
  type AlbumScreenplay,
  type GenerateScreenplayInput,
  type MemoryAlbum,
  type MemoryNotebook,
  type ReviewScreenplayLineInput,
  type ScreenplayLine,
} from '@elsewhere/contracts';
import { screenplaySceneOutputSchemaFor } from '../agents/narrative-schemas.js';
import { screenplayOutlineAgent, screenplaySceneAgent } from '../agents/story-agents.js';
import { runStructuredAgent } from '../agents/run-structured-agent.js';
import { isAiEnabled } from '../config/env.js';
import type { AlbumRepository } from '../repositories/album-repository.js';
import { AlbumService, NarrativeStudioError } from './album-service.js';
import { findNotebook, NotebookService } from './notebook-service.js';
import { checkCertainty, cleanModelText, evidenceFor, isSupportedByEvidence, matchesRemoved, sourceClarifications } from './provenance.js';

const MAX_SCENES = 8;
const MAX_SCENE_LINES = 40;

type GeneratedScreenplay = {
  title: string;
  episodeTitle: string;
  logline: string;
  seriesPromise: string;
  scenes: Array<Omit<AlbumScreenplay['scenes'][number], 'id' | 'sequence'>>;
};

const SLUGLINE = /^(?:INT|EXT|INT\.\/EXT|I\/E)[.\s]/i;

/** Models sometimes pack several action lines, or even the slugline, into one line separated by line breaks. */
function splitActionBlock(line: ScreenplayLine): ScreenplayLine[] {
  if (line.type !== 'action' || !/\n/.test(line.text)) return [line];
  return line.text
    .split(/\n+/)
    .map((text) => text.trim())
    .filter((text) => text && !SLUGLINE.test(text))
    .map((text) => ({ ...line, text }));
}

/** Drops a line that repeats an earlier line of the same scene, keeping the first (and its label). */
function withoutRepeats(lines: ScreenplayLine[]): ScreenplayLine[] {
  const seen: string[] = [];
  return lines.filter((line) => {
    if (line.type === 'transition') return true;
    const key = line.type === 'dialogue' ? `${line.character}: ${line.text}` : line.text;
    if (matchesRemoved(key, seen)) return false;
    seen.push(key);
    return true;
  });
}

export class AlbumScreenplayService {
  readonly #albumService: AlbumService;
  readonly #notebooks: NotebookService;

  constructor(private readonly albums: AlbumRepository) {
    this.#albumService = new AlbumService(albums);
    this.#notebooks = new NotebookService(albums);
  }

  async generate(albumId: string, input: GenerateScreenplayInput, expectedRevision?: number): Promise<MemoryAlbum> {
    let album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    if (album.memories.length < 2) {
      throw new NarrativeStudioError('A screenplay needs at least two ordered memories.', 400);
    }
    const startRevision = album.revision;
    // The screenplay is told from the notebooks, so any memory without a current notebook gets one first.
    let current = album;
    for (const memory of [...album.memories].sort((left, right) => left.position - right.position)) {
      const notebook = current.notebooks.find((item) => item.memoryId === memory.id);
      if (!notebook || isNotebookBehind(current, notebook)) current = await this.#notebooks.build(albumId, memory.id);
    }
    const ordered = [...current.memories]
      .filter((memory) => album.memories.some((item) => item.id === memory.id))
      .sort((left, right) => left.position - right.position);
    const notebooks = new Map(ordered.map((memory) => [memory.id, findNotebook(current, memory.id)]));
    const generated = isAiEnabled ? await this.#tellWithModel(current, ordered, notebooks, input) : this.#fallback(current, ordered, notebooks);
    album = current;

    const now = new Date().toISOString();
    const validMemoryIds = new Set(album.memories.map((memory) => memory.id));
    const screenplay: AlbumScreenplay = {
      id: randomUUID(),
      albumId: album.id,
      albumRevision: startRevision,
      title: generated.title,
      episodeTitle: generated.episodeTitle,
      logline: generated.logline,
      seriesPromise: generated.seriesPromise,
      directorIntent: input.directorIntent,
      createdAt: now,
      notebookRevisions: Object.fromEntries([...notebooks].map(([memoryId, notebook]) => [memoryId, notebook.revision])),
      scenes: generated.scenes.map((scene, index) => {
        const sourceMemoryIds = scene.sourceMemoryIds.filter((id) => validMemoryIds.has(id));
        if (!sourceMemoryIds.length) {
          throw new NarrativeStudioError('The director returned a scene without supplied memory evidence. No screenplay was saved.', 502);
        }
        // The model labels its own lines; a "remembered" line that mostly isn't in the user's words is treated as imagined.
        const evidence = evidenceFor(album, sourceMemoryIds);
        const removed = sourceMemoryIds.flatMap((id) => notebooks.get(id)?.removedLines.map((line) => line.text) ?? []);
        const checked = withoutRepeats(
          scene.lines
            .flatMap(splitActionBlock)
            .map((line): ScreenplayLine => ({ ...line, text: cleanModelText(line.text) }))
            .filter((line) => line.text.length > 0 && (line.type === 'transition' || !matchesRemoved(line.text, removed))),
        )
          .map((line): ScreenplayLine => {
            if (line.type === 'transition') return line;
            if (line.provenance === 'remembered' && !isSupportedByEvidence(line.text, evidence)) return { ...line, provenance: 'imagined' };
            // Small models label some of the person's own events as imagined; an action line their firm words back is theirs.
            if (line.type === 'action' && line.provenance === 'imagined' && checkCertainty(line.text, 'remembered', evidence) === 'remembered' && isSupportedByEvidence(line.text, evidence, 0.85)) {
              return { ...line, provenance: 'remembered' };
            }
            return line;
          });
        // Weak models sometimes write a scene of pure imagined dialogue. What really happened must always be on screen,
        // so any source memory the scene does not stage is added at the start in the user's own words.
        const unstaged = sourceMemoryIds.filter(
          (id) =>
            !checked.some(
              (line) => line.type !== 'transition' && line.provenance === 'remembered' && isSupportedByEvidence(line.text, evidenceFor(album, [id])),
            ),
        );
        const lines = withoutRepeats([
          ...unstaged.flatMap((id) => {
            const notebook = notebooks.get(id);
            return notebook ? this.#notebookLines(notebook) : [];
          }),
          ...checked,
        ]).slice(0, MAX_SCENE_LINES);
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
    if (latest.revision === startRevision) latest.status = 'screenplay';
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
        memoryId: null,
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

  /** A beat outline first, then one call per scene, so dialogue is written beat by beat for the people who were there. */
  async #tellWithModel(
    album: MemoryAlbum,
    ordered: AlbumMemory[],
    notebooks: Map<string, MemoryNotebook>,
    input: GenerateScreenplayInput,
  ): Promise<GeneratedScreenplay> {
    const notebookView = (memoryId: string) => {
      const notebook = notebooks.get(memoryId)!;
      return {
        memoryId,
        title: notebook.title,
        people: notebook.people,
        moments: notebook.moments.map((moment) => moment.lines.map((line) => ({ text: line.text, certainty: line.certainty, spoken: line.spoken }))),
        removedLines: notebook.removedLines.map((line) => line.text),
      };
    };
    const outline = await runStructuredAgent(
      screenplayOutlineAgent,
      JSON.stringify(
        {
          directorIntent: input.directorIntent,
          album: { title: album.title, theme: album.theme, logline: album.logline },
          notebooksInTimelineOrder: ordered.map((memory) => notebookView(memory.id)),
        },
        null,
        2,
      ),
      { maxTurns: 2 },
    );
    const planned = outline.scenes.map((scene) => ({ scene, ids: scene.sourceMemoryIds.filter((id) => notebooks.has(id)) }));
    if (planned.some(({ ids }) => !ids.length)) {
      throw new NarrativeStudioError('The director returned a scene without supplied memory evidence. No screenplay was saved.', 502);
    }
    // Small models sometimes plan the same memory twice and stage it in full both times; a scene adding no new memory is dropped.
    const covered = new Set<string>();
    const fresh = planned.filter(({ ids }) => {
      const adds = ids.some((id) => !covered.has(id));
      ids.forEach((id) => covered.add(id));
      return adds;
    });
    const scenesToWrite = fresh.length >= 2 ? fresh : planned;

    const scenes: GeneratedScreenplay['scenes'] = [];
    for (const { scene, ids } of scenesToWrite) {
      const requiredSpeakers = [...new Set(ids.flatMap((id) => notebooks.get(id)!.people))];
      const written = await runStructuredAgent(
        { ...screenplaySceneAgent, outputType: screenplaySceneOutputSchemaFor(requiredSpeakers) },
        JSON.stringify(
          {
            scene: { title: scene.title, slugline: scene.slugline, beats: scene.beats },
            requiredSpeakers,
            notebooks: ids.map(notebookView),
          },
          null,
          2,
        ),
        { maxTurns: 2 },
      );
      scenes.push({
        title: scene.title,
        slugline: scene.slugline,
        sourceMemoryIds: ids,
        emotionalTurn: written.emotionalTurn,
        visualMotif: written.visualMotif,
        groundedDetails: [],
        illustrationPrompt: written.illustrationPrompt,
        lines: written.lines,
      });
    }
    return { title: outline.title, episodeTitle: outline.episodeTitle, logline: outline.logline, seriesPromise: outline.seriesPromise, scenes };
  }

  #fallback(album: MemoryAlbum, memories: AlbumMemory[], notebooks: Map<string, MemoryNotebook>): GeneratedScreenplay {
    const first = memories[0];
    if (!first) throw new NarrativeStudioError('The album has no screenplay scenes.', 400);
    return {
      title: album.title.toUpperCase(),
      episodeTitle: `Pilot — ${first.title}`,
      logline: album.logline,
      seriesPromise: `Each episode returns to ${album.theme.toLowerCase()}, revealing how one remembered event changes the meaning of another.`,
      scenes: this.#groupIntoScenes(memories).map((group) => {
        const memory = group[0]!;
        return {
          title: group.map((item) => notebooks.get(item.id)?.title ?? item.title).join(' / '),
          slugline: `EXT. ${(memory.location ?? 'A REMEMBERED PLACE').toUpperCase()} — ${memory.timeLabel?.toUpperCase() ?? 'DAY'}`,
          sourceMemoryIds: group.map((item) => item.id),
          emotionalTurn: 'The scene preserves the supplied sequence without assigning an unspoken change.',
          visualMotif: memory.rememberedImage ?? memory.sensoryDetails[0] ?? 'No recurring image has been supplied yet.',
          groundedDetails: this.#groundedDetails(album, group.map((item) => item.id)),
          illustrationPrompt: `Cinematic framing of this supplied memory: ${memory.rememberedImage ?? memory.sourceText}. Location: ${memory.location ?? 'unspecified'}. Visible details: ${memory.sensoryDetails.join(', ') || 'none supplied'}. Do not add people, objects, or events. No text.`,
          lines: [
            ...group.flatMap((item) => {
              const notebook = notebooks.get(item.id);
              return notebook ? this.#notebookLines(notebook) : [];
            }),
            { type: 'transition' as const, text: 'CUT TO:' },
          ].slice(0, MAX_SCENE_LINES),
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

  /** The notebook's remembered and hazy lines, in the person's own words: what really happened is always on screen. */
  #notebookLines(notebook: MemoryNotebook): ScreenplayLine[] {
    return notebook.moments
      .flatMap((moment) => moment.lines)
      .filter((line) => line.certainty !== 'imagined')
      .map((line): ScreenplayLine =>
        line.spoken
          ? {
              type: 'dialogue',
              character: /^you$/i.test(line.spoken.speaker) ? 'ME' : line.spoken.speaker.toUpperCase(),
              parenthetical: null,
              text: line.spoken.words,
              provenance: 'remembered',
            }
          : { type: 'action', text: line.text, provenance: 'remembered' },
      );
  }
}
