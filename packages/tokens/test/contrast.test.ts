/**
 * Regression guard: semantic text tokens must meet WCAG 2.x AA contrast
 * (4.5:1 for body text) against the base background, in both themes.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Token = { value: string; lightValue?: string };
const semantic = JSON.parse(
  readFileSync(new URL('../src/semantic.json', import.meta.url), 'utf-8'),
) as { text: Record<string, Token>; bg: { base: Token } };

type RGBA = [number, number, number, number];

function parse(color: string): RGBA {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (hex?.[1]) {
    const n = Number.parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = color.match(/^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), Number(rgba[4] ?? 1)];
  throw new Error(`Unsupported colour: ${color}`);
}

function luminance([r, g, b]: RGBA): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(fg: string, bg: string): number {
  const b = parse(bg);
  const f = parse(fg);
  const a = f[3];
  const blended: RGBA = [
    f[0] * a + b[0] * (1 - a),
    f[1] * a + b[1] * (1 - a),
    f[2] * a + b[2] * (1 - a),
    1,
  ];
  const [hi, lo] = [luminance(blended), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const BODY_TEXT = ['primary', 'secondary', 'tertiary', 'muted'] as const;

describe('semantic text tokens meet WCAG AA (4.5:1)', () => {
  for (const name of BODY_TEXT) {
    const token = semantic.text[name];
    it(`text.${name} on dark bg.base`, () => {
      expect(token).toBeDefined();
      expect(contrast(token!.value, semantic.bg.base.value)).toBeGreaterThanOrEqual(4.5);
    });
    if (token?.lightValue) {
      it(`text.${name} on light bg.base`, () => {
        const bg = semantic.bg.base.lightValue ?? '#ffffff';
        expect(contrast(token.lightValue as string, bg)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
