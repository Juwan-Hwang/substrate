import { describe, expect, it } from 'vitest';
import { articleJsonLd, createRobots, createSitemap, serializeJsonLd, websiteJsonLd } from '../seo';

describe('createSitemap', () => {
  it('resolves, de-duplicates and clamps entries', () => {
    const map = createSitemap('https://example.com', [
      { path: '/', priority: 3 },
      { path: '/', priority: 0.5 },
      { path: '/posts/a', alternates: { ja: '/ja/posts/a' } },
    ]);
    expect(map).toHaveLength(2);
    expect(map[0]).toEqual({ url: 'https://example.com/', priority: 1 });
    expect(map[1]?.alternates?.languages.ja).toBe('https://example.com/ja/posts/a');
  });

  it('rejects URLs on another origin', () => {
    expect(() => createSitemap('https://example.com', [{ path: 'https://evil.test/' }])).toThrow(
      /not on https:\/\/example.com/,
    );
  });
});

describe('createRobots', () => {
  it('allows search, can opt out of AI training, and links the sitemap', () => {
    const robots = createRobots('https://example.com', {
      disallow: ['/api/'],
      blockAiTraining: true,
    });
    expect(robots.rules[0]).toEqual({ userAgent: '*', allow: '/', disallow: ['/api/'] });
    expect(robots.rules[1]?.userAgent).toContain('GPTBot');
    expect(robots.sitemap).toEqual(['https://example.com/sitemap.xml']);
    expect(robots.host).toBe('example.com');
  });
});

describe('JSON-LD', () => {
  it('builds schema.org objects', () => {
    const post = articleJsonLd({
      headline: 'Hello',
      url: 'https://example.com/posts/hello',
      datePublished: new Date('2026-01-01T00:00:00Z'),
      author: { name: 'Ada' },
    });
    expect(post['@type']).toBe('BlogPosting');
    expect(post.dateModified).toBe('2026-01-01T00:00:00.000Z');
    expect(websiteJsonLd({ name: 'S', url: 'https://s.dev' })['@type']).toBe('WebSite');
  });

  it('escapes content so it cannot break out of the script element', () => {
    const out = serializeJsonLd(
      websiteJsonLd({ name: '</script><script>alert(1)</script>', url: 'https://x' }),
    );
    expect(out).not.toContain('<');
    expect(out).not.toContain('>');
    expect(JSON.parse(out).name).toBe('</script><script>alert(1)</script>');
  });
});
