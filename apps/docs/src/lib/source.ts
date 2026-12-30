import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';

/** MDX + meta.json files under `content/docs`, compiled by the fumadocs-mdx bundler plugin. */
export const docs = defineDocs({
  dir: 'content/docs',
  docs: { async: false },
});

export const source = loader({
  baseUrl: '/docs',
  source: docs.toFumadocsSource(),
});
