import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setup3DEffect } from '../3d-effect';
import { asHTMLElement, FakeElement, FakeNodeList, installFakeDom } from './fake-dom';

let restore: () => void;
let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;

function flushFrames(): void {
  const pending = [...frames.values()];
  frames.clear();
  for (const cb of pending) cb(0);
}

beforeEach(() => {
  restore = installFakeDom();
  vi.useFakeTimers();
  frames = new Map();
  nextFrame = 1;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    const id = nextFrame++;
    frames.set(id, cb);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  (globalThis as unknown as { window: { scrollX: number; scrollY: number } }).window = {
    scrollX: 10,
    scrollY: 20,
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  restore();
});

function card(): FakeElement {
  const el = new FakeElement('div');
  el.rect = { left: 100, top: 200, width: 80, height: 40 };
  return el;
}

describe('setup3DEffect', () => {
  it('attaches listeners to a single element, arrays and NodeLists, skipping non-elements', () => {
    const a = card();
    const b = card();
    const c = card();
    setup3DEffect(asHTMLElement(a));
    setup3DEffect([asHTMLElement(b), null as unknown as HTMLElement, {} as HTMLElement]);
    setup3DEffect(FakeNodeList.from([c]) as unknown as NodeList);
    for (const el of [a, b, c]) {
      expect(el.listenerCount('mouseenter')).toBe(1);
      expect(el.listenerCount('mousemove')).toBe(1);
      expect(el.listenerCount('mouseleave')).toBe(1);
    }
  });

  it('lifts on enter and tilts towards the pointer on the next frame', () => {
    const el = card();
    setup3DEffect(asHTMLElement(el));

    // Moves before entering are ignored (no cached rect).
    el.dispatch('mousemove', { pageX: 0, pageY: 0 });
    expect(frames.size).toBe(0);

    el.dispatch('mouseenter');
    expect(el.style.willChange).toBe('transform');
    expect(el.style.transition).toBe('transform .15s ease-out');
    expect(el.style.transform).toBe('perspective(1000px) translateY(-3px)');

    // Centre is (100+10+40, 200+20+20) = (150, 240) in page coords.
    el.dispatch('mousemove', { pageX: 190, pageY: 200 });
    expect(el.style.transition).toBe('none');
    // A second move before the frame replaces the pending one.
    el.dispatch('mousemove', { pageX: 230, pageY: 280 });
    expect(frames.size).toBe(1);
    flushFrames();
    expect(el.style.transform).toBe(
      'perspective(1000px) rotateX(-1deg) rotateY(2deg) translateY(-3px)',
    );
  });

  it('settles back on leave and clears the transition after 350ms', () => {
    const el = card();
    setup3DEffect(asHTMLElement(el));
    el.dispatch('mouseenter');
    el.dispatch('mousemove', { pageX: 150, pageY: 240 });
    el.dispatch('mouseleave');
    // The pending frame was cancelled and would no-op anyway.
    expect(frames.size).toBe(0);
    expect(el.style.transform).toBe('');
    expect(el.style.transition).toBe('transform .35s cubic-bezier(.22, 1, .36, 1)');
    vi.advanceTimersByTime(350);
    expect(el.style.transition).toBe('');
    expect(el.style.willChange).toBe('');
  });

  it('re-entering cancels the pending leave cleanup, and repeated leaves reset it', () => {
    const el = card();
    setup3DEffect(asHTMLElement(el));
    el.dispatch('mouseenter');
    el.dispatch('mouseleave');
    vi.advanceTimersByTime(200);
    el.dispatch('mouseleave');
    vi.advanceTimersByTime(200);
    expect(el.style.willChange).toBe('transform');
    el.dispatch('mouseenter');
    vi.advanceTimersByTime(1000);
    expect(el.style.willChange).toBe('transform');
    expect(el.style.transition).toBe('transform .15s ease-out');
  });

  it('drops a frame that fires after the pointer left', () => {
    const el = card();
    setup3DEffect(asHTMLElement(el));
    el.dispatch('mouseenter');
    el.dispatch('mousemove', { pageX: 150, pageY: 240 });
    const pending = [...frames.values()];
    el.dispatch('mouseleave');
    for (const cb of pending) cb(0);
    expect(el.style.transform).toBe('');
  });
});
