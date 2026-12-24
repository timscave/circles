import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
import { circlesServer } from "./scripts/serve.mjs";
import { wasm } from "./scripts/wasm.mjs";

// A test of a time budget measures the wall clock, so no other test file may run beside it.
const TIMING = "**/*.timing.test.{ts,tsx}";

export default defineConfig(({ mode }) => {
  wasm("use");
  if (mode === "test" || mode === "mock") wasm("mock");
  return {
    plugins: [react(), circlesServer()],
    // Relative paths, so one build works from the server and under `circles://`. Routes are in the hash.
    base: "./",
    // Every file on its own: the policy of the page needs to allow no `data:`.
    build: { assetsInlineLimit: 0 },
    test: {
      environment: "jsdom",
      setupFiles: ["src/test/setup.ts"],
      // These measure no time: the limit only stops one that hangs, and a busy machine is slow.
      testTimeout: 30_000,
      // One group after the other: every other file in parallel, then the timing ones.
      projects: [
        {
          extends: true,
          test: {
            name: "tests",
            exclude: [...configDefaults.exclude, TIMING, "browser/**"],
            sequence: { groupOrder: 0 },
          },
        },
        {
          extends: true,
          test: {
            name: "timing",
            include: [TIMING],
            fileParallelism: false,
            sequence: { groupOrder: 1 },
          },
        },
      ],
    },
  };
});
