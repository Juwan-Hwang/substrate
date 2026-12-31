import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Badge, Button, GlassCard, Switch } from '../components';

describe('Button', () => {
  it('defaults to type="button" and the ghost variant', () => {
    const html = renderToStaticMarkup(<Button>Save</Button>);
    expect(html).toContain('type="button"');
    expect(html).toContain('btn-ghost');
  });

  it('allows type="submit" and forwards native attributes', () => {
    const html = renderToStaticMarkup(
      <Button type="submit" aria-label="Send form" data-testid="send">
        Send
      </Button>,
    );
    expect(html).toContain('type="submit"');
    expect(html).toContain('aria-label="Send form"');
    expect(html).toContain('data-testid="send"');
  });

  it('disables interaction while busy', () => {
    const html = renderToStaticMarkup(<Button busy>Saving</Button>);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled');
  });

  it('renders its child element when asChild is set', () => {
    const html = renderToStaticMarkup(
      <Button asChild variant="primary">
        <a href="/docs">Docs</a>
      </Button>,
    );
    expect(html).toMatch(/^<a [^>]*href="\/docs"/);
    expect(html).toContain('btn-primary');
    expect(html).not.toContain('type=');
  });
});

describe('Switch', () => {
  it('exposes switch semantics and an accessible name', () => {
    const html = renderToStaticMarkup(
      <Switch checked onChange={() => {}} aria-label="Dark mode" />,
    );
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('aria-label="Dark mode"');
  });
});

describe('class name hygiene', () => {
  it('does not emit stray whitespace when no className is given', () => {
    expect(renderToStaticMarkup(<GlassCard />)).toContain('class="substrate-glass-card"');
    expect(renderToStaticMarkup(<Badge variant="accent">x</Badge>)).toContain(
      'class="substrate-badge substrate-badge-accent"',
    );
  });
});

describe('Switch accessible name (type-level)', () => {
  it('requires a label, aria-label or aria-labelledby', () => {
    // @ts-expect-error — a switch without an accessible name must not compile
    const bad = <Switch checked onChange={() => {}} />;
    const visible = <Switch checked onChange={() => {}} label="Wi-Fi" />;
    expect(bad).toBeTruthy();
    expect(visible.props.label).toBe('Wi-Fi');
  });
});
