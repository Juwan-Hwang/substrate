/**
 * Runs every story as a test in a real Chromium (Vitest browser mode):
 * render + play functions + axe a11y checks. `bun run test-storybook`.
 * The addon applies .storybook/preview and addon annotations itself.
 */
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [storybookTest({ configDir: '.storybook' })],
  test: {
    name: 'storybook',
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
