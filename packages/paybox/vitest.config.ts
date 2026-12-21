import { defineConfig } from 'vitest/config';

// The reader runs in the browser, but it uses nothing browser-only, so its tests run in Node.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
  },
});
