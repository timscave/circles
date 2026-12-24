import { createServer } from "vite";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  interface ProvidedContext {
    page: string;
  }
}

/** The page in its mock mode, which needs no server of ours. */
export default async function serve(project: TestProject) {
  const server = await createServer({
    mode: "mock",
    logLevel: "error",
    server: { port: 0 },
    // Known beforehand: found later, it would load the page again.
    optimizeDeps: { include: ["axe-core"] },
  });
  await server.listen();
  project.provide("page", server.resolvedUrls?.local[0] ?? "");
  return () => server.close();
}
