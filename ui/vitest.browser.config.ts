import { defineConfig } from "vitest/config";

/** What only a real browser knows: colours, sizes, and where the focus goes. `npm run test:browser`. */
export default defineConfig({
  test: {
    include: ["browser/*.test.ts"],
    globalSetup: ["browser/server.ts"],
    testTimeout: 150_000,
    hookTimeout: 60_000,
    // Four pages at a time, and no more: each is a whole app.
    maxConcurrency: 4,
    fileParallelism: false,
  },
});
