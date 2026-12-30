/**
 * sitemap.xml — generated from the content corpus at build time.
 */
import { createSitemap } from '@substrate-platform/site/seo';
import type { MetadataRoute } from 'next';
import { logs } from '@/lib/logs';
import { SITE_URL } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return createSitemap(SITE_URL, [
    { path: '/', changeFrequency: 'weekly', priority: 1 },
    { path: '/archive', changeFrequency: 'weekly', priority: 0.6 },
    ...logs.map((log) => ({
      path: `/logs/${log.slug}`,
      lastModified: log.date,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
  ]);
}
