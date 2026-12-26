import { defineConfig } from 'vitest/config';

// Only what needs no browser is tested here: formats, and which field an error belongs to.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
  },
});
