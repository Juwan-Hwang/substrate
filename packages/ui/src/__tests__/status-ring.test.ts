import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStatusRing } from '../status-ring';
import { asHTMLElement, FakeElement, installFakeDom } from './fake-dom';

const CIRC = 2 * Math.PI * 16;

let restore: () => void;
let container: FakeElement;
let button: FakeElement;
let after: FakeElement;

beforeEach(() => {
  restore = installFakeDom();
  vi.useFakeTimers();
  container = new FakeElement('div');
  button = new FakeElement('button');
  after = new FakeElement('span');
  container.appendChild(button);
  container.appendChild(after);
});

afterEach(() => {
  vi.useRealTimers();
  restore();
});

function parts() {
  const zone = container.children[1] as FakeElement;
  const fill = zone
    .findAll('circle')
    .find((c) => c.className === '' && c.getAttribute('class') === 'substrate-sr-fill');
  const turn = zone.findAll('g')[0];
  const center = zone.findAll('div').find((d) => d.className === 'substrate-sr-center');
  if (!fill || !turn || !center) throw new Error('ring structure missing');
  return { zone, fill, turn, center };
}

describe('createStatusRing', () => {
  it('returns no-op controls when the button is detached', () => {
    const lonely = new FakeElement('button');
    const ring = createStatusRing(asHTMLElement(lonely));
    expect(() => {
      ring.show();
      ring.setProgress(50);
      ring.setIndeterminate();
      ring.setSuccess();
      ring.setError();
      ring.hide();
      ring.destroy();
    }).not.toThrow();
    expect(lonely.parentNode).toBeNull();
  });

  it('inserts a hidden ring right after the button with a unique gradient', () => {
    createStatusRing(asHTMLElement(button));
    const second = new FakeElement('button');
    container.appendChild(second);
    createStatusRing(asHTMLElement(second));

    const { zone, fill, center } = parts();
    expect(zone.className).toBe('substrate-sr-zone');
    expect(zone.style.display).toBe('none');
    expect(container.children[2]).toBe(after);
    expect(center.textContent).toBe('—');
    expect(fill.getAttribute('stroke-dashoffset')).toBe(CIRC.toFixed(2));

    const ids = container.findAll('linearGradient').map((g) => g.getAttribute('id'));
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(fill.getAttribute('stroke')).toBe(`url(#${ids[0]})`);
  });

  it('show() swaps the button for the ring', () => {
    const ring = createStatusRing(asHTMLElement(button));
    ring.show();
    expect(button.style.display).toBe('none');
    expect(parts().zone.style.display).toBe('flex');
  });

  it('setProgress clamps the arc and renders a rounded percentage', () => {
    const ring = createStatusRing(asHTMLElement(button));
    const { fill, center } = parts();
    ring.setProgress(42.6);
    expect(center.textContent).toBe('43%');
    expect(fill.getAttribute('stroke-dashoffset')).toBe((CIRC * (1 - 0.426)).toFixed(2));
    ring.setProgress(150);
    expect(fill.getAttribute('stroke-dashoffset')).toBe('0.00');
    ring.setProgress(-10);
    expect(fill.getAttribute('stroke-dashoffset')).toBe(CIRC.toFixed(2));
    expect(center.findAll('span')[0]?.className).toBe('substrate-sr-pct');
  });

  it('setIndeterminate spins and clears the centre; setProgress stops the spin', () => {
    const ring = createStatusRing(asHTMLElement(button));
    const { fill, turn, center } = parts();
    ring.setIndeterminate();
    expect(fill.classList.contains('substrate-sr-dashing')).toBe(true);
    expect(turn.classList.contains('substrate-sr-spinning')).toBe(true);
    expect(center.textContent).toBe('');
    ring.setProgress(10);
    expect(fill.classList.contains('substrate-sr-dashing')).toBe(false);
    expect(turn.classList.contains('substrate-sr-spinning')).toBe(false);
  });

  it('setSuccess draws a green check and reverts after the default delay', () => {
    const ring = createStatusRing(asHTMLElement(button));
    const { zone, fill, center } = parts();
    ring.show();
    ring.setIndeterminate();
    ring.setSuccess();
    expect(fill.hasAttribute('stroke')).toBe(false);
    expect(fill.style.stroke).toBe('#3ecf8e');
    expect(center.style.color).toBe('#3ecf8e');
    expect(fill.getAttribute('stroke-dashoffset')).toBe('0.00');
    expect(center.findAll('path')).toHaveLength(1);
    expect(fill.classList.contains('substrate-sr-dashing')).toBe(false);

    vi.advanceTimersByTime(2999);
    expect(zone.style.display).toBe('flex');
    vi.advanceTimersByTime(1);
    expect(zone.style.display).toBe('none');
    expect(button.style.display).toBe('');
    expect(center.textContent).toBe('—');
    expect(fill.style.stroke).toBe('');
    expect(fill.getAttribute('stroke')).toMatch(/^url\(#substrate-sr-grad-\d+\)$/);
  });

  it('setError draws a red cross and honours a custom revert delay', () => {
    const ring = createStatusRing(asHTMLElement(button), { revertDelay: 500 });
    const { zone, fill, center } = parts();
    ring.show();
    ring.setError();
    expect(fill.style.stroke).toBe('#ec6b5e');
    expect(center.findAll('line')).toHaveLength(2);
    vi.advanceTimersByTime(500);
    expect(zone.style.display).toBe('none');
  });

  it('a new state cancels a pending revert', () => {
    const ring = createStatusRing(asHTMLElement(button), { revertDelay: 100 });
    const { zone, center } = parts();
    ring.show();
    ring.setSuccess();
    ring.setError();
    ring.setProgress(20);
    vi.advanceTimersByTime(1000);
    expect(zone.style.display).toBe('flex');
    expect(center.textContent).toBe('20%');
  });

  it('destroy() removes the ring and restores the button', () => {
    const ring = createStatusRing(asHTMLElement(button));
    ring.show();
    ring.setSuccess();
    ring.destroy();
    expect(container.children).toEqual([button, after]);
    expect(button.style.display).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });
});
