import { randomUUID } from 'node:crypto';
import {
  addMemoryInputSchema,
  memoryAlbumSchema,
  type AddMemoriesInput,
  type AddMemoryInput,
  type AnswerDirectorNoteInput,
  type CreateAlbumInput,
  type MemoryAlbum,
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
