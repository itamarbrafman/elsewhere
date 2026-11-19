import {
  addMemoryInputSchema,
  albumSummarySchema,
  answerDirectorNoteInputSchema,
  createAlbumInputSchema,
  generateScreenplayInputSchema,
  memoryAlbumSchema,
  reorderMemoriesInputSchema,
  updateMemoryInputSchema,
  type AddMemoryInput,
  type AlbumSummary,
  type AnswerDirectorNoteInput,
  type CreateAlbumInput,
  type GenerateScreenplayInput,
  type MemoryAlbum,
  type ReorderMemoriesInput,
  type UpdateMemoryInput,
} from '@elsewhere/contracts';

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '');
const apiBase = configuredApiUrl
  ? `${configuredApiUrl}/v1`
  : process.env.NODE_ENV === 'development'
    ? 'http://localhost:4000/v1'
    : '/api/backend';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// The API refuses a change with 409 when the album moved past the revision the user was looking at.
function basedOn(expectedRevision: number) {
  return { 'If-Match': `"${expectedRevision}"` };
}

async function jsonRequest<T>(path: string, init: RequestInit, parse: (value: unknown) => T): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init.headers },
    });
  } catch {
    throw new Error('The Elsewhere studio API is not running. Start the project with pnpm dev, then try again.');
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new ApiError(payload?.message ?? 'The studio could not save this cut. Please try again.', response.status);
  }
  return parse(await response.json());
}

export async function listAlbums(): Promise<AlbumSummary[]> {
  return jsonRequest('/albums', { method: 'GET' }, (value) => albumSummarySchema.array().parse(value));
}

export async function getAlbum(albumId: string): Promise<MemoryAlbum> {
  return jsonRequest(`/albums/${albumId}`, { method: 'GET' }, (value) => memoryAlbumSchema.parse(value));
}

export async function createAlbum(input: CreateAlbumInput): Promise<MemoryAlbum> {
  return jsonRequest('/albums', { method: 'POST', body: JSON.stringify(createAlbumInputSchema.parse(input)) }, (value) =>
    memoryAlbumSchema.parse(value),
  );
}

export async function addMemory(albumId: string, input: AddMemoryInput, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/memories`,
    { headers: basedOn(expectedRevision), method: 'POST', body: JSON.stringify(addMemoryInputSchema.parse(input)) },
    (value) => memoryAlbumSchema.parse(value),
  );
}

export async function updateMemory(albumId: string, memoryId: string, input: UpdateMemoryInput, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/memories/${memoryId}`,
    { headers: basedOn(expectedRevision), method: 'PATCH', body: JSON.stringify(updateMemoryInputSchema.parse(input)) },
    (value) => memoryAlbumSchema.parse(value),
  );
}

export async function reorderMemories(albumId: string, input: ReorderMemoriesInput, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/memories/reorder`,
    { headers: basedOn(expectedRevision), method: 'POST', body: JSON.stringify(reorderMemoriesInputSchema.parse(input)) },
    (value) => memoryAlbumSchema.parse(value),
  );
}

export async function directAlbum(albumId: string, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/direct`,
    { headers: basedOn(expectedRevision), method: 'POST' },
    (value) => memoryAlbumSchema.parse(value),
  );
}

export async function answerDirectorNote(
  albumId: string,
  noteId: string,
  input: AnswerDirectorNoteInput,
  expectedRevision: number,
): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/director-notes/${noteId}/answer`,
    { headers: basedOn(expectedRevision), method: 'POST', body: JSON.stringify(answerDirectorNoteInputSchema.parse(input)) },
    (value) => memoryAlbumSchema.parse(value),
  );
}

export async function dismissDirectorNote(albumId: string, noteId: string, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/director-notes/${noteId}/dismiss`,
    { headers: basedOn(expectedRevision), method: 'POST' },
    (value) => memoryAlbumSchema.parse(value),
  );
}

export async function generateScreenplay(albumId: string, input: GenerateScreenplayInput, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/screenplay`,
    { headers: basedOn(expectedRevision), method: 'POST', body: JSON.stringify(generateScreenplayInputSchema.parse(input)) },
    (value) => memoryAlbumSchema.parse(value),
  );
}
