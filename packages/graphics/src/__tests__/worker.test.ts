import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  createLayout: vi.fn(),
  listener: null as null | ((e: { data: unknown }) => Promise<void>),
  posted: [] as Array<{ message: unknown; transfer?: unknown[] }>,
}));

vi.mock('../core', () => ({ createLayout: h.createLayout }));

function makeEngine() {
  return {
    step: vi.fn(async (_dt: number) => {}),
    positions: vi.fn(async () => new Float32Array([1, 2, 3])),
    nodeCount: vi.fn(async () => 3),
  };
}

function makeCtx(width = 200, height = 100) {
  return {
    canvas: { width, height },
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
  };
}

const send = (data: unknown) => {
  if (!h.listener) throw new Error('worker listener not registered');
  return h.listener({ data });
};

beforeAll(async () => {
  vi.stubGlobal('self', {
    addEventListener: (type: string, fn: typeof h.listener) => {
      if (type === 'message') h.listener = fn;
    },
    postMessage: (message: unknown, transfer?: unknown[]) => h.posted.push({ message, transfer }),
  });
  await import('../worker');
});

afterAll(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  h.posted.length = 0;
  h.createLayout.mockReset();
});

describe('layout worker (before init)', () => {
  it('ignores step and layout messages until a graph is loaded', async () => {
    await send({ type: 'step', dt: 0.1 });
    await send({ type: 'layout', iterations: 3 });
    expect(h.posted).toEqual([]);
  });

  it('reports init failures as error messages', async () => {
    h.createLayout.mockRejectedValueOnce(new Error('wasm missing'));
    await send({ type: 'init', graph: { nodes: [], edges: [] } });
    expect(h.posted).toEqual([
      { message: { type: 'error', message: 'wasm missing' }, transfer: undefined },
    ]);
    h.createLayout.mockRejectedValueOnce('weird');
    await send({ type: 'init', graph: { nodes: [], edges: [] } });
    expect(h.posted[1]?.message).toEqual({ type: 'error', message: 'Unknown worker error' });
  });
});

describe('layout worker (initialised)', () => {
  let engine: ReturnType<typeof makeEngine>;

  beforeEach(async () => {
    engine = makeEngine();
    h.createLayout.mockResolvedValue(engine);
    const graph = { nodes: [], edges: [] };
    await send({ type: 'init', graph });
    expect(h.createLayout).toHaveBeenCalledWith(graph);
    expect(h.posted.shift()?.message).toEqual({ type: 'ready', nodeCount: 3 });
  });

  it('steps once and transfers positions back', async () => {
    await send({ type: 'step', dt: 0.016 });
    expect(engine.step).toHaveBeenCalledWith(0.016);
    const [post] = h.posted;
    if (!post) throw new Error('no positions posted');
    expect(post.message).toMatchObject({ type: 'positions' });
    const positions = (post.message as { positions: Float32Array }).positions;
    expect(Array.from(positions)).toEqual([1, 2, 3]);
    expect(post.transfer).toEqual([positions]);
  });

  it('runs a cooling schedule for batch layout', async () => {
    await send({ type: 'layout', iterations: 4 });
    expect(engine.step.mock.calls.map(([dt]) => Number(dt.toFixed(3)))).toEqual([
      0.1, 0.075, 0.05, 0.025,
    ]);
    expect(h.posted).toHaveLength(1);
  });

  it('renders to a transferred OffscreenCanvas on canvas and step messages', async () => {
    const ctx = makeCtx();
    const canvas = { width: 0, height: 0, getContext: vi.fn(() => ctx) };
    await send({ type: 'canvas', canvas, width: 200, height: 100 });
    expect(canvas).toMatchObject({ width: 200, height: 100 });
    expect(canvas.getContext).toHaveBeenCalledWith('2d');
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 200, 100);
    expect(ctx.arc).toHaveBeenCalledWith(100, 50, 4, 0, Math.PI * 2);
    expect(ctx.fill).toHaveBeenCalledTimes(1);
    await send({ type: 'step', dt: 0.1 });
    expect(ctx.fill).toHaveBeenCalledTimes(2);
  });

  it('reports step failures', async () => {
    engine.step.mockRejectedValueOnce(new Error('gpu lost'));
    await send({ type: 'step', dt: 0.1 });
    expect(h.posted[0]?.message).toEqual({ type: 'error', message: 'gpu lost' });
  });
});
