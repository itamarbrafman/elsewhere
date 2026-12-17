import { Agent, MaxTurnsExceededError, ModelBehaviorError, run } from '@openai/agents';
import OpenAI from 'openai';
import { z } from 'zod';
import {
  activeAiModel,
  aiProvider,
  env,
  isLocalAi,
  localAiBaseUrl,
  type AiProvider,
} from '../config/env.js';
import type { StructuredAgentDefinition } from './story-agents.js';

type LocalResponseFormat =
  | { type: 'json_object' }
  | {
      type: 'json_schema';
      json_schema: {
        name: string;
        strict: true;
        schema: Record<string, unknown>;
      };
    };

export class AiProviderError extends Error {
  constructor(
    message: string,
    readonly statusCode = 503,
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}

function localClient(): OpenAI {
  if (!isLocalAi || !localAiBaseUrl) throw new AiProviderError('A local AI provider is not configured.');
  return new OpenAI({
    apiKey: env.LOCAL_AI_API_KEY,
    baseURL: localAiBaseUrl,
    timeout: env.LOCAL_AI_TIMEOUT_MS,
    maxRetries: 0,
  });
}

function modelFor(): string {
  if (isLocalAi) return env.LOCAL_AI_MODEL;
  return env.OPENAI_STORY_MODEL;
}

function schemaName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 48) || 'structured_output';
}

function jsonSchemaFor(schema: z.ZodObject): Record<string, unknown> {
  const generated = z.toJSONSchema(schema, { target: 'draft-07', io: 'output', reused: 'inline' });
  const jsonSchema: Record<string, unknown> = { ...generated };
  delete jsonSchema['~standard'];
  return jsonSchema;
}

function responseFormatFor(definition: StructuredAgentDefinition): LocalResponseFormat {
  return {
    type: 'json_schema',
    json_schema: {
      name: schemaName(definition.name),
      strict: true,
      schema: jsonSchemaFor(definition.outputType),
    },
  };
}

function extractJson(content: string): unknown {
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error('The model did not return a JSON object.');
  }
}

function localProviderLabel(provider: AiProvider): string {
  return provider === 'lmstudio' ? 'LM Studio' : 'Ollama';
}

function localFailureMessage(error: unknown): string {
  const label = localProviderLabel(aiProvider);
  const detail = error instanceof Error ? error.message : String(error);
  if (/connect|fetch|socket|refused|unreachable/i.test(detail)) {
    return `${label} is not reachable at ${localAiBaseUrl}. Start its local server, then try again.`;
  }
  if (/model.*not found|does not exist|404/i.test(detail)) {
    return `${label} is running, but model “${env.LOCAL_AI_MODEL}” is unavailable. Download or load that model, then try again.`;
  }
  return `${label} could not generate this story stage: ${detail}`;
}

async function requestLocal(
  definition: StructuredAgentDefinition,
  input: string,
  responseFormat: LocalResponseFormat,
): Promise<string> {
  try {
    const response = await localClient().chat.completions.create({
      model: modelFor(),
      messages: [
        {
          role: 'system',
          content: `${definition.instructions}\n\nReturn only a JSON object that satisfies the supplied response schema. Do not use Markdown.`,
        },
        { role: 'user', content: input },
      ],
      response_format: responseFormat,
      reasoning_effort: 'none',
      temperature: 0.75,
      max_tokens: env.LOCAL_AI_MAX_TOKENS,
      stream: false,
    });
    const content = response.choices[0]?.message.content;
    if (!content) throw new Error('The model returned an empty response.');
    return content;
  } catch (error) {
    throw new AiProviderError(localFailureMessage(error));
  }
}

