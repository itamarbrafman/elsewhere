import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  addMemoryInputSchema,
  aiProviderStatusSchema,
  answerDirectorNoteInputSchema,
  createAlbumInputSchema,
  generateScreenplayInputSchema,
  reorderMemoriesInputSchema,
  updateMemoryInputSchema,
} from '@elsewhere/contracts';
import { getAiProviderStatus } from '../agents/run-structured-agent.js';
import type { AlbumRepository } from '../repositories/album-repository.js';
import { AlbumService, NarrativeStudioError } from '../services/album-service.js';
import { NarrativeDirectorService } from '../services/director-service.js';
import { AlbumScreenplayService } from '../services/screenplay-service.js';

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

export async function albumRoutes(app: FastifyInstance, options: { albums: AlbumRepository }) {
  const albums = new AlbumService(options.albums);
  const director = new NarrativeDirectorService(options.albums);
  const screenplays = new AlbumScreenplayService(options.albums);

  app.get('/ai/status', async () => aiProviderStatusSchema.parse(await getAiProviderStatus()));

  app.get('/albums', async () => options.albums.list());

  app.post('/albums', async (request, reply) => {
    const parsed = createAlbumInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(invalidBody('Give the album a title and a central theme.', parsed.error.issues));
    return reply.status(201).send(await albums.create(parsed.data));
  });

  app.get<{ Params: { albumId: string } }>('/albums/:albumId', async (request) => albums.get(request.params.albumId));

  app.post<{ Params: { albumId: string } }>('/albums/:albumId/memories', async (request, reply) => {
    const parsed = addMemoryInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(invalidBody('Give this memory enough detail to stage as a scene.', parsed.error.issues));
    return reply.status(201).send(await albums.addMemory(request.params.albumId, parsed.data, expectedRevision(request)));
  });

  app.patch<{ Params: { albumId: string; memoryId: string } }>(
    '/albums/:albumId/memories/:memoryId',
    async (request, reply) => {
      const parsed = updateMemoryInputSchema.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send(invalidBody('That memory revision is incomplete.', parsed.error.issues));
      return albums.updateMemory(request.params.albumId, request.params.memoryId, parsed.data, expectedRevision(request));
    },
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

  app.post<{ Params: { albumId: string; noteId: string } }>(
    '/albums/:albumId/director-notes/:noteId/dismiss',
    async (request) => albums.dismissDirectorNote(request.params.albumId, request.params.noteId, expectedRevision(request)),
  );

  app.post<{ Params: { albumId: string } }>('/albums/:albumId/screenplay', async (request, reply) => {
    const parsed = generateScreenplayInputSchema.safeParse(request.body ?? {});
    if (!parsed.success) return reply.status(400).send(invalidBody('The director intention is invalid.', parsed.error.issues));
    return reply.status(201).send(await screenplays.generate(request.params.albumId, parsed.data, expectedRevision(request)));
  });
}
