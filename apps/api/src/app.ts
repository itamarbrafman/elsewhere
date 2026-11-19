import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { demoAlbum } from '@elsewhere/contracts';
import { activeAiModel, aiProvider, env, isAiEnabled } from './config/env.js';
import { AiProviderError } from './agents/run-structured-agent.js';
import { AlbumConflictError, FileAlbumRepository, type AlbumRepository } from './repositories/album-repository.js';
import { albumRoutes } from './routes/album-routes.js';
import { NarrativeStudioError } from './services/album-service.js';

export async function buildApp(options: { albums?: AlbumRepository } = {}): Promise<FastifyInstance> {
  const logger =
    env.NODE_ENV === 'test'
      ? false
      : env.NODE_ENV === 'development'
        ? { level: 'debug', transport: { target: 'pino-pretty' } }
        : { level: 'info' };
  const app = Fastify({
    logger,
    requestIdHeader: 'x-request-id',
  });

  await app.register(cors, { origin: env.WEB_ORIGIN, methods: ['GET', 'POST', 'PATCH'] });
  await app.register(rateLimit, { max: 60, timeWindow: '1 minute' });

  const albums = options.albums ?? new FileAlbumRepository(env.ALBUM_STORE_PATH, [demoAlbum]);
  await albums.initialize();

  app.get('/health', async () => ({
    status: 'ok',
    ai: isAiEnabled ? 'enabled' : 'demo',
    provider: aiProvider,
    model: activeAiModel,
  }));
  await app.register(albumRoutes, { prefix: '/v1', albums });

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error }, 'request failed');
    if (error instanceof AiProviderError) {
      return reply.status(error.statusCode).send({ message: error.message, provider: aiProvider });
    }
    if (error instanceof AlbumConflictError) {
      return reply.status(409).send({ message: error.message });
    }
    if (error instanceof NarrativeStudioError) {
      return reply.status(error.statusCode).send({ message: error.message });
    }
    return reply.status(500).send({ message: 'The studio lost this cut unexpectedly. Please try again.' });
  });

  return app;
}
