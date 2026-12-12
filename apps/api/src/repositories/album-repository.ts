import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  albumSummarySchema,
  memoryAlbumSchema,
  type AlbumSummary,
  type MemoryAlbum,
} from '@elsewhere/contracts';
import { z } from 'zod';

export class AlbumConflictError extends Error {
  constructor() {
    super('This album was changed somewhere else, so this change was not saved. The latest version is now shown. Please try again.');
    this.name = 'AlbumConflictError';
  }
}

export interface AlbumRepository {
  initialize(): Promise<void>;
  /** When expectedUpdatedAt is given, the save fails if the stored album changed since it was read. */
  save(album: MemoryAlbum, expectedUpdatedAt?: string): Promise<void>;
  findById(id: string): Promise<MemoryAlbum | null>;
  list(): Promise<AlbumSummary[]>;
  /** Returns false when there was no album with this id. */
  delete(id: string): Promise<boolean>;
}

function assertUnchanged(stored: MemoryAlbum | undefined, expectedUpdatedAt: string | undefined) {
  if (expectedUpdatedAt !== undefined && stored && stored.updatedAt !== expectedUpdatedAt) throw new AlbumConflictError();
}

function toSummary(album: MemoryAlbum): AlbumSummary {
  return albumSummarySchema.parse({ ...album, memoryCount: album.memories.length });
}

export class InMemoryAlbumRepository implements AlbumRepository {
  readonly #albums = new Map<string, MemoryAlbum>();

  constructor(initialAlbums: MemoryAlbum[] = []) {
    initialAlbums.forEach((album) => this.#albums.set(album.id, structuredClone(album)));
  }

  async initialize(): Promise<void> {}

  async save(album: MemoryAlbum, expectedUpdatedAt?: string): Promise<void> {
    const parsed = memoryAlbumSchema.parse(album);
    assertUnchanged(this.#albums.get(parsed.id), expectedUpdatedAt);
    this.#albums.set(parsed.id, structuredClone(parsed));
  }

  async findById(id: string): Promise<MemoryAlbum | null> {
    const album = this.#albums.get(id);
    return album ? structuredClone(album) : null;
  }

  async list(): Promise<AlbumSummary[]> {
    return [...this.#albums.values()]
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .map(toSummary);
  }

  async delete(id: string): Promise<boolean> {
    return this.#albums.delete(id);
  }
}

const storeSchema = z.object({
  schemaVersion: z.literal(1),
  albums: z.array(memoryAlbumSchema),
});

type AlbumStore = z.infer<typeof storeSchema>;

export class FileAlbumRepository implements AlbumRepository {
  #store: AlbumStore = { schemaVersion: 1, albums: [] };
  #writeQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly filePath: string,
    private readonly initialAlbums: MemoryAlbum[] = [],
  ) {}

  async initialize(): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      this.#store = storeSchema.parse(JSON.parse(await readFile(this.filePath, 'utf8')));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      this.#store = { schemaVersion: 1, albums: this.initialAlbums.map((album) => structuredClone(album)) };
      await this.#flush();
    }
  }

  async save(album: MemoryAlbum, expectedUpdatedAt?: string): Promise<void> {
    const parsed = memoryAlbumSchema.parse(album);
    const index = this.#store.albums.findIndex((item) => item.id === parsed.id);
    assertUnchanged(this.#store.albums[index], expectedUpdatedAt);
    if (index >= 0) this.#store.albums[index] = structuredClone(parsed);
    else this.#store.albums.push(structuredClone(parsed));
    await this.#queueFlush();
  }

  async delete(id: string): Promise<boolean> {
    const index = this.#store.albums.findIndex((item) => item.id === id);
    if (index < 0) return false;
    this.#store.albums.splice(index, 1);
    await this.#queueFlush();
    return true;
  }

  async findById(id: string): Promise<MemoryAlbum | null> {
    const album = this.#store.albums.find((item) => item.id === id);
    return album ? structuredClone(album) : null;
  }

  async list(): Promise<AlbumSummary[]> {
    return [...this.#store.albums]
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .map(toSummary);
  }

  async #queueFlush(): Promise<void> {
    const write = this.#writeQueue.then(() => this.#flush());
    this.#writeQueue = write.catch(() => undefined);
    await write;
  }

  async #flush(): Promise<void> {
    const temporaryPath = `${this.filePath}.tmp`;
    await writeFile(temporaryPath, JSON.stringify(this.#store, null, 2), { encoding: 'utf8', mode: 0o600 });
    await rename(temporaryPath, this.filePath);
  }
}
