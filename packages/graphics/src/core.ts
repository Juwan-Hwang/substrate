/**
 * Core graph types and layout engine — no React or Three.js dependency.
 *
 * Imported by the layout Web Worker so the worker bundle stays small.
 */

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
export type Vec4 = readonly [number, number, number, number];

export type GraphNode = {
  id: string;
  label: string;
  position: Vec3;
  weight?: number;
  metadata?: Record<string, unknown>;
};

export type GraphEdge = {
  source: string;
  target: string;
  weight?: number;
};

export type KnowledgeGraph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
};

export type RendererTier = 'webgpu' | 'webgl2' | 'canvas' | 'static';

/** Detect best available renderer tier. */
export function detectRendererTier(): RendererTier {
  if (typeof navigator !== 'undefined' && 'gpu' in navigator) return 'webgpu';
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (gl) return 'webgl2';
    const ctx = c.getContext('2d');
    if (ctx) return 'canvas';
  }
  return 'static';
}

/**
 * Load the WASM module (substrate-wasm) dynamically.
 *
 * The WASM binary provides:
 *  - `WasmGraph` — CPU force-directed layout (always available)
 *  - `GpuLayout` — GPU compute shader layout (WebGPU required)
 *  - `hasWebGPU()` — feature detection
 *  - `parseContent()` — frontmatter parsing
 */
export async function loadWasm() {
  // The WASM pkg is built by `wasm-pack build --target web` into crates/wasm/pkg.
  // The workspace includes `crates/wasm/pkg` as a workspace package.
  const wasm = await import('@substrate-platform/wasm');
  return wasm;
}

/**
 * Create a force-directed layout engine.
 *
 * Uses GPU (wgpu compute shader) when WebGPU is available,
 * falls back to CPU (WasmGraph) otherwise.
 */
export async function createLayout(graph: KnowledgeGraph) {
  const wasm = await loadWasm();

  if (wasm.has_webgpu()) {
    try {
      const gpu = await wasm.GpuLayout.create();
      gpu.loadGraph(JSON.stringify(graph));
      return {
        type: 'gpu' as const,
        step: async (dt: number) => gpu.step(dt),
        positions: async () => gpu.readPositions(),
        nodeCount: () => gpu.nodeCount(),
      };
    } catch {
      // GPU init failed — fall through to CPU.
    }
  }

  // CPU fallback.
  const cpu = new wasm.WasmGraph();
  for (const node of graph.nodes) {
    cpu.add_node(node.id, node.label, node.position[0], node.position[1], node.position[2] ?? 0);
  }
  for (const edge of graph.edges) {
    cpu.add_edge(edge.source, edge.target);
  }
  return {
    type: 'cpu' as const,
    step: async (dt: number) => {
      cpu.step(dt);
    },
    positions: async () => cpu.positions(),
    nodeCount: () => cpu.node_count(),
  };
}

export type GraphLayoutOptions = {
  /** Simulation steps. Default 300. */
  iterations?: number;
  /** Side length of the square the layout is fitted into. Default 100. */
  size?: number;
};

/**
 * Synchronous CPU-only force-directed layout (Fruchterman–Reingold), with no
 * WASM or GPU required. Useful for SSR, static fallbacks and tests.
 *
 * Deterministic: nodes start on a circle in input order, so the same graph
 * always produces the same layout. Returns a new graph; the input is not
 * mutated. Z coordinates are preserved. Edges to unknown nodes are ignored.
 */
export function createGraphLayout(
  graph: KnowledgeGraph,
  { iterations = 300, size = 100 }: GraphLayoutOptions = {},
): KnowledgeGraph {
  const n = graph.nodes.length;
  if (n === 0) return { nodes: [], edges: [...graph.edges] };

  const index = new Map(graph.nodes.map((node, i) => [node.id, i]));
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const angle = (2 * Math.PI * i) / n;
    x[i] = (size / 2) * Math.cos(angle);
    y[i] = (size / 2) * Math.sin(angle);
  }

  const links: Array<[number, number]> = [];
  for (const edge of graph.edges) {
    const s = index.get(edge.source);
    const t = index.get(edge.target);
    if (s !== undefined && t !== undefined && s !== t) links.push([s, t]);
  }

  const k = Math.sqrt((size * size) / n); // ideal edge length
  const dx = new Float64Array(n);
  const dy = new Float64Array(n);
  let temperature = size / 10;
  const cooling = temperature / Math.max(1, iterations);

  for (let iter = 0; iter < iterations; iter++) {
    dx.fill(0);
    dy.fill(0);
    // Repulsion between every pair.
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let ddx = (x[i] as number) - (x[j] as number);
        let ddy = (y[i] as number) - (y[j] as number);
        let dist = Math.hypot(ddx, ddy);
        if (dist < 1e-6) {
          // Coincident nodes: nudge apart deterministically.
          ddx = 1e-3 * (i - j);
          ddy = 1e-3;
          dist = Math.hypot(ddx, ddy);
        }
        const force = (k * k) / dist;
        const fx = (ddx / dist) * force;
        const fy = (ddy / dist) * force;
        dx[i] = (dx[i] as number) + fx;
        dy[i] = (dy[i] as number) + fy;
        dx[j] = (dx[j] as number) - fx;
        dy[j] = (dy[j] as number) - fy;
      }
    }
    // Attraction along edges.
    for (const [s, t] of links) {
      const ddx = (x[s] as number) - (x[t] as number);
      const ddy = (y[s] as number) - (y[t] as number);
      const dist = Math.max(Math.hypot(ddx, ddy), 1e-6);
      const force = (dist * dist) / k;
      const fx = (ddx / dist) * force;
      const fy = (ddy / dist) * force;
      dx[s] = (dx[s] as number) - fx;
      dy[s] = (dy[s] as number) - fy;
      dx[t] = (dx[t] as number) + fx;
      dy[t] = (dy[t] as number) + fy;
    }
    // Move, capped by the current temperature.
    for (let i = 0; i < n; i++) {
      const disp = Math.hypot(dx[i] as number, dy[i] as number);
      if (disp > 0) {
        const step = Math.min(disp, temperature);
        x[i] = (x[i] as number) + ((dx[i] as number) / disp) * step;
        y[i] = (y[i] as number) + ((dy[i] as number) / disp) * step;
      }
    }
    temperature = Math.max(temperature - cooling, 1e-3);
  }

  return {
    nodes: graph.nodes.map((node, i) => ({
      ...node,
      position: [x[i] as number, y[i] as number, node.position[2] ?? 0] as const,
    })),
    edges: [...graph.edges],
  };
}
