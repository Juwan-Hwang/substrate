import { describe, expect, it } from 'vitest';
import { createMetadata } from '../metadata';

describe('createMetadata', () => {
  it('builds title template, canonical base and social cards', () => {
    const meta = createMetadata({
      name: 'My Site',
      url: 'https://example.com',
      description: 'Notes and experiments',
      locale: 'en_US',
    });
    expect(meta.title).toEqual({ default: 'My Site', template: '%s — My Site' });
    expect(String(meta.metadataBase)).toBe('https://example.com/');
    expect(meta.description).toBe('Notes and experiments');
    expect(meta.openGraph).toMatchObject({
      siteName: 'My Site',
      url: 'https://example.com/',
      locale: 'en_US',
    });
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image' });
  });

  it('omits optional fields when not provided', () => {
    const meta = createMetadata({ name: 'Bare', url: 'https://bare.dev' });
    expect(meta.description).toBeUndefined();
    expect(meta.openGraph).not.toHaveProperty('locale');
  });

  it('rejects a relative url with a clear error', () => {
    expect(() => createMetadata({ name: 'X', url: '/relative' })).toThrow(/absolute URL/);
  });
});
