import { randomUUID } from 'node:crypto';
import {
  MAX_RECENT_MEMORIES,
  isEditableAnswer,
  addMemoryInputSchema,
  memoryAlbumSchema,
  type AddMemoriesInput,
  type AddMemoryInput,
  type AnswerDirectorNoteInput,
  type CreateAlbumInput,
  type EditDirectorAnswerInput,
  type MemoryAlbum,
  type RecentMemory,
  type ReorderMemoriesInput,
  type UpdateMemoryInput,
} from '@elsewhere/contracts';
import type { AlbumRepository } from '../repositories/album-repository.js';

const palettes = [
  ['#111827', '#7C3AED', '#FB7185', '#FDE68A'],
  ['#081C15', '#2D6A4F', '#95D5B2', '#FFD6A5'],
  ['#171717', '#334155', '#38BDF8', '#F8FAFC'],
] as const;

export class NarrativeStudioError extends Error {
  constructor(
    message: string,
    readonly statusCode = 404,
  ) {
    super(message);
    this.name = 'NarrativeStudioError';
  }
}

export class AlbumService {
  constructor(private readonly albums: AlbumRepository) {}

  async create(input: CreateAlbumInput): Promise<MemoryAlbum> {
    const now = new Date().toISOString();
    const palette = palettes[Math.floor(Math.random() * palettes.length)] ?? palettes[0];
    const album = memoryAlbumSchema.parse({
      id: randomUUID(),
      ownerId: 'local-studio',
      title: input.title,
      theme: input.theme,
      logline: input.logline,
      status: 'assembling',
      revision: 1,
      palette: [...palette],
      createdAt: now,
      updatedAt: now,
      memories: [],
      directorNotes: [],
      analysis: null,
      screenplay: null,
    });
    await this.albums.save(album);
    return album;
  }

  async get(albumId: string): Promise<MemoryAlbum> {
    const album = await this.albums.findById(albumId);
    if (!album) throw new NarrativeStudioError('Album not found.');
    return album;
  }

