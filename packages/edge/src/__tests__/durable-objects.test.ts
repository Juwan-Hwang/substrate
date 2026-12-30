import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    ctx: unknown;
    env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));

import { ExperimentDO } from '../durable-objects';

type FakeSocket = { send: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> };

const socket = (): FakeSocket => ({ send: vi.fn(), close: vi.fn() });

function makeCtx(sockets: FakeSocket[] = []) {
  const store = new Map<string, unknown>();
  return {
    store,
    acceptWebSocket: vi.fn(),
    getWebSockets: vi.fn(() => sockets),
    storage: {
      get: vi.fn(async (k: string) => store.get(k)),
      put: vi.fn(async (k: string, v: unknown) => {
        store.set(k, v);
      }),
    },
  };
}

function makeDO(ctx: ReturnType<typeof makeCtx>) {
  const Ctor = ExperimentDO as unknown as new (ctx: unknown, env: unknown) => ExperimentDO;
  return new Ctor(ctx, {});
}

const asWs = (s: FakeSocket) => s as unknown as WebSocket;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ExperimentDO.fetch', () => {
  it('rejects WebSocket upgrades without a session token', async () => {
    const res = await makeDO(makeCtx()).fetch(
      new Request('https://do/ws', { headers: { Upgrade: 'websocket' } }),
    );
    expect(res.status).toBe(401);
    expect(await res.text()).toContain('missing session token');
  });

  it('accepts the server end of a WebSocketPair and returns the client end', async () => {
    const client = { side: 'client' };
    const server = { side: 'server' };
    vi.stubGlobal(
      'WebSocketPair',
      class {
        0 = client;
        1 = server;
      },
    );
    // Node's Response rejects status 101, which the Workers runtime allows.
    const RealResponse = Response;
    vi.stubGlobal(
      'Response',
      class extends RealResponse {
        constructor(body: BodyInit | null, init?: ResponseInit & { webSocket?: unknown }) {
          const upgrade = init?.status === 101;
          super(body, upgrade ? { ...init, status: 200 } : init);
          if (upgrade) {
            Object.defineProperty(this, 'status', { value: 101 });
            Object.defineProperty(this, 'webSocket', { value: init?.webSocket });
          }
        }
      },
    );
    const ctx = makeCtx();
    const res = (await makeDO(ctx).fetch(
      new Request('https://do/ws?token=abc', { headers: { Upgrade: 'websocket' } }),
    )) as Response & { webSocket?: unknown };
    expect(ctx.acceptWebSocket).toHaveBeenCalledWith(server);
    expect(res.status).toBe(101);
    expect(res.webSocket).toBe(client);
  });

  it('serves persisted state, defaulting to idle', async () => {
    const ctx = makeCtx();
    const durable = makeDO(ctx);
    expect(await (await durable.fetch(new Request('https://do/state'))).json()).toEqual({
      status: 'idle',
    });
    ctx.store.set('experimentState', { status: 'running', step: 2 });
    expect(await (await durable.fetch(new Request('https://do/state'))).json()).toEqual({
      status: 'running',
      step: 2,
    });
  });

  it('404s on unknown paths', async () => {
    const res = await makeDO(makeCtx()).fetch(new Request('https://do/nope'));
    expect(res.status).toBe(404);
  });
});

describe('ExperimentDO.webSocketMessage', () => {
  it('persists state updates and broadcasts the raw message to other sockets', async () => {
    const sender = socket();
    const peer = socket();
    const ctx = makeCtx([sender, peer]);
    const raw = JSON.stringify({ type: 'state-update', payload: { step: 3 } });
    await makeDO(ctx).webSocketMessage(asWs(sender), raw);
    expect(ctx.store.get('experimentState')).toEqual({ step: 3 });
    expect(peer.send).toHaveBeenCalledWith(raw);
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('stores the whole message when a state update has no payload', async () => {
    const ctx = makeCtx([]);
    await makeDO(ctx).webSocketMessage(asWs(socket()), { type: 'state-update' });
    expect(ctx.store.get('experimentState')).toEqual({ type: 'state-update' });
  });

  it('broadcasts non-state messages without persisting, serialising object messages', async () => {
    const sender = socket();
    const peer = socket();
    const ctx = makeCtx([sender, peer]);
    await makeDO(ctx).webSocketMessage(asWs(sender), { type: 'experiment-start' });
    expect(ctx.storage.put).not.toHaveBeenCalled();
    expect(peer.send).toHaveBeenCalledWith('{"type":"experiment-start"}');
  });

  it.each([
    ['unknown type', JSON.stringify({ type: 'drop-tables' })],
    ['non-object', JSON.stringify(42)],
    ['null', null],
    ['missing type', { payload: {} }],
  ])('rejects %s with an error frame', async (_label, message) => {
    const sender = socket();
    const peer = socket();
    await makeDO(makeCtx([sender, peer])).webSocketMessage(asWs(sender), message);
    expect(sender.send).toHaveBeenCalledWith(
      JSON.stringify({ type: 'error', message: 'Invalid message format' }),
    );
    expect(peer.send).not.toHaveBeenCalled();
  });

  it('reports malformed JSON without crashing and logs it', async () => {
    const sender = socket();
    await makeDO(makeCtx()).webSocketMessage(asWs(sender), '{not json');
    const frame = JSON.parse(sender.send.mock.calls[0]?.[0] as string);
    expect(frame.type).toBe('error');
    expect(frame.message).toMatch(/JSON/);
    expect(console.error).toHaveBeenCalledWith(
      '[edge:experiment-do]',
      'Failed to process WebSocket message',
      expect.any(Object),
    );
  });

  it('uses a generic message for non-Error failures', async () => {
    const sender = socket();
    const ctx = makeCtx();
    ctx.storage.put.mockRejectedValueOnce('disk full');
    await makeDO(ctx).webSocketMessage(asWs(sender), { type: 'state-update' });
    expect(sender.send).toHaveBeenCalledWith(
      JSON.stringify({ type: 'error', message: 'Failed to process message' }),
    );
  });
});

describe('ExperimentDO.webSocketClose', () => {
  it('logs and echoes the close code and reason', async () => {
    const ws = socket();
    await makeDO(makeCtx()).webSocketClose(asWs(ws), 1000, 'bye');
    expect(ws.close).toHaveBeenCalledWith(1000, 'bye');
    expect(console.info).toHaveBeenCalledWith('[edge:experiment-do]', 'WebSocket closed', {
      code: 1000,
      reason: 'bye',
    });
  });
});
