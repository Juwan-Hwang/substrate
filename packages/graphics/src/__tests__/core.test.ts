import { describe, expect, it } from 'vitest';
import { createGraphLayout, detectRendererTier, type KnowledgeGraph } from '../core';

const node = (id: string) => ({ id, label: id, position: [0, 0, 0] as const });

describe('createGraphLayout', () => {
  const graph: KnowledgeGraph = {
    nodes: ['a', 'b', 'c', 'd'].map(node),
    edges: [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
      { source: 'x', target: 'a' }, // unknown node — ignored
    ],
  };

  it('is deterministic and does not mutate its input', () => {
    const first = createGraphLayout(graph);
    const second = createGraphLayout(graph);
    expect(first).toEqual(second);
    expect(graph.nodes[0]?.position).toEqual([0, 0, 0]);
  });

  it('separates every node and keeps positions finite', () => {
    const { nodes } = createGraphLayout(graph);
    for (const n of nodes) for (const v of n.position) expect(Number.isFinite(v)).toBe(true);
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const [ax, ay] = nodes[i]?.position ?? [0, 0];
        const [bx, by] = nodes[j]?.position ?? [0, 0];
        expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThan(1);
      }
  });

  it('pulls connected nodes closer than unconnected ones', () => {
    const { nodes } = createGraphLayout(graph);
    const pos = Object.fromEntries(nodes.map((n) => [n.id, n.position]));
    const dist = (p: string, q: string) =>
      Math.hypot((pos[p]?.[0] ?? 0) - (pos[q]?.[0] ?? 0), (pos[p]?.[1] ?? 0) - (pos[q]?.[1] ?? 0));
    expect(dist('a', 'b')).toBeLessThan(dist('a', 'd'));
  });

  it('handles an empty graph', () => {
    expect(createGraphLayout({ nodes: [], edges: [] })).toEqual({ nodes: [], edges: [] });
  });
});

describe('detectRendererTier', () => {
  it('falls back to static outside the browser', () => {
    expect(detectRendererTier()).toBe('static');
  });
});