async function runLocalStructured<Schema extends z.ZodObject>(
  definition: StructuredAgentDefinition<Schema>,
  input: string,
): Promise<z.output<Schema>> {
  const responseFormat = responseFormatFor(definition);
  let content: string;
  try {
    content = await requestLocal(definition, input, responseFormat);
  } catch (error) {
    const detail = error instanceof Error ? error.message : '';
    if (!/response.?format|json.?schema|400/i.test(detail)) throw error;
    content = await requestLocal(definition, input, { type: 'json_object' });
  }

  let parsed: unknown;
  try {
    parsed = extractJson(content);
  } catch {
    parsed = null;
  }
  const firstValidation = definition.outputType.safeParse(parsed);
  if (firstValidation.success) return firstValidation.data;

  const repairPrompt = `${input}\n\nYour previous JSON was invalid. Correct it and return the complete JSON object again.\nValidation issues:\n${z.prettifyError(firstValidation.error)}\nPrevious output:\n${content.slice(0, 12_000)}`;
  const repairedContent = await requestLocal(definition, repairPrompt, responseFormat);
  let repaired: unknown;
  try {
    repaired = extractJson(repairedContent);
  } catch {
    repaired = null;
  }
  const repairedValidation = definition.outputType.safeParse(repaired);
  if (repairedValidation.success) return repairedValidation.data;

  throw new AiProviderError(
    `${localProviderLabel(aiProvider)} returned invalid structured output twice. Try a larger instruction model or increase LOCAL_AI_MAX_TOKENS.`,
    502,
  );
}

export async function runStructuredAgent<Schema extends z.ZodObject>(
  definition: StructuredAgentDefinition<Schema>,
  input: string,
  options: { maxTurns?: number } = {},
): Promise<z.output<Schema>> {
  if (isLocalAi) return runLocalStructured(definition, input);
  if (aiProvider !== 'openai') throw new AiProviderError('AI generation is in demo mode.');

  const agent = new Agent({
    name: definition.name,
    model: modelFor(),
    instructions: definition.instructions,
    outputType: definition.outputType,
  });
  let finalOutput: unknown;
  try {
    finalOutput = (await run(agent, input, { maxTurns: options.maxTurns ?? 3 })).finalOutput;
  } catch (error) {
    throw openAiFailure(definition.name, error);
  }
  if (!finalOutput) throw new AiProviderError(`${definition.name} returned no structured output.`, 502);
  const parsed = definition.outputType.safeParse(finalOutput);
  if (!parsed.success) throw new AiProviderError(`${definition.name} returned output that failed its checks.`, 502);
  return parsed.data;
}

/** Output the model got wrong is a 502, so callers with a fallback can use it; quota, network and auth failures are a 503. */
function openAiFailure(name: string, error: unknown): AiProviderError {
  if (error instanceof AiProviderError) return error;
  if (error instanceof ModelBehaviorError || error instanceof MaxTurnsExceededError || error instanceof z.ZodError) {
    return new AiProviderError(`${name} returned output that failed its checks.`, 502);
  }
  const detail = error instanceof Error ? error.message : String(error);
  return new AiProviderError(`OpenAI could not generate this story stage: ${detail}`);
}

export async function getAiProviderStatus() {
  if (aiProvider === 'demo') {
    return {
      provider: 'demo' as const,
      mode: 'demo' as const,
      model: null,
      ready: true,
      availableModels: [],
      message: 'Demo mode uses the seeded memory album and makes no model calls.',
    };
  }
  if (aiProvider === 'openai') {
    return {
      provider: 'openai' as const,
      mode: 'cloud' as const,
      model: activeAiModel,
      ready: true,
      availableModels: [],
      message: 'OpenAI is configured. Quota is checked when generation begins.',
    };
  }

  const label = localProviderLabel(aiProvider);
  try {
    const page = await localClient().models.list();
    const availableModels = page.data.map((model) => model.id).slice(0, 20);
    const ready = availableModels.includes(env.LOCAL_AI_MODEL);
    return {
      provider: aiProvider,
      mode: 'local' as const,
      model: env.LOCAL_AI_MODEL,
      ready,
      availableModels,
      message: ready
        ? `${label} is ready. Memories and generated story text stay on this computer.`
        : `${label} is reachable, but model “${env.LOCAL_AI_MODEL}” is not available.`,
    };
  } catch (error) {
    return {
      provider: aiProvider,
      mode: 'local' as const,
      model: env.LOCAL_AI_MODEL,
      ready: false,
      availableModels: [],
      message: localFailureMessage(error),
    };
  }
}
