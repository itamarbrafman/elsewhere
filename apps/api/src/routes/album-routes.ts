import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  addMemoriesInputSchema,
  addMemoryInputSchema,
  aiProviderStatusSchema,
  answerDirectorNoteInputSchema,
  answerNotQuiteInputSchema,
  createAlbumInputSchema,
  editDirectorAnswerInputSchema,
  draftMemoriesInputSchema,
  generateScreenplayInputSchema,
  reorderMemoriesInputSchema,
  reviewScreenplayLineInputSchema,
  updateMemoryInputSchema,
  updateNotebookPersonInputSchema,
} from '@elsewhere/contracts';
import { getAiProviderStatus } from '../agents/run-structured-agent.js';
import type { AlbumRepository } from '../repositories/album-repository.js';
import { PHOTO_CONTENT_TYPES, type PhotoContentType, type PhotoStore } from '../repositories/photo-store.js';
import { MemoryDraftService } from '../services/memory-draft-service.js';
import { AlbumService, NarrativeStudioError } from '../services/album-service.js';
import { NarrativeDirectorService } from '../services/director-service.js';
import { MemoryDirectorService } from '../services/memory-director-service.js';
import { NotebookService } from '../services/notebook-service.js';
import { AlbumScreenplayService } from '../services/screenplay-service.js';
import { StoryService } from '../services/story-service.js';

function invalidBody(message: string, issues: unknown) {
  return { message, issues };
}

