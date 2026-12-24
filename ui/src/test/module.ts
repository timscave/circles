import { readFileSync } from "node:fs";

// Its address is a page's in jsdom, so the file is found from here. `vite.config.ts` built it.
const FILE = `${import.meta.dirname}/../../wasm/circles-mock.wasm`;
let compiled: Promise<WebAssembly.Module> | undefined;

/** The rules and the stand-in for the server, compiled once for a test file. */
export const mockModule = (): Promise<WebAssembly.Module> => {
  compiled ??= WebAssembly.compile(readFileSync(FILE));
  return compiled;
};
