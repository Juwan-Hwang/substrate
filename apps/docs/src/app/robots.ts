import { createRobots } from '@substrate-platform/site/seo';
import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return createRobots(SITE_URL, { disallow: ['/api/'] });
}
