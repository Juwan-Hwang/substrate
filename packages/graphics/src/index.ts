/**
 * @substrate-platform/graphics — GPU / knowledge graph / visual system (Lattice).
 *
 * Three.js r185 WebGPURenderer + React Three Fiber + TSL shaders.
 * WASM-accelerated force-directed layout via substrate-wasm.
 * Fallback: WebGPU (wgpu) → WebGL2 (Three.js) → Canvas → static HTML/CSS.
 */

export type {
  GraphEdge,
  GraphLayoutOptions,
  GraphNode,
  KnowledgeGraph,
  RendererTier,
  Vec2,
  Vec3,
  Vec4,
} from './core';
export { createGraphLayout, createLayout, detectRendererTier, loadWasm } from './core';

// ── Web Worker + OffscreenCanvas ────────────────────────────────────

export type { LayoutWorkerManager, WorkerResponse } from './layout-worker';
export { createLayoutWorker, supportsOffscreenCanvas } from './layout-worker';

// ── Three.js WebGPU Renderer ────────────────────────────────────────

export type { RendererInitOptions } from './renderer';
export { createWebGPURenderer, WebGPUCanvas } from './renderer';

// ── 3D Graph Scene (R3F) ────────────────────────────────────────────

export type { GraphScene3DProps } from './graph-scene-3d';
export { GraphScene3D } from './graph-scene-3d';

// ── Shaders ─────────────────────────────────────────────────────────

export { edgeGlow, noiseDisplacement } from './tsl/shaders';
export { GRAPH_LAYOUT_WGSL } from './wgsl/graph-layout.wgsl';
