import path from 'node:path';
import { config } from 'dotenv';
import { z } from 'zod';

const workspaceRoot = path.resolve(import.meta.dirname, '../../../..');

config({ path: path.join(workspaceRoot, '.env'), quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  AI_PROVIDER: z.enum(['auto', 'demo', 'openai', 'ollama', 'lmstudio']).default('auto'),
  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_STORY_MODEL: z.string().default('gpt-5.5'),
  LOCAL_AI_MODEL: z.string().default('gemma4:12b'),
  LOCAL_AI_API_KEY: z.string().default('local-only'),
  OLLAMA_BASE_URL: z.url().default('http://127.0.0.1:11434/v1'),
  LM_STUDIO_BASE_URL: z.url().default('http://127.0.0.1:1234/v1'),
  LOCAL_AI_TIMEOUT_MS: z.coerce.number().int().positive().default(600_000),
  LOCAL_AI_MAX_TOKENS: z.coerce.number().int().positive().default(8_192),
  // Relative paths in .env are written from the repo root, but the API process runs from apps/api.
  ALBUM_STORE_PATH: z
    .string()
    .default('apps/api/data/albums.json')
    .transform((value) => path.resolve(workspaceRoot, value)),
});

export const env = envSchema.parse(process.env);

export type AiProvider = 'demo' | 'openai' | 'ollama' | 'lmstudio';

function resolveAiProvider(): AiProvider {
  if (env.NODE_ENV === 'test') return 'demo';
  if (env.AI_PROVIDER === 'auto') return env.OPENAI_API_KEY ? 'openai' : 'demo';
  if (env.AI_PROVIDER === 'openai' && !env.OPENAI_API_KEY) return 'demo';
  return env.AI_PROVIDER;
}

export const aiProvider = resolveAiProvider();
export const isAiEnabled = aiProvider !== 'demo';
export const isLocalAi = aiProvider === 'ollama' || aiProvider === 'lmstudio';
export const activeAiModel = aiProvider === 'openai' ? env.OPENAI_STORY_MODEL : isLocalAi ? env.LOCAL_AI_MODEL : null;
export const localAiBaseUrl =
  aiProvider === 'ollama' ? env.OLLAMA_BASE_URL : aiProvider === 'lmstudio' ? env.LM_STUDIO_BASE_URL : null;
