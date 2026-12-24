import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // Relative paths, so one build works from the server and under `circles://`. Routes are in the hash.
  base: "./",
  // Every file on its own: the policy of the page needs to allow no `data:`.
  build: { assetsInlineLimit: 0 },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    // These measure no time: the limit only stops one that hangs, and a busy machine is slow.
    testTimeout: 30_000,
  },
});
