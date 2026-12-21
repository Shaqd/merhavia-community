import { defineConfig } from 'vitest/config';

// The package runs inside Workers, but it uses only web-standard APIs (Web Crypto), so its tests
// run in Node. The database lookups are tested through the hub's sign-in tests.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
  },
});
