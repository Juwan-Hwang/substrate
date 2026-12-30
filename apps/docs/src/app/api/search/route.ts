import { createFromSource } from 'fumadocs-core/search/server';
import { source } from '@/lib/source';

// Prerendered at build time: the exported index is a static JSON asset.
export const dynamic = 'force-static';

export const { staticGET: GET } = createFromSource(source);
