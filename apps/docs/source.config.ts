/**
 * Global fumadocs-mdx configuration. Collections are declared with the
 * macro API in `src/lib/source.ts`; this file only tunes the MDX pipeline.
 */
import { defineConfig } from 'fumadocs-mdx/config';

export default defineConfig({
  mdxOptions: {
    rehypeCodeOptions: {
      themes: { light: 'github-light', dark: 'github-dark' },
    },
  },
});
