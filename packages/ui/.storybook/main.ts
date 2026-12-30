import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx|mdx)'],
  // Storybook 11: essentials/interactions live in core; docs, a11y and the
  // Vitest browser-mode runner are explicit addons.
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y', '@storybook/addon-vitest'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  viteFinal(config) {
    // @substrate-platform/ui ships as raw TypeScript — Vite must transpile it.
    config.optimizeDeps ??= {};
    config.optimizeDeps.include ??= [];
    config.optimizeDeps.include.push('@radix-ui/react-slot', 'class-variance-authority');
    return config;
  },
};

export default config;
