import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const { create, list } = vi.hoisted(() => ({ create: vi.fn(), list: vi.fn() }));

vi.mock('openai', () => ({
  default: class {
    chat = { completions: { create } };
    models = { list };
  },
}));

vi.mock('../config/env.js', () => ({
  env: {
    LOCAL_AI_MODEL: 'test-model',
    LOCAL_AI_API_KEY: 'local-only',
    LOCAL_AI_TIMEOUT_MS: 1_000,
    LOCAL_AI_MAX_TOKENS: 512,
    OPENAI_STORY_MODEL: 'unused',
  },
  aiProvider: 'ollama',
  isAiEnabled: true,
  isLocalAi: true,
  activeAiModel: 'test-model',
  localAiBaseUrl: 'http://127.0.0.1:11434/v1',
}));

const { AiProviderError, getAiProviderStatus, runStructuredAgent } = await import('./run-structured-agent.js');

const definition = {
  name: 'Test Agent',
  modelRole: 'narrative' as const,
  instructions: 'Return a title.',
  outputType: z.object({ title: z.string(), scenes: z.number().int() }),
};

function reply(content: string) {
  return { choices: [{ message: { content } }] };
}

beforeEach(() => {
  create.mockReset();
  list.mockReset();
});

describe('runStructuredAgent with a local provider', () => {
  it('returns valid structured output and requests a strict JSON schema', async () => {
    create.mockResolvedValueOnce(reply('{"title":"Pilot","scenes":2}'));

    await expect(runStructuredAgent(definition, 'input')).resolves.toEqual({ title: 'Pilot', scenes: 2 });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0]).toMatchObject({
      model: 'test-model',
      response_format: { type: 'json_schema', json_schema: { name: 'test_agent', strict: true } },
    });
  });

  it('extracts JSON wrapped in Markdown fences or extra text', async () => {
    create.mockResolvedValueOnce(reply('Here it is:\n```json\n{"title":"Pilot","scenes":1}\n```'));
    await expect(runStructuredAgent(definition, 'input')).resolves.toEqual({ title: 'Pilot', scenes: 1 });
  });

  it('repairs invalid output once using the validation issues', async () => {
    create.mockResolvedValueOnce(reply('{"title":"Pilot"}')).mockResolvedValueOnce(reply('{"title":"Pilot","scenes":3}'));

    await expect(runStructuredAgent(definition, 'input')).resolves.toEqual({ title: 'Pilot', scenes: 3 });
    expect(create).toHaveBeenCalledTimes(2);
    const repairPrompt = create.mock.calls[1]![0].messages[1].content as string;
    expect(repairPrompt).toContain('Your previous JSON was invalid');
    expect(repairPrompt).toContain('scenes');
  });

  it('fails with a 502 when the output is invalid twice', async () => {
    create.mockResolvedValue(reply('not json at all'));

    const error = await runStructuredAgent(definition, 'input').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AiProviderError);
    expect(error).toMatchObject({ statusCode: 502, message: expect.stringContaining('invalid structured output twice') });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('falls back to json_object when the server rejects json_schema', async () => {
    create
      .mockRejectedValueOnce(new Error('400 response_format json_schema is not supported'))
      .mockResolvedValueOnce(reply('{"title":"Pilot","scenes":2}'));

    await expect(runStructuredAgent(definition, 'input')).resolves.toEqual({ title: 'Pilot', scenes: 2 });
    expect(create.mock.calls[1]![0].response_format).toEqual({ type: 'json_object' });
  });

  it('explains when the local server is not reachable', async () => {
    create.mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:11434'));

    await expect(runStructuredAgent(definition, 'input')).rejects.toMatchObject({
      statusCode: 503,
      message: expect.stringContaining('Ollama is not reachable'),
    });
  });
});

describe('getAiProviderStatus with a local provider', () => {
  it('reports ready only when the configured model is installed', async () => {
    list.mockResolvedValueOnce({ data: [{ id: 'other-model' }] });
    await expect(getAiProviderStatus()).resolves.toMatchObject({ ready: false, availableModels: ['other-model'] });

    list.mockResolvedValueOnce({ data: [{ id: 'test-model' }] });
    await expect(getAiProviderStatus()).resolves.toMatchObject({ ready: true, mode: 'local' });
  });
});
