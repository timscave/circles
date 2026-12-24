// @vitest-environment node

import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, test, vi } from "vitest";

test("a build for use has the rules, no gallery and no mock, and asks for nothing outside its own origin", async () => {
  // Vitest sets it to `test`, and Vite takes anything but `production` for a build to work on.
  vi.stubEnv("NODE_ENV", "production");
  const { output } = await build({
    root: fileURLToPath(new URL("..", import.meta.url)),
    mode: "production",
    logLevel: "error",
    build: { write: false },
  });
  const modules = output.flatMap((file) => Object.keys(file.modules ?? {}));
  expect(modules.some((module) => module.endsWith("src/routes.tsx"))).toBe(true);
  expect(modules.filter((module) => /src\/(gallery|mock)\//.test(module))).toEqual([]);

  // A file of its own compiles while it loads, and the policy of the page allows no `data:`.
  const rules = output.filter((file) => file.fileName.endsWith(".wasm"));
  expect(rules.map((file) => file.originalFileNames)).toEqual([["wasm/circles.wasm"]]);

  // Two families in three weights, each in two files of letters.
  expect(output.filter((file) => file.fileName.endsWith(".woff2"))).toHaveLength(12);

  for (const { fileName, source, code } of output) {
    if (/\.(css|html)$/.test(fileName)) {
      expect(String(source), fileName).not.toMatch(/(https?:)?\/\/[\w-]+\./);
    }
    // The sites React names in its errors, the names of SVG, and the base the router reads an
    // address against. A script may name no other.
    const addresses = (code ?? "").match(/https?:\/\/[\w.-]+/g) ?? [];
    const allowed = [
      "https://react.dev",
      "https://reactrouter.com",
      "http://www.w3.org",
      "http://localhost",
    ];
    expect(
      addresses.filter((address) => !allowed.includes(address)),
      fileName,
    ).toEqual([]);
  }
});
