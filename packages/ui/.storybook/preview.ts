import type { Preview } from '@storybook/react-vite';

import '../src/styles.css';

const preview: Preview = {
  parameters: {
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    backgrounds: {
      options: {
        dark: { name: 'Dark', value: '#0a0a0c' },
        light: { name: 'Light', value: '#ffffff' },
      },
      default: 'dark',
    },
    // Every story is an axe WCAG check in `test-storybook`; violations fail CI.
    a11y: { test: 'error' },
  },
};

export default preview;
