import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { SITE_NAME } from '@/lib/site';

/** Navigation shared by the home and docs layouts. */
export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: <span className="font-semibold">{SITE_NAME}</span>,
    },
    links: [{ text: 'Documentation', url: '/docs' }],
  };
}
