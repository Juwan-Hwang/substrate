import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const sdk = vi.hoisted(() => ({
  streamText: vi.fn(),
  generateText: vi.fn(),
  generateObject: vi.fn(),
}));

vi.mock('ai', () => sdk);

import { generateObject, generateText, resolveModel, streamText } from '../actions';
import type { AI, ProviderType } from '../config';
import type { LangfuseClient, TraceContext } from '../langfuse';

function makeAI(providers: Record<string, unknown>, defaultProvider = 'openai'): AI {
  return {
    config: { defaultProvider },
    providers: new Map(Object.entries(providers)),
  } as unknown as AI;
}

function makeLangfuse() {
  const traces: TraceContext[] = [];
  const client: LangfuseClient = {
    trace: vi.fn((ctx: TraceContext) => {
      traces.push(ctx);
    }),
    flush: vi.fn(async () => {}),
    shutdown: vi.fn(async () => {}),
  };
  return { client, traces };
}

const callable = (id: string) => ({ modelId: id, kind: 'fn' });

beforeEach(() => {
  sdk.streamText.mockReset();
  sdk.generateText.mockReset();
  sdk.generateObject.mockReset();
});

describe('resolveModel', () => {
  it('uses provider:model syntax when the prefix is a configured provider', () => {
    const ai = makeAI({ openai: callable, anthropic: (id: string) => `anthropic/${id}` });
    expect(resolveModel(ai, 'anthropic:claude-x')).toBe('anthropic/claude-x');
  });

  it('keeps colons in the model id when the prefix is unknown or the provider is overridden', () => {
    const ai = makeAI({ openai: callable, anthropic: (id: string) => `anthropic/${id}` });
    expect(resolveModel(ai, 'ft:gpt-4o:org')).toEqual({ modelId: 'ft:gpt-4o:org', kind: 'fn' });
    expect(resolveModel(ai, 'anthropic:claude-x', 'openai' as ProviderType)).toEqual({
      modelId: 'anthropic:claude-x',
      kind: 'fn',
    });
  });

  it('supports languageModel(), chat() and model() factories, else returns the instance', () => {
    const lm = { languageModel: (id: string) => `lm:${id}` };
    const chat = { chat: (id: string) => `chat:${id}` };
    const model = { model: (id: string) => `model:${id}` };
    const plain = { anything: true };
    const ai = makeAI({ openai: lm, anthropic: chat, google: model, 'workers-ai': plain });
    expect(resolveModel(ai, 'x')).toBe('lm:x');
    expect(resolveModel(ai, 'anthropic:y')).toBe('chat:y');
    expect(resolveModel(ai, 'z', 'google' as ProviderType)).toBe('model:z');
    expect(resolveModel(ai, 'w', 'workers-ai' as ProviderType)).toBe(plain);
  });

  it('throws for unconfigured providers', () => {
    expect(() => resolveModel(makeAI({}), 'gpt')).toThrow('Provider "openai" not configured');
  });
});

describe('generateText', () => {
  it('maps options to the SDK and traces the result with token usage', async () => {
    sdk.generateText.mockResolvedValue({ text: 'hi', usage: { inputTokens: 3, outputTokens: 5 } });
    const { client, traces } = makeLangfuse();
    const ai = makeAI({ openai: callable });
    const result = await generateText(
      ai,
      { model: 'gpt', system: 'sys', prompt: 'p', maxTokens: 10, temperature: 0.2, seed: 7 },
      client,
    );
    expect(result.text).toBe('hi');
    const call = sdk.generateText.mock.calls[0]?.[0];
    expect(call).toMatchObject({
      model: { modelId: 'gpt' },
      system: 'sys',
      prompt: 'p',
      maxOutputTokens: 10,
      temperature: 0.2,
      seed: 7,
    });
    expect(call.messages).toBeUndefined();
    expect(traces[0]).toMatchObject({
      name: 'generateText',
      model: 'gpt',
      input: { system: 'sys', prompt: 'p' },
      output: 'hi',
      tokens: { prompt: 3, completion: 5 },
    });
    expect(traces[0]?.traceId).not.toBe(traces[0]?.generationId);
  });

  it('sends messages instead of a prompt and defaults missing usage to zero', async () => {
    sdk.generateText.mockResolvedValue({ text: 'ok' });
    const { client, traces } = makeLangfuse();
    const messages = [{ role: 'user' as const, content: 'q' }];
    await generateText(makeAI({ openai: callable }), { model: 'gpt', messages }, client);
    expect(sdk.generateText.mock.calls[0]?.[0]).toMatchObject({ messages });
    expect(sdk.generateText.mock.calls[0]?.[0].prompt).toBeUndefined();
    expect(traces[0]?.input).toBe(messages);
    expect(traces[0]?.tokens).toEqual({ prompt: 0, completion: 0 });
  });

  it('defaults an absent prompt to an empty string and skips tracing without a client', async () => {
    sdk.generateText.mockResolvedValue({ text: '' });
    await generateText(makeAI({ openai: callable }), { model: 'gpt' });
    expect(sdk.generateText.mock.calls[0]?.[0].prompt).toBe('');
  });
});

