import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const tickers: Array<(time: number) => void> = [];
  const lenisInstances: Array<{
    options: unknown;
    on: ReturnType<typeof vi.fn>;
    raf: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    scrollTo: ReturnType<typeof vi.fn>;
  }> = [];
  const ScrollTrigger = { update: vi.fn() };
  return {
    tickers,
    lenisInstances,
    ScrollTrigger,
    gsap: {
      registerPlugin: vi.fn(),
      fromTo: vi.fn((..._args: unknown[]) => ({ tween: true })),
      to: vi.fn(),
      ticker: {
        add: vi.fn((fn: (time: number) => void) => tickers.push(fn)),
        lagSmoothing: vi.fn(),
      },
    },
  };
});

vi.mock('gsap', () => ({ gsap: h.gsap }));
vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: h.ScrollTrigger }));
vi.mock('lenis', () => ({
  default: class {
    options: unknown;
    on = vi.fn();
    raf = vi.fn();
    destroy = vi.fn();
    scrollTo = vi.fn();
    constructor(options: unknown) {
      this.options = options;
      h.lenisInstances.push(this);
    }
  },
}));

import {
  cardFlip,
  fadeInUp,
  getLenis,
  initSmoothScroll,
  magneticHover,
  scaleEntrance,
  scrollTo,
  staggerReveal,
} from '../animations';

// Captured at import time, before any per-test mock bookkeeping runs.
const pluginRegistrations = [...h.gsap.registerPlugin.mock.calls];

beforeEach(() => {
  h.gsap.fromTo.mockClear();
  h.gsap.to.mockClear();
  h.lenisInstances.length = 0;
  h.tickers.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('module setup', () => {
  it('registers ScrollTrigger with gsap on import', () => {
    expect(pluginRegistrations).toEqual([[h.ScrollTrigger]]);
  });
});

describe('initSmoothScroll', () => {
  it('is a no-op on the server', () => {
    const cleanup = initSmoothScroll();
    expect(typeof cleanup).toBe('function');
    cleanup();
    expect(h.lenisInstances).toHaveLength(0);
    expect(getLenis()).toBeNull();
  });

  it('creates Lenis, wires ScrollTrigger and the gsap ticker, and cleans up', () => {
    vi.stubGlobal('window', {});
    const cleanup = initSmoothScroll();
    const lenis = h.lenisInstances[0];
    expect(lenis).toBeDefined();
    const opts = lenis?.options as {
      duration: number;
      easing: (t: number) => number;
      smoothWheel: boolean;
    };
    expect(opts.duration).toBe(1.2);
    expect(opts.smoothWheel).toBe(true);
    expect(opts.easing(0)).toBeCloseTo(0, 2);
    expect(opts.easing(1)).toBeCloseTo(1, 2);
    expect(opts.easing(10)).toBe(1);
    expect(lenis?.on).toHaveBeenCalledWith('scroll', h.ScrollTrigger.update);
    expect(h.gsap.ticker.lagSmoothing).toHaveBeenCalledWith(0);
    h.tickers[0]?.(2);
    expect(lenis?.raf).toHaveBeenCalledWith(2000);
    expect(getLenis()).toBe(lenis);

    scrollTo('#top');
    expect(lenis?.scrollTo).toHaveBeenCalledWith('#top', { offset: 0, duration: 1.2 });
    scrollTo(300, { offset: -10, duration: 0.5 });
    expect(lenis?.scrollTo).toHaveBeenLastCalledWith(300, { offset: -10, duration: 0.5 });

    cleanup();
    expect(lenis?.destroy).toHaveBeenCalled();
    expect(getLenis()).toBeNull();
    expect(() => scrollTo(0)).not.toThrow();
  });

  it('accepts custom duration and easing', () => {
    vi.stubGlobal('window', {});
    const easing = (t: number) => t;
    initSmoothScroll({ duration: 2, easing })();
    expect(h.lenisInstances[0]?.options).toMatchObject({ duration: 2, easing });
  });
});

describe('animation factories', () => {
  it('fadeInUp adds a scroll trigger only for selector targets', () => {
    fadeInUp('.section', 0.2);
    expect(h.gsap.fromTo).toHaveBeenLastCalledWith(
      '.section',
      { opacity: 0, y: 40 },
      expect.objectContaining({ opacity: 1, y: 0, delay: 0.2, scrollTrigger: '.section' }),
    );
    const el = {} as HTMLElement;
    fadeInUp(el);
    const vars = h.gsap.fromTo.mock.calls[1]?.[2] as Record<string, unknown>;
    expect(vars.delay).toBe(0);
    expect(vars).not.toHaveProperty('scrollTrigger');
  });

  it('staggerReveal, scaleEntrance and cardFlip tween to the resting state', () => {
    expect(staggerReveal('.grid > *')).toEqual({ tween: true });
    expect(h.gsap.fromTo.mock.calls[0]?.[2]).toMatchObject({ opacity: 1, scale: 1, stagger: 0.1 });
    staggerReveal('.grid', 0.3);
    expect(h.gsap.fromTo.mock.calls[1]?.[2]).toMatchObject({ stagger: 0.3 });
    scaleEntrance('.hero');
    expect(h.gsap.fromTo.mock.calls[2]?.slice(1)).toEqual([
      { opacity: 0, scale: 0.8, rotation: -5 },
      expect.objectContaining({ opacity: 1, scale: 1, rotation: 0 }),
    ]);
    cardFlip('.card');
    expect(h.gsap.fromTo.mock.calls[3]?.[1]).toEqual({ rotationY: 90, opacity: 0 });
    expect(h.gsap.fromTo.mock.calls[3]?.[2]).toMatchObject({
      rotationY: 0,
      transformPerspective: 800,
    });
  });
});

describe('magneticHover', () => {
  function target() {
    const listeners = new Map<string, (e: unknown) => void>();
    const el = {
      getBoundingClientRect: () => ({ left: 100, top: 50, width: 40, height: 20 }),
      addEventListener: vi.fn((type: string, fn: (e: unknown) => void) => listeners.set(type, fn)),
      removeEventListener: vi.fn((type: string) => listeners.delete(type)),
    };
    return { el, listeners };
  }

  it('pulls the element toward the cursor and springs back on leave', () => {
    const { el, listeners } = target();
    const dispose = magneticHover(el as unknown as HTMLElement, 0.5);
    listeners.get('mousemove')?.({ clientX: 140, clientY: 50 });
    expect(h.gsap.to).toHaveBeenLastCalledWith(el, expect.objectContaining({ x: 10, y: -5 }));
    listeners.get('mouseleave')?.({});
    expect(h.gsap.to).toHaveBeenLastCalledWith(el, expect.objectContaining({ x: 0, y: 0 }));
    dispose();
    expect(listeners.size).toBe(0);
    expect(el.removeEventListener).toHaveBeenCalledTimes(2);
  });

  it('uses a default strength of 0.3', () => {
    const { el, listeners } = target();
    magneticHover(el as unknown as HTMLElement);
    listeners.get('mousemove')?.({ clientX: 130, clientY: 60 });
    expect(h.gsap.to).toHaveBeenLastCalledWith(el, expect.objectContaining({ x: 3, y: 0 }));
  });
});
