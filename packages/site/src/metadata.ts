/**
 * createMetadata — generates Next.js Metadata from a SiteIdentity.
 *
 * The application calls this with its own identity:
 *
 * ```ts
 * import { createMetadata } from '@substrate-platform/site/metadata';
 *
 * export const metadata = createMetadata({
 *   name: 'My Site',
 *   url: 'https://example.com',
 * });
 * ```
 *
 * The returned Metadata uses the site name as the default title and
 * creates a `%s — Site Name` template for per-page titles.
 */

import type { SiteIdentity } from '@substrate-platform/contracts';
import type { Metadata } from 'next';

export function createMetadata(identity: SiteIdentity): Metadata {
  let metadataBase: URL;
  try {
    metadataBase = new URL(identity.url);
  } catch {
    throw new Error(
      `createMetadata: identity.url must be an absolute URL (received "${identity.url}").`,
    );
  }

  const description = identity.description;

  return {
    title: {
      default: identity.name,
      template: `%s — ${identity.name}`,
    },
    ...(description ? { description } : {}),
    applicationName: identity.name,
    metadataBase,
    openGraph: {
      title: identity.name,
      siteName: identity.name,
      url: metadataBase.href,
      type: 'website',
      ...(description ? { description } : {}),
      ...(identity.locale ? { locale: identity.locale } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: identity.name,
      ...(description ? { description } : {}),
    },
  };
}
