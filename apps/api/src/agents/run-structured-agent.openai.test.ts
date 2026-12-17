import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const { run } = vi.hoisted(() => ({ run: vi.fn() }));

vi.mock('@openai/agents', async (original) => ({ ...(await original<typeof import('@openai/agents')>()), run }));
vi.mock('../config/env.js', () => ({
  env: { OPENAI_STORY_MODEL: 'test-model' },
  aiProvider: 'openai',
  isAiEnabled: true,
  isLocalAi: false,
  activeAiModel: 'test-model',
  localAiBaseUrl: null,
}));

const { ModelBehaviorError } = await import('@openai/agents');
const { runStructuredAgent } = await import('./run-structured-agent.js');

const definition = { name: 'Test Agent', modelRole: 'narrative' as const, instructions: 'Return a title.', outputType: z.object({ title: z.string() }) };

beforeEach(() => run.mockReset());

describe('runStructuredAgent with OpenAI', () => {
  it('reports output that failed its checks as a 502, so a caller can fall back', async () => {
    run.mockRejectedValueOnce(new ModelBehaviorError('Invalid output type'));
    await expect(runStructuredAgent(definition, '{}')).rejects.toMatchObject({ name: 'AiProviderError', statusCode: 502 });
  });

  it('reports a provider failure as a 503', async () => {
    run.mockRejectedValueOnce(new Error('429 You exceeded your current quota'));
    await expect(runStructuredAgent(definition, '{}')).rejects.toMatchObject({ name: 'AiProviderError', statusCode: 503 });
  });

  it('returns output that passes its checks', async () => {
    run.mockResolvedValueOnce({ finalOutput: { title: 'The Roof' } });
    await expect(runStructuredAgent(definition, '{}')).resolves.toEqual({ title: 'The Roof' });
  });
});