describe('generateObject', () => {
  const schema = z.object({ a: z.number() });

  it('passes the schema through and traces the object', async () => {
    sdk.generateObject.mockResolvedValue({ object: { a: 1 }, usage: { inputTokens: 2 } });
    const { client, traces } = makeLangfuse();
    const res = await generateObject(
      makeAI({ openai: callable }),
      { model: 'gpt', prompt: 'p', schema, schemaName: 'A' },
      client,
    );
    expect(res.object).toEqual({ a: 1 });
    expect(sdk.generateObject.mock.calls[0]?.[0]).toMatchObject({ schema, schemaName: 'A' });
    expect(traces[0]).toMatchObject({
      name: 'generateObject',
      output: { a: 1 },
      tokens: { prompt: 2, completion: 0 },
    });
  });

  it('omits tokens when usage is missing and supports messages', async () => {
    sdk.generateObject.mockResolvedValue({ object: null });
    const { client, traces } = makeLangfuse();
    const messages = [{ role: 'user' as const, content: 'q' }];
    await generateObject(makeAI({ openai: callable }), { model: 'gpt', messages, schema }, client);
    expect(traces[0]?.tokens).toBeUndefined();
    expect(traces[0]?.input).toBe(messages);
    await generateObject(makeAI({ openai: callable }), { model: 'gpt', schema });
    expect(sdk.generateObject.mock.calls[1]?.[0].prompt).toBe('');
  });
});

describe('streamText', () => {
  it('returns the SDK result untouched without a tracing client', () => {
    const stream = { text: Promise.resolve('x') };
    sdk.streamText.mockReturnValue(stream);
    expect(streamText(makeAI({ openai: callable }), { model: 'gpt', prompt: 'p' })).toBe(stream);
    expect(sdk.streamText.mock.calls[0]?.[0]).toMatchObject({ prompt: 'p' });
  });

  it('records a start trace and a completion trace with legacy token names', async () => {
    sdk.streamText.mockReturnValue({
      text: Promise.resolve('streamed'),
      usage: Promise.resolve({ promptTokens: 4, completionTokens: 6 }),
    });
    const { client, traces } = makeLangfuse();
    const messages = [{ role: 'user' as const, content: 'q' }];
    streamText(makeAI({ openai: callable }), { model: 'gpt', messages, topK: 3 }, client);
    expect(sdk.streamText.mock.calls[0]?.[0]).toMatchObject({ messages, topK: 3 });
    expect(traces).toHaveLength(1);
    expect(traces[0]?.output).toBeUndefined();
    await vi.waitFor(() => expect(traces).toHaveLength(2));
    expect(traces[1]).toMatchObject({
      traceId: traces[0]?.traceId,
      output: 'streamed',
      input: messages,
      tokens: { prompt: 4, completion: 6 },
    });
    expect(traces[1]?.endTime).toBeTypeOf('number');
  });

  it('records stream errors as the output and tolerates failed usage', async () => {
    const failure = new Error('stream broke');
    const text = Promise.reject(failure);
    const usage = Promise.reject(new Error('no usage'));
    sdk.streamText.mockReturnValue({ text, usage });
    const { client, traces } = makeLangfuse();
    streamText(makeAI({ openai: callable }), { model: 'gpt', prompt: 'p' }, client);
    await vi.waitFor(() => expect(traces).toHaveLength(2));
    expect(traces[1]?.output).toBe(failure);
    expect(traces[1]?.tokens).toBeUndefined();
  });

  it('prefers inputTokens/outputTokens and only traces once when there are no promises', async () => {
    sdk.streamText.mockReturnValueOnce({
      text: Promise.resolve('a'),
      usage: Promise.resolve({ inputTokens: 1, outputTokens: 2 }),
    });
    const { client, traces } = makeLangfuse();
    streamText(makeAI({ openai: callable }), { model: 'gpt' }, client);
    await vi.waitFor(() => expect(traces).toHaveLength(2));
    expect(traces[1]?.tokens).toEqual({ prompt: 1, completion: 2 });
    expect(sdk.streamText.mock.calls[0]?.[0].prompt).toBe('');

    sdk.streamText.mockReturnValueOnce({ text: 'not a promise' });
    streamText(makeAI({ openai: callable }), { model: 'gpt' }, client);
    sdk.streamText.mockReturnValueOnce(undefined);
    streamText(makeAI({ openai: callable }), { model: 'gpt' }, client);
    await new Promise((r) => setTimeout(r, 0));
    expect(traces).toHaveLength(4);
  });

  it('defaults missing usage fields to zero', async () => {
    sdk.streamText.mockReturnValue({ text: Promise.resolve('a'), usage: Promise.resolve({}) });
    const { client, traces } = makeLangfuse();
    streamText(makeAI({ openai: callable }), { model: 'gpt' }, client);
    await vi.waitFor(() => expect(traces).toHaveLength(2));
    expect(traces[1]?.tokens).toEqual({ prompt: 0, completion: 0 });
  });
});
