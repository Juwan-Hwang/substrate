import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const spans: Array<{
    name: string;
    options: { attributes: Record<string, unknown>; startTime?: number };
    setStatus: ReturnType<typeof vi.fn>;
    end: ReturnType<typeof vi.fn>;
  }> = [];
  const generation = vi.fn();
  const lfTrace = vi.fn(() => ({ generation }));
  const ctor = vi.fn();
  return { spans, generation, lfTrace, ctor, activeSpan: null as unknown };
});

vi.mock('@opentelemetry/api', () => ({
  SpanStatusCode: { UNSET: 0, OK: 1, ERROR: 2 },
  trace: {
    getTracer: () => ({
      startSpan: (name: string, options: { attributes: Record<string, unknown> }) => {
        const span = { name, options, setStatus: vi.fn(), end: vi.fn() };
        h.spans.push(span);
        return span;
      },
    }),
    setSpan: (_ctx: unknown, span: unknown) => ({ span }),
  },
  context: {
    active: () => ({}),
    with: (ctx: { span: unknown }, fn: () => unknown) => {
      h.activeSpan = ctx.span;
      return fn();
    },
  },
}));

vi.mock('langfuse', () => ({
  Langfuse: class {
    constructor(opts: unknown) {
      h.ctor(opts);
    }
    trace = h.lfTrace;
    flushAsync = vi.fn(async () => 'flushed');
    shutdownAsync = vi.fn(async () => 'shut');
  },
}));

import { createLangfuse, type LangfuseClient, traceGeneration } from '../langfuse';

beforeEach(() => {
  h.spans.length = 0;
  h.generation.mockClear();
  h.lfTrace.mockClear();
  h.ctor.mockClear();
});

describe('createLangfuse', () => {
  it('applies cloud defaults and forwards flush/shutdown', async () => {
    const client = createLangfuse({ publicKey: 'pk', secretKey: 'sk' });
    expect(h.ctor).toHaveBeenCalledWith({
      publicKey: 'pk',
      secretKey: 'sk',
      baseUrl: 'https://cloud.langfuse.com',
      flushAt: 1,
    });
    await expect(client.flush()).resolves.toBe('flushed');
    await expect(client.shutdown()).resolves.toBe('shut');
    createLangfuse({ publicKey: 'pk', secretKey: 'sk', baseURL: 'https://lf.local', flushAt: 5 });
    expect(h.ctor).toHaveBeenLastCalledWith(
      expect.objectContaining({ baseUrl: 'https://lf.local', flushAt: 5 }),
    );
  });

  it('records a Langfuse generation and a matching gen_ai OTel span', () => {
    const client = createLangfuse({ publicKey: 'pk', secretKey: 'sk' });
    client.trace({
      traceId: 't1',
      generationId: 'g1',
      name: 'chat',
      model: 'openai/gpt-4o',
      input: 'in',
      output: 'out',
      metadata: { user: 'u' },
      startTime: 1000,
      endTime: 2000,
      tokens: { prompt: 3, completion: 4 },
    });
    expect(h.lfTrace).toHaveBeenCalledWith({ id: 't1', name: 'chat', metadata: { user: 'u' } });
    expect(h.generation).toHaveBeenCalledWith({
      id: 'g1',
      name: 'chat',
      model: 'openai/gpt-4o',
      input: 'in',
      output: 'out',
      startTime: new Date(1000),
      endTime: new Date(2000),
      usage: { promptTokens: 3, completionTokens: 4 },
    });
    const span = h.spans[0];
    expect(span?.options.attributes).toEqual({
      'gen_ai.system': 'openai',
      'gen_ai.request.model': 'openai/gpt-4o',
      'langfuse.trace.id': 't1',
      'langfuse.generation.id': 'g1',
      'gen_ai.usage.input_tokens': 3,
      'gen_ai.usage.output_tokens': 4,
      user: 'u',
    });
    expect(span?.setStatus).toHaveBeenCalledWith({ code: 1 });
    expect(span?.end).toHaveBeenCalledWith(2000);
  });

  it('marks the span as an error when the output is an Error and omits optional fields', () => {
    const client = createLangfuse({ publicKey: 'pk', secretKey: 'sk' });
    client.trace({
      traceId: 't',
      generationId: 'g',
      name: 'n',
      model: 'gpt',
      input: null,
      output: new Error('bad'),
    });
    expect(h.generation.mock.calls[0]?.[0]).toMatchObject({
      startTime: undefined,
      endTime: undefined,
      usage: undefined,
    });
    expect(h.spans[0]?.options.attributes).not.toHaveProperty('gen_ai.usage.input_tokens');
    expect(h.spans[0]?.setStatus).toHaveBeenCalledWith({ code: 2, message: 'bad' });
  });
});

describe('traceGeneration', () => {
  function fakeClient() {
    const trace = vi.fn();
    const client: LangfuseClient = { trace, flush: vi.fn(), shutdown: vi.fn() };
    return { client, trace };
  }

  it('runs fn inside the span context and reports output to Langfuse', async () => {
    const { client, trace } = fakeClient();
    const wrapped = traceGeneration(client, 'summarise', 'anthropic/claude', async (input) => {
      expect(h.activeSpan).toBe(h.spans[0]);
      return `summary of ${input}`;
    });
    await expect(wrapped('doc')).resolves.toBe('summary of doc');
    expect(h.spans[0]?.name).toBe('summarise (ai.generation)');
    expect(h.spans[0]?.options.attributes['gen_ai.system']).toBe('anthropic');
    expect(h.spans[0]?.end).toHaveBeenCalled();
    expect(h.spans[0]?.setStatus).not.toHaveBeenCalled();
    const ctx = trace.mock.calls[0]?.[0];
    expect(ctx).toMatchObject({
      name: 'summarise',
      model: 'anthropic/claude',
      input: 'doc',
      output: 'summary of doc',
    });
    expect(ctx.metadata).toBeUndefined();
    expect(ctx.traceId).toBe(h.spans[0]?.options.attributes['langfuse.trace.id']);
  });

  it('records failures on the span and in Langfuse metadata, then rethrows', async () => {
    const { client, trace } = fakeClient();
    const wrapped = traceGeneration(client, 'gen', 'gpt', async () => {
      throw new Error('rate limited');
    });
    await expect(wrapped('x')).rejects.toThrow('rate limited');
    expect(h.spans[0]?.setStatus).toHaveBeenCalledWith({ code: 2, message: 'rate limited' });
    const ctx = trace.mock.calls[0]?.[0];
    expect(ctx).not.toHaveProperty('output');
    expect(ctx.metadata).toEqual({ error: 'rate limited' });
  });
});
