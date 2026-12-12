import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
} as const;

export type PhotoContentType = keyof typeof EXTENSIONS;
export const PHOTO_CONTENT_TYPES = Object.keys(EXTENSIONS) as PhotoContentType[];
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

const CONTENT_TYPES = Object.fromEntries(Object.entries(EXTENSIONS).map(([type, extension]) => [extension, type])) as Record<
  string,
  PhotoContentType
>;
const PHOTO_ID = /^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/;

/** Photos stay on this machine next to the album store. Models never receive them. */
export class PhotoStore {
  constructor(private readonly directory: string) {}

  async save(data: Buffer, contentType: PhotoContentType): Promise<string> {
    const photoId = `${randomUUID()}.${EXTENSIONS[contentType]}`;
    await mkdir(this.directory, { recursive: true });
    await writeFile(path.join(this.directory, photoId), data, { mode: 0o600 });
    return photoId;
  }

  async read(photoId: string): Promise<{ data: Buffer; contentType: PhotoContentType } | null> {
    if (!PHOTO_ID.test(photoId)) return null;
    try {
      const data = await readFile(path.join(this.directory, photoId));
      return { data, contentType: CONTENT_TYPES[photoId.split('.').pop()!]! };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }
}
