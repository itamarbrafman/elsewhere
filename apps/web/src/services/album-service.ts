import {
  addMemoriesInputSchema,
  addMemoryInputSchema,
  albumSummarySchema,
  answerDirectorNoteInputSchema,
  answerNotQuiteInputSchema,
  createAlbumInputSchema,
  draftMemoriesInputSchema,
  editDirectorAnswerInputSchema,
  generateScreenplayInputSchema,
  memoryAlbumSchema,
  memoryDraftsSchema,
  photoUploadSchema,
  recentMemoriesSchema,
  reorderMemoriesInputSchema,
  reviewScreenplayLineInputSchema,
  updateMemoryInputSchema,
  updateNotebookPersonInputSchema,
  type AddMemoriesInput,
  type AddMemoryInput,
  type AlbumSummary,
  type AnswerDirectorNoteInput,
  type AnswerNotQuiteInput,
  type CreateAlbumInput,
  type EditDirectorAnswerInput,
  type GenerateScreenplayInput,
  type MemoryAlbum,
  type MemoryDrafts,
  type RecentMemory,
  type ReorderMemoriesInput,
  type ReviewScreenplayLineInput,
  type UpdateMemoryInput,
  type UpdateNotebookPersonInput,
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
      headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    });
  } catch {
    throw new Error('The Elsewhere studio API is not running. Start the project with pnpm dev, then try again.');
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new ApiError(payload?.message ?? 'The studio could not save this cut. Please try again.', response.status);
  }
  return parse(response.status === 204 ? undefined : await response.json());
}

export async function listAlbums(): Promise<AlbumSummary[]> {
  return jsonRequest('/albums', { method: 'GET' }, (value) => albumSummarySchema.array().parse(value));
}

export async function listRecentMemories(): Promise<RecentMemory[]> {
  return jsonRequest('/memories/recent', { method: 'GET' }, (value) => recentMemoriesSchema.parse(value));
}

export async function getAlbum(albumId: string): Promise<MemoryAlbum> {
  return jsonRequest(`/albums/${albumId}`, { method: 'GET' }, (value) => memoryAlbumSchema.parse(value));
}

export async function deleteAlbum(albumId: string): Promise<void> {
  return jsonRequest(`/albums/${albumId}`, { method: 'DELETE' }, () => undefined);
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

export async function deleteMemory(albumId: string, memoryId: string, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/memories/${memoryId}`,
    { headers: basedOn(expectedRevision), method: 'DELETE' },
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

export async function editDirectorAnswer(albumId: string, noteId: string, input: EditDirectorAnswerInput, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/director-notes/${noteId}/answer`,
    { headers: basedOn(expectedRevision), method: 'PATCH', body: JSON.stringify(editDirectorAnswerInputSchema.parse(input)) },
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

export async function addMemories(albumId: string, input: AddMemoriesInput, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/memories/batch`,
    { headers: basedOn(expectedRevision), method: 'POST', body: JSON.stringify(addMemoriesInputSchema.parse(input)) },
    (value) => memoryAlbumSchema.parse(value),
  );
}

export async function draftMemories(text: string): Promise<MemoryDrafts> {
  return jsonRequest(
    '/memory-drafts',
    { method: 'POST', body: JSON.stringify(draftMemoriesInputSchema.parse({ text })) },
    (value) => memoryDraftsSchema.parse(value),
  );
}

export async function reviewScreenplayLine(albumId: string, input: ReviewScreenplayLineInput, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `/albums/${albumId}/screenplay/lines`,
    { headers: basedOn(expectedRevision), method: 'POST', body: JSON.stringify(reviewScreenplayLineInputSchema.parse(input)) },
    (value) => memoryAlbumSchema.parse(value),
  );
}

export async function uploadPhoto(photo: Blob): Promise<string> {
  const { photoId } = await jsonRequest('/photos', { method: 'POST', headers: { 'Content-Type': photo.type }, body: photo }, (value) =>
    photoUploadSchema.parse(value),
  );
  return photoId;
}

export function photoUrl(photoId: string): string {
  return `${apiBase}/photos/${encodeURIComponent(photoId)}`;
}

function memoryPath(albumId: string, memoryId: string): string {
  return `/albums/${albumId}/memories/${memoryId}`;
}

async function memoryAction(albumId: string, memoryId: string, action: string, expectedRevision: number, body?: unknown): Promise<MemoryAlbum> {
  return jsonRequest(
    `${memoryPath(albumId, memoryId)}${action}`,
    { headers: basedOn(expectedRevision), method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    (value) => memoryAlbumSchema.parse(value),
  );
}

export async function askNextQuestion(albumId: string, memoryId: string, expectedRevision: number): Promise<MemoryAlbum> {
  return memoryAction(albumId, memoryId, '/director/next', expectedRevision);
}

export async function buildNotebook(albumId: string, memoryId: string, expectedRevision: number): Promise<MemoryAlbum> {
  return memoryAction(albumId, memoryId, '/notebook', expectedRevision);
}

export async function tellStory(albumId: string, memoryId: string, expectedRevision: number): Promise<MemoryAlbum> {
  return memoryAction(albumId, memoryId, '/notebook/story', expectedRevision);
}

export type NotebookLineAction = 'not-quite' | 'remove' | 'true';

export async function reviewNotebookLine(
  albumId: string,
  memoryId: string,
  lineId: string,
  action: NotebookLineAction,
  expectedRevision: number,
): Promise<MemoryAlbum> {
  return memoryAction(albumId, memoryId, `/notebook/lines/${encodeURIComponent(lineId)}/${action}`, expectedRevision);
}

export async function answerNotQuite(
  albumId: string,
  memoryId: string,
  lineId: string,
  input: AnswerNotQuiteInput,
  expectedRevision: number,
): Promise<MemoryAlbum> {
  return memoryAction(albumId, memoryId, `/notebook/lines/${encodeURIComponent(lineId)}/not-quite/answer`, expectedRevision, answerNotQuiteInputSchema.parse(input));
}

export async function updateNotebookPerson(albumId: string, memoryId: string, input: UpdateNotebookPersonInput, expectedRevision: number): Promise<MemoryAlbum> {
  return jsonRequest(
    `${memoryPath(albumId, memoryId)}/notebook/people`,
    { headers: basedOn(expectedRevision), method: 'PATCH', body: JSON.stringify(updateNotebookPersonInputSchema.parse(input)) },
    (value) => memoryAlbumSchema.parse(value),
  );
}
