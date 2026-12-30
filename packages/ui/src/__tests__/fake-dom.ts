/**
 * Minimal DOM stand-in for the ui package's imperative helpers.
 *
 * The repo ships no happy-dom/jsdom, so tests install just enough of the
 * DOM surface (elements, attributes, classList, style, events) on
 * globalThis to exercise status-ring and 3d-effect behaviourally.
 */

type Listener = (event: unknown) => void;

export class FakeClassList {
  private readonly set = new Set<string>();
  add(...names: string[]): void {
    for (const n of names) this.set.add(n);
  }
  remove(...names: string[]): void {
    for (const n of names) this.set.delete(n);
  }
  contains(name: string): boolean {
    return this.set.has(name);
  }
}

export class FakeElement {
  readonly tagName: string;
  readonly namespaceURI: string | null;
  parentNode: FakeElement | null = null;
  readonly children: FakeElement[] = [];
  readonly attributes = new Map<string, string>();
  readonly classList = new FakeClassList();
  readonly style: Record<string, string> = {};
  className = '';
  private text = '';
  private readonly listeners = new Map<string, Listener[]>();
  rect = { left: 0, top: 0, width: 0, height: 0 };

  constructor(tagName: string, namespaceURI: string | null = null) {
    this.tagName = tagName.toUpperCase();
    this.namespaceURI = namespaceURI;
  }

  get textContent(): string {
    return this.text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(value: string) {
    this.children.length = 0;
    this.text = value;
  }

  get nextSibling(): FakeElement | null {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.children;
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value));
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }

  appendChild<T extends FakeElement>(child: T): T {
    return this.insertBefore(child, null);
  }
  insertBefore<T extends FakeElement>(child: T, ref: FakeElement | null): T {
    child.remove();
    const idx = ref ? this.children.indexOf(ref) : -1;
    if (idx === -1) this.children.push(child);
    else this.children.splice(idx, 0, child);
    child.parentNode = this;
    return child;
  }
  replaceChildren(...nodes: FakeElement[]): void {
    // Copy first: remove() mutates the children array.
    for (const c of this.children.slice()) c.remove();
    this.text = '';
    for (const n of nodes) this.appendChild(n);
  }
  remove(): void {
    if (!this.parentNode) return;
    const siblings = this.parentNode.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parentNode = null;
  }

  /** Depth-first search for descendants with a tag name (case-insensitive). */
  findAll(tag: string): FakeElement[] {
    const out: FakeElement[] = [];
    for (const c of this.children) {
      if (c.tagName === tag.toUpperCase()) out.push(c);
      out.push(...c.findAll(tag));
    }
    return out;
  }

  addEventListener(type: string, fn: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  dispatch(type: string, event: unknown = {}): void {
    for (const fn of this.listeners.get(type) ?? []) fn(event);
  }
  listenerCount(type: string): number {
    return this.listeners.get(type)?.length ?? 0;
  }

  getBoundingClientRect() {
    return this.rect;
  }
}

export class FakeNodeList<T> extends Array<T> {}

const fakeDocument = {
  createElement: (tag: string) => new FakeElement(tag),
  createElementNS: (ns: string, tag: string) => new FakeElement(tag, ns),
};

/** Install the fake DOM globals; returns a restore function. */
export function installFakeDom(): () => void {
  const g = globalThis as Record<string, unknown>;
  const keys = ['document', 'HTMLElement', 'NodeList', 'window'] as const;
  const saved = keys.map((k) => [k, g[k]] as const);
  g.document = fakeDocument;
  g.HTMLElement = FakeElement;
  g.NodeList = FakeNodeList;
  g.window = { scrollX: 0, scrollY: 0 };
  return () => {
    for (const [k, v] of saved) {
      if (v === undefined) delete g[k];
      else g[k] = v;
    }
  };
}

/** Cast helper: the code under test types its inputs as real DOM nodes. */
export function asHTMLElement(el: FakeElement): HTMLElement {
  return el as unknown as HTMLElement;
}