  async recentMemories(): Promise<RecentMemory[]> {
    const albums = await Promise.all((await this.albums.list()).map((summary) => this.albums.findById(summary.id)));
    return albums
      .filter((album): album is MemoryAlbum => album !== null)
      .flatMap((album) =>
        album.memories.map((memory) => ({
          albumId: album.id,
          albumTitle: album.title,
          memoryId: memory.id,
          title: memory.title,
          createdAt: memory.createdAt,
          hasNotebook: album.notebooks.some((notebook) => notebook.memoryId === memory.id),
        })),
      )
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, MAX_RECENT_MEMORIES);
  }

  async delete(albumId: string): Promise<void> {
    if (!(await this.albums.delete(albumId))) throw new NarrativeStudioError('Album not found.');
  }

  /** Loads an album for a change the client based on `expectedRevision`, if it sent one. */
  async getForUpdate(albumId: string, expectedRevision: number | undefined): Promise<MemoryAlbum> {
    const album = await this.get(albumId);
    if (expectedRevision !== undefined && album.revision !== expectedRevision) {
      throw new NarrativeStudioError(
        `This album changed somewhere else (it is now at timeline cut ${album.revision}), so this change was not saved. The latest version is now shown. Please try again.`,
        409,
      );
    }
    return album;
  }

  async addMemory(albumId: string, input: AddMemoryInput, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const now = new Date().toISOString();
    album.memories.push(this.#newMemory(albumId, input, album.memories.length, now));
    this.#markSourceChanged(album, now);
    await this.albums.save(album, loadedAt);
    return album;
  }

  async addMemories(albumId: string, input: AddMemoriesInput, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const now = new Date().toISOString();
    for (const memory of input.memories) album.memories.push(this.#newMemory(albumId, memory, album.memories.length, now));
    this.#markSourceChanged(album, now);
    await this.albums.save(album, loadedAt);
    return album;
  }

  async updateMemory(albumId: string, memoryId: string, input: UpdateMemoryInput, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const memory = album.memories.find((item) => item.id === memoryId);
    if (!memory) throw new NarrativeStudioError('Memory not found.');
    Object.assign(memory, input, { updatedAt: new Date().toISOString() });
    this.#markSourceChanged(album, memory.updatedAt);
    await this.albums.save(album, loadedAt);
    return album;
  }

  /**
   * Removes a memory and everything that only existed for it: its notebook and story, the director's subtext for it,
   * and the questions asked about it alone (or whose answer became it). Questions shared with other memories stay.
   */
  async deleteMemory(albumId: string, memoryId: string, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    if (!album.memories.some((memory) => memory.id === memoryId)) throw new NarrativeStudioError('Memory not found.');
    album.memories = album.memories
      .filter((memory) => memory.id !== memoryId)
      .sort((left, right) => left.position - right.position)
      .map((memory, position) => ({ ...memory, position }));
    album.notebooks = album.notebooks.filter((notebook) => notebook.memoryId !== memoryId);
    album.directorPrivate = album.directorPrivate.filter((subtext) => subtext.memoryId !== memoryId);
    album.directorNotes = album.directorNotes
      .filter(
        (note) =>
          note.memoryId !== memoryId &&
          note.becameMemoryId !== memoryId &&
          !(note.relatedMemoryIds.length && note.relatedMemoryIds.every((id) => id === memoryId)),
      )
      .map((note) => ({ ...note, relatedMemoryIds: note.relatedMemoryIds.filter((id) => id !== memoryId) }));
    if (album.analysis) album.analysis.memoryLights = album.analysis.memoryLights.filter((lighting) => lighting.memoryId !== memoryId);
    this.#markSourceChanged(album, new Date().toISOString());
    await this.albums.save(album, loadedAt);
    return album;
  }

  async reorder(albumId: string, input: ReorderMemoriesInput, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const currentIds = new Set(album.memories.map((memory) => memory.id));
    if (input.memoryIds.length !== currentIds.size || input.memoryIds.some((id) => !currentIds.has(id))) {
      throw new NarrativeStudioError('The timeline order must include every memory exactly once.', 400);
    }
    const byId = new Map(album.memories.map((memory) => [memory.id, memory]));
    album.memories = input.memoryIds.map((id, position) => ({ ...byId.get(id)!, position }));
    this.#markSourceChanged(album, new Date().toISOString());
    await this.albums.save(album, loadedAt);
    return album;
  }

  async answerDirectorNote(
    albumId: string,
    noteId: string,
    input: AnswerDirectorNoteInput,
    expectedRevision?: number,
  ): Promise<MemoryAlbum> {
    const album = await this.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const note = album.directorNotes.find((item) => item.id === noteId);
    if (!note) throw new NarrativeStudioError('Director note not found.');
    const now = new Date().toISOString();
    note.response = input.response;
    note.status = 'answered';
    note.updatedAt = now;
    if (input.asMemory) {
      // The answer is a moment of its own: place it right after the memory the question was about.
      const ordered = [...album.memories].sort((left, right) => left.position - right.position);
      const anchorIndex = ordered.findIndex((memory) => memory.id === note.relatedMemoryIds[0]);
      const memory = this.#newMemory(albumId, addMemoryInputSchema.parse({ title: input.asMemory.title, sourceText: input.response }), 0, now);
      ordered.splice(anchorIndex >= 0 ? anchorIndex + 1 : ordered.length, 0, memory);
      album.memories = ordered.map((item, position) => ({ ...item, position }));
      note.becameMemoryId = memory.id;
    }
    this.#markSourceChanged(album, now);
    await this.albums.save(album, loadedAt);
    return album;
  }

  /**
   * Rewords an answer already given. It is source material, so the album revision moves on and the memory's notebook
   * shows as behind. An answer that became its own memory is changed by editing that memory instead.
   */
  async editDirectorAnswer(albumId: string, noteId: string, input: EditDirectorAnswerInput, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const note = album.directorNotes.find((item) => item.id === noteId);
    if (!note) throw new NarrativeStudioError('Director note not found.');
    if (note.status !== 'answered') throw new NarrativeStudioError('Only an answered question can have its answer edited.', 400);
    if (note.becameMemoryId) throw new NarrativeStudioError('This answer became its own memory. Edit that memory instead.', 400);
    if (!isEditableAnswer(note)) throw new NarrativeStudioError('This correction was made in the notebook or the screenplay. Change it there instead.', 400);
    const now = new Date().toISOString();
    note.response = input.response;
    note.updatedAt = now;
    this.#markSourceChanged(album, now);
    await this.albums.save(album, loadedAt);
    return album;
  }

  async dismissDirectorNote(albumId: string, noteId: string, expectedRevision?: number): Promise<MemoryAlbum> {
    const album = await this.getForUpdate(albumId, expectedRevision);
    const loadedAt = album.updatedAt;
    const note = album.directorNotes.find((item) => item.id === noteId);
    if (!note) throw new NarrativeStudioError('Director note not found.');
    if (note.status !== 'open') throw new NarrativeStudioError('Only an open director note can be dismissed.', 400);
    const now = new Date().toISOString();
    note.status = 'dismissed';
    note.response = null;
    note.updatedAt = now;
    album.updatedAt = now;
    await this.albums.save(album, loadedAt);
    return album;
  }

  #newMemory(albumId: string, input: AddMemoryInput, position: number, now: string): MemoryAlbum['memories'][number] {
    return { id: randomUUID(), albumId, ...input, position, createdAt: now, updatedAt: now };
  }

  #markSourceChanged(album: MemoryAlbum, now: string) {
    album.revision += 1;
    album.updatedAt = now;
    album.status = 'assembling';
  }
}
