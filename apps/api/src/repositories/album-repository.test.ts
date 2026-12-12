import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { demoAlbum } from '@elsewhere/contracts';
import { AlbumConflictError, FileAlbumRepository, InMemoryAlbumRepository } from './album-repository.js';

let directory: string | undefined;

afterEach(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
  directory = undefined;
});

describe('album repositories', () => {
  it.each([
    ['in memory', async () => new InMemoryAlbumRepository([demoAlbum])],
    [
      'file',
      async () => {
        directory = await mkdtemp(path.join(os.tmpdir(), 'elsewhere-store-'));
        const repository = new FileAlbumRepository(path.join(directory, 'albums.json'), [demoAlbum]);
        await repository.initialize();
        return repository;
      },
    ],
  ])('%s: refuses a save based on an album that changed since it was read', async (_name, create) => {
    const repository = await create();
    const first = (await repository.findById(demoAlbum.id))!;
    const second = (await repository.findById(demoAlbum.id))!;

    await repository.save({ ...first, title: 'First', updatedAt: '2026-11-19T10:00:00.000Z' }, first.updatedAt);
    await expect(repository.save({ ...second, title: 'Second' }, second.updatedAt)).rejects.toBeInstanceOf(AlbumConflictError);
    expect((await repository.findById(demoAlbum.id))?.title).toBe('First');
  });
});

describe('FileAlbumRepository', () => {
  it('keeps an album deleted after reloading the store', async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'elsewhere-store-'));
    const filePath = path.join(directory, 'albums.json');
    const repository = new FileAlbumRepository(filePath, [demoAlbum]);
    await repository.initialize();

    expect(await repository.delete(demoAlbum.id)).toBe(true);
    expect(await repository.delete(demoAlbum.id)).toBe(false);

    const reloaded = new FileAlbumRepository(filePath, [demoAlbum]);
    await reloaded.initialize();
    expect(await reloaded.list()).toEqual([]);
  });

  it('keeps saving after a failed write', async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'elsewhere-store-'));
    const storeDirectory = path.join(directory, 'data');
    const filePath = path.join(storeDirectory, 'albums.json');
    const repository = new FileAlbumRepository(filePath, [demoAlbum]);
    await repository.initialize();

    await rm(storeDirectory, { recursive: true });
    await expect(repository.save({ ...demoAlbum, title: 'Lost write' })).rejects.toThrow();

    await mkdir(storeDirectory);
    await repository.save({ ...demoAlbum, title: 'Recovered write' });
    const stored = JSON.parse(await readFile(filePath, 'utf8'));
    expect(stored.albums[0].title).toBe('Recovered write');
  });
});
