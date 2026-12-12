import type { MemoryAlbum, MemoryNotebook } from '@elsewhere/contracts';
import { storyAgent } from '../agents/story-agents.js';
import { runStructuredAgent } from '../agents/run-structured-agent.js';
import { isAiEnabled } from '../config/env.js';
import type { AlbumRepository } from '../repositories/album-repository.js';
import { AlbumService, NarrativeStudioError } from './album-service.js';
import { answerEvidence, findNotebook, memoryEvidence, sentences } from './notebook-service.js';
import { cleanModelText, isHedged, matchesRemoved, unsuppliedNames } from './provenance.js';

const MIN_STORY_WORDS = 200;

function wordCount(paragraphs: string[]): number {
  return paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
}

/** Tells one notebook as a short second-person story. The story records the notebook revision it was told from. */
export class StoryService {
  readonly #albumService: AlbumService;

  constructor(private readonly albums: AlbumRepository) {
    this.#albumService = new AlbumService(albums);
  }

  async tell(albumId: string, memoryId: string, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.#albumService.getForUpdate(albumId, expectedRevision);
    const memory = album.memories.find((item) => item.id === memoryId);
    if (!memory) throw new NarrativeStudioError('Memory not found.');
    const notebook = findNotebook(album, memoryId);
    const subtext = album.directorPrivate.find((entry) => entry.memoryId === memoryId) ?? null;

    const input = {
      notebook: {
        title: notebook.title,
        people: notebook.people,
        moments: notebook.moments.map((moment) => moment.lines.map((line) => ({ text: line.text, certainty: line.certainty, spoken: line.spoken }))),
      },
      privateSubtext: subtext?.subtext ?? null,
      lingerOn: subtext?.lingerOn ?? null,
      removedLines: notebook.removedLines.map((line) => line.text),
    };
    let told = isAiEnabled ? await runStructuredAgent(storyAgent, JSON.stringify(input, null, 2), { maxTurns: 2 }) : this.#fallback(notebook);
    // Small local models tend to restate the notebook in a few lines, so a short draft gets one more, longer attempt.
    if (isAiEnabled && wordCount(told.paragraphs) < MIN_STORY_WORDS) {
      const longer = await runStructuredAgent(
        storyAgent,
        JSON.stringify({ ...input, previousDraft: told.paragraphs, note: `The previous draft was only ${wordCount(told.paragraphs)} words. Tell it again at 250 to 350 words, as living prose, not a list of the notebook's lines.` }, null, 2),
        { maxTurns: 2 },
      );
      if (wordCount(longer.paragraphs) > wordCount(told.paragraphs)) told = longer;
    }

    const evidence = [
      notebook.title,
      ...notebook.people,
      ...notebook.moments.flatMap((moment) => moment.lines.map((line) => line.text)),
      ...memoryEvidence(memory),
      ...answerEvidence(album, memoryId),
    ];
    const removed = notebook.removedLines.map((line) => line.text);
    // A sentence that brings back a removed line or a name the notebook never had is dropped rather than told.
    const kept: string[] = [];
    const paragraphs = told.paragraphs
      .map((paragraph) =>
        sentences(cleanModelText(paragraph))
          .filter((sentence) => {
            const keep = !matchesRemoved(sentence, removed) && !matchesRemoved(sentence, kept) && !unsuppliedNames(sentence, evidence).length;
            if (keep) kept.push(sentence);
            return keep;
          })
          .join(' '),
      )
      .filter(Boolean);
    if (!paragraphs.length) throw new NarrativeStudioError('The story could not be told from this notebook. Try again.', 502);

    const latest = await this.#albumService.get(albumId);
    const loadedAt = latest.updatedAt;
    const now = new Date().toISOString();
    const current = findNotebook(latest, memoryId);
    current.story = { notebookRevision: notebook.revision, title: cleanModelText(told.title) || notebook.title, paragraphs, createdAt: now };
    latest.updatedAt = now;
    await this.albums.save(latest, loadedAt);
    return latest;
  }

  #fallback(notebook: MemoryNotebook): { title: string; paragraphs: string[] } {
    const paragraphs = notebook.moments
      .map((moment) =>
        moment.lines
          .map((line) => {
            if (line.certainty !== 'hazy' || isHedged(line.text)) return line.text;
            const opener = /^(You|It|The|A|An|There|We|They|He|She|Your)\b/.test(line.text);
            return `Maybe ${opener ? line.text.charAt(0).toLowerCase() : line.text.charAt(0)}${line.text.slice(1)}`;
          })
          .join(' '),
      )
      .filter(Boolean);
    return { title: notebook.title, paragraphs: paragraphs.length > 1 ? paragraphs : [...paragraphs, 'And then it is still.'] };
  }
}
