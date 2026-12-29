import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLayoutWorker } from '../layout-worker';

type Listener = (event: unknown) => void;

class FakeWorker {
  static last: FakeWorker | null = null;
  listeners = new Map<string, Listener[]>();
  posted: unknown[] = [];
  terminated = false;
  constructor() {
    FakeWorker.last = this;
  }
  addEventListener(type: string, cb: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), cb]);
  }
  postMessage(msg: unknown) {
    this.posted.push(msg);
  }
  terminate() {
    this.terminated = true;
  }
  emit(type: string, event: unknown) {
    for (const cb of this.listeners.get(type) ?? []) cb(event);
  }
}

const graph = { nodes: [], edges: [] };

describe('createLayoutWorker', () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup() {
    vi.stubGlobal('Worker', FakeWorker);
    const manager = createLayoutWorker();
    const worker = FakeWorker.last as FakeWorker;
    return { manager, worker };
  }

  it('resolves init when the worker reports ready', async () => {
    const { manager, worker } = setup();
    const ready = manager.init(graph);
    worker.emit('message', { data: { type: 'ready', nodeCount: 3 } });
    await expect(ready).resolves.toBe(3);
  });

  it('rejects init instead of hanging when the worker reports an error', async () => {
    const { manager, worker } = setup();
    const onError = vi.fn();
    manager.onError(onError);
    const ready = manager.init(graph);
    worker.emit('message', { data: { type: 'error', message: 'bad graph' } });
    await expect(ready).rejects.toThrow('bad graph');
    expect(onError).toHaveBeenCalledWith('bad graph');
  });

  it('rejects init when the worker script fails to load', async () => {
    const { manager, worker } = setup();
    const ready = manager.init(graph);
    worker.emit('error', { message: 'failed to fetch wasm' });
    await expect(ready).rejects.toThrow('failed to fetch wasm');
  });

  it('rejects a pending init on terminate', async () => {
    const { manager, worker } = setup();
    const ready = manager.init(graph);
    manager.terminate();
    await expect(ready).rejects.toThrow('terminated');
    expect(worker.terminated).toBe(true);
  });
});
