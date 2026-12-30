import { createSitemap } from '@substrate-platform/site/seo';
import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';
import { source } from '@/lib/source';

export default function sitemap(): MetadataRoute.Sitemap {
  return createSitemap(SITE_URL, [
    { path: '/', priority: 1, changeFrequency: 'weekly' },
    ...source.getPages().map((page) => ({
      path: page.url,
      priority: page.slugs.length === 0 ? 0.9 : 0.7,
      changeFrequency: 'weekly' as const,
    })),
  ]);
}
