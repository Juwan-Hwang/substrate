import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const wasm = vi.hoisted(() => {
  const gpu = {
    loadGraph: vi.fn(),
    step: vi.fn(),
    readPositions: vi.fn(() => new Float32Array([1, 2])),
    nodeCount: vi.fn(() => 2),
  };
  const cpuInstances: Array<Record<string, ReturnType<typeof vi.fn>>> = [];
  class WasmGraph {
    add_node = vi.fn();
    add_edge = vi.fn();
    step = vi.fn();
    positions = vi.fn(() => new Float32Array([3, 4]));
    node_count = vi.fn(() => 7);
    constructor() {
      cpuInstances.push(this as unknown as Record<string, ReturnType<typeof vi.fn>>);
    }
  }
  return {
    gpu,
    cpuInstances,
    module: {
      has_webgpu: vi.fn(() => false),
      GpuLayout: { create: vi.fn(async () => gpu) },
      WasmGraph,
    },
  };
});

vi.mock('@substrate-platform/wasm', () => wasm.module);

import { createLayout, detectRendererTier, type KnowledgeGraph, loadWasm } from '../core';

const graph: KnowledgeGraph = {
  nodes: [
    { id: 'a', label: 'A', position: [1, 2, 3] },
    { id: 'b', label: 'B', position: [4, 5, 6] },
  ],
  edges: [{ source: 'a', target: 'b' }],
};

beforeEach(() => {
  wasm.cpuInstances.length = 0;
  wasm.module.has_webgpu.mockReturnValue(false);
  wasm.module.GpuLayout.create.mockClear();
  wasm.gpu.loadGraph.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadWasm', () => {
  it('dynamically imports the wasm package', async () => {
    expect((await loadWasm()).WasmGraph).toBe(wasm.module.WasmGraph);
  });
});

describe('createLayout', () => {
  it('builds a CPU layout from the graph when WebGPU is unavailable', async () => {
    const layout = await createLayout(graph);
    expect(layout.type).toBe('cpu');
    const cpu = wasm.cpuInstances[0];
    expect(cpu?.add_node).toHaveBeenCalledWith('a', 'A', 1, 2, 3);
    expect(cpu?.add_node).toHaveBeenCalledWith('b', 'B', 4, 5, 6);
    expect(cpu?.add_edge).toHaveBeenCalledWith('a', 'b');
    await layout.step(0.5);
    expect(cpu?.step).toHaveBeenCalledWith(0.5);
    expect(Array.from((await layout.positions()) as Float32Array)).toEqual([3, 4]);
    expect(layout.nodeCount()).toBe(7);
    expect(wasm.module.GpuLayout.create).not.toHaveBeenCalled();
  });

  it('uses the GPU layout when WebGPU is available', async () => {
    wasm.module.has_webgpu.mockReturnValue(true);
    const layout = await createLayout(graph);
    expect(layout.type).toBe('gpu');
    expect(wasm.gpu.loadGraph).toHaveBeenCalledWith(JSON.stringify(graph));
    await layout.step(0.25);
    expect(wasm.gpu.step).toHaveBeenCalledWith(0.25);
    expect(Array.from((await layout.positions()) as Float32Array)).toEqual([1, 2]);
    expect(layout.nodeCount()).toBe(2);
  });

  it('falls back to CPU when GPU initialisation throws', async () => {
    wasm.module.has_webgpu.mockReturnValue(true);
    wasm.module.GpuLayout.create.mockRejectedValueOnce(new Error('no adapter'));
    const layout = await createLayout(graph);
    expect(layout.type).toBe('cpu');
    expect(wasm.cpuInstances).toHaveLength(1);
  });
});

describe('detectRendererTier', () => {
  function stubCanvas(contexts: Record<string, unknown>) {
    vi.stubGlobal('document', {
      createElement: (tag: string) => {
        expect(tag).toBe('canvas');
        return { getContext: (kind: string) => contexts[kind] ?? null };
      },
    });
  }

  it('prefers WebGPU when navigator.gpu exists', () => {
    vi.stubGlobal('navigator', { gpu: {} });
    expect(detectRendererTier()).toBe('webgpu');
  });

  it('falls back through webgl2, canvas and static', () => {
    vi.stubGlobal('navigator', {});
    stubCanvas({ webgl2: {} });
    expect(detectRendererTier()).toBe('webgl2');
    stubCanvas({ '2d': {} });
    expect(detectRendererTier()).toBe('canvas');
    stubCanvas({});
    expect(detectRendererTier()).toBe('static');
  });
});