// Clients send the album revision they are looking at as `If-Match: "<revision>"` so stale views cannot overwrite newer changes.
function expectedRevision(request: FastifyRequest): number | undefined {
  const header = request.headers['if-match'];
  if (header === undefined) return undefined;
  const revision = Number(String(header).replace(/^W\//, '').replaceAll('"', ''));
  if (!Number.isInteger(revision) || revision < 1) throw new NarrativeStudioError('The If-Match header must be an album revision.', 400);
  return revision;
}

export async function albumRoutes(app: FastifyInstance, options: { albums: AlbumRepository; photos: PhotoStore }) {
  const albums = new AlbumService(options.albums);
  const director = new NarrativeDirectorService(options.albums);
  const screenplays = new AlbumScreenplayService(options.albums);
  const drafts = new MemoryDraftService();
  const memoryDirector = new MemoryDirectorService(options.albums);
  const notebooks = new NotebookService(options.albums);
  const stories = new StoryService(options.albums);

  // The director's private subtext steers generation on the server and is never sent to the browser.
  app.addHook('preSerialization', async (_request, _reply, payload) => {
    if (payload && typeof payload === 'object' && 'directorPrivate' in payload) {
      const visible: Record<string, unknown> = { ...payload };
      delete visible.directorPrivate;
      return visible;
    }
    return payload;
  });

  app.post('/photos', async (request, reply) => {
    const contentType = request.headers['content-type']?.split(';')[0]?.trim() as PhotoContentType | undefined;
    if (!contentType || !PHOTO_CONTENT_TYPES.includes(contentType) || !Buffer.isBuffer(request.body) || !request.body.length) {
      return reply.status(415).send({ message: 'Upload a JPEG, PNG, WebP, or GIF photo.' });
    }
    return reply.status(201).send({ photoId: await options.photos.save(request.body, contentType) });
  });

  app.get<{ Params: { photoId: string } }>('/photos/:photoId', async (request, reply) => {
    const photo = await options.photos.read(request.params.photoId);
    if (!photo) return reply.status(404).send({ message: 'Photo not found.' });
    return reply.type(photo.contentType).header('Cache-Control', 'private, max-age=31536000, immutable').send(photo.data);
  });

  app.post('/memory-drafts', async (request, reply) => {
    const parsed = draftMemoriesInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(invalidBody('Write or say a little more first.', parsed.error.issues));
    return drafts.draft(parsed.data.text);
  });

  app.get('/ai/status', async () => aiProviderStatusSchema.parse(await getAiProviderStatus()));

  app.get('/albums', async () => options.albums.list());

  app.get('/memories/recent', async () => albums.recentMemories());

  app.post('/albums', async (request, reply) => {
    const parsed = createAlbumInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(invalidBody('Give the album a title and a central theme.', parsed.error.issues));
    return reply.status(201).send(await albums.create(parsed.data));
  });

  app.get<{ Params: { albumId: string } }>('/albums/:albumId', async (request) => albums.get(request.params.albumId));

  app.delete<{ Params: { albumId: string } }>('/albums/:albumId', async (request, reply) => {
    await albums.delete(request.params.albumId);
    return reply.status(204).send();
  });

  app.post<{ Params: { albumId: string } }>('/albums/:albumId/memories', async (request, reply) => {
    const parsed = addMemoryInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(invalidBody('Give this memory enough detail to stage as a scene.', parsed.error.issues));
    return reply.status(201).send(await albums.addMemory(request.params.albumId, parsed.data, expectedRevision(request)));
  });

  app.post<{ Params: { albumId: string } }>('/albums/:albumId/memories/batch', async (request, reply) => {
    const parsed = addMemoriesInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(invalidBody('Some of these memories are incomplete.', parsed.error.issues));
    return reply.status(201).send(await albums.addMemories(request.params.albumId, parsed.data, expectedRevision(request)));
  });

  app.patch<{ Params: { albumId: string; memoryId: string } }>(
    '/albums/:albumId/memories/:memoryId',
    async (request, reply) => {
      const parsed = updateMemoryInputSchema.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send(invalidBody('That memory revision is incomplete.', parsed.error.issues));
      return albums.updateMemory(request.params.albumId, request.params.memoryId, parsed.data, expectedRevision(request));
    },
  );

  app.delete<{ Params: { albumId: string; memoryId: string } }>('/albums/:albumId/memories/:memoryId', async (request) =>
    albums.deleteMemory(request.params.albumId, request.params.memoryId, expectedRevision(request)),
  );

  app.post<{ Params: { albumId: string } }>('/albums/:albumId/memories/reorder', async (request, reply) => {
    const parsed = reorderMemoriesInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(invalidBody('The new timeline order is invalid.', parsed.error.issues));
    return albums.reorder(request.params.albumId, parsed.data, expectedRevision(request));
  });

  app.post<{ Params: { albumId: string } }>('/albums/:albumId/direct', async (request) => director.direct(request.params.albumId, expectedRevision(request)));

  app.post<{ Params: { albumId: string; noteId: string } }>(
    '/albums/:albumId/director-notes/:noteId/answer',
    async (request, reply) => {
      const parsed = answerDirectorNoteInputSchema.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send(invalidBody('Give the director a little more context.', parsed.error.issues));
      return albums.answerDirectorNote(request.params.albumId, request.params.noteId, parsed.data, expectedRevision(request));
    },
  );

  app.patch<{ Params: { albumId: string; noteId: string } }>(
    '/albums/:albumId/director-notes/:noteId/answer',
    async (request, reply) => {
      const parsed = editDirectorAnswerInputSchema.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send(invalidBody('An answer can be from 2 to 2,000 characters long.', parsed.error.issues));
      return albums.editDirectorAnswer(request.params.albumId, request.params.noteId, parsed.data, expectedRevision(request));
    },
  );

  app.post<{ Params: { albumId: string; noteId: string } }>(
    '/albums/:albumId/director-notes/:noteId/dismiss',
    async (request) => albums.dismissDirectorNote(request.params.albumId, request.params.noteId, expectedRevision(request)),
  );

  app.post<{ Params: { albumId: string } }>('/albums/:albumId/screenplay', async (request, reply) => {
    const parsed = generateScreenplayInputSchema.safeParse(request.body ?? {});
    if (!parsed.success) return reply.status(400).send(invalidBody('The director intention is invalid.', parsed.error.issues));
    return reply.status(201).send(await screenplays.generate(request.params.albumId, parsed.data, expectedRevision(request)));
  });

  app.post<{ Params: { albumId: string } }>('/albums/:albumId/screenplay/lines', async (request, reply) => {
    const parsed = reviewScreenplayLineInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(invalidBody('That line review is incomplete.', parsed.error.issues));
    return screenplays.reviewLine(request.params.albumId, parsed.data, expectedRevision(request));
  });

  type MemoryParams = { Params: { albumId: string; memoryId: string } };
  type LineParams = { Params: { albumId: string; memoryId: string; lineId: string } };
  const memoryUrl = '/albums/:albumId/memories/:memoryId';

  app.post<MemoryParams>(`${memoryUrl}/director/next`, async (request) =>
    memoryDirector.next(request.params.albumId, request.params.memoryId, expectedRevision(request)),
  );

  app.post<MemoryParams>(`${memoryUrl}/notebook`, async (request, reply) =>
    reply.status(201).send(await notebooks.build(request.params.albumId, request.params.memoryId, expectedRevision(request))),
  );

  app.post<LineParams>(`${memoryUrl}/notebook/lines/:lineId/not-quite`, async (request) =>
    notebooks.notQuite(request.params.albumId, request.params.memoryId, request.params.lineId, expectedRevision(request)),
  );

  app.post<LineParams>(`${memoryUrl}/notebook/lines/:lineId/not-quite/answer`, async (request, reply) => {
    const parsed = answerNotQuiteInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(invalidBody('Tell the director a little more.', parsed.error.issues));
    return notebooks.answerNotQuite(request.params.albumId, request.params.memoryId, request.params.lineId, parsed.data, expectedRevision(request));
  });

  app.post<LineParams>(`${memoryUrl}/notebook/lines/:lineId/remove`, async (request) =>
    notebooks.remove(request.params.albumId, request.params.memoryId, request.params.lineId, expectedRevision(request)),
  );

  app.post<LineParams>(`${memoryUrl}/notebook/lines/:lineId/true`, async (request) =>
    notebooks.confirm(request.params.albumId, request.params.memoryId, request.params.lineId, expectedRevision(request)),
  );

  app.patch<MemoryParams>(`${memoryUrl}/notebook/people`, async (request, reply) => {
    const parsed = updateNotebookPersonInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(invalidBody('That name change is incomplete.', parsed.error.issues));
    return notebooks.updatePerson(request.params.albumId, request.params.memoryId, parsed.data, expectedRevision(request));
  });

  app.post<MemoryParams>(`${memoryUrl}/notebook/story`, async (request, reply) =>
    reply.status(201).send(await stories.tell(request.params.albumId, request.params.memoryId, expectedRevision(request))),
  );
}
