/**
 * Root layout — dark "knowledge base" shell with Geist fonts.
 *
 * Uses SubstrateLayout for the HTML shell and "Powered by Substrate" footer.
 * The Nav component and main content area are passed as children.
 */

import { aiArchiveFeatures, initFeatures } from '@substrate-platform/config/features';
import { SubstrateLayout } from '@substrate-platform/site/layout';
import { createMetadata } from '@substrate-platform/site/metadata';
import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Nav } from './nav';
import './globals.css';

initFeatures(aiArchiveFeatures);

export const metadata: Metadata = createMetadata({
  name: 'AI Archive',
  url: 'https://ai-archive.example',
  description: 'Hybrid full-text and semantic search with cited RAG answers, built on Substrate.',
});

export default function RootLayout({ children }: { children: ReactNode }): ReactNode {
  return (
    <SubstrateLayout fontClass={`${GeistSans.variable} ${GeistMono.variable}`}>
      <Nav />
      <main className="container-page py-10">{children}</main>
    </SubstrateLayout>
  );
}
