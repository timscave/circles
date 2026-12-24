/** The packages, the server and the page are one release: they have one version. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const read = (path: string) => readFileSync(resolve(import.meta.dirname, "../..", path), "utf8");

it("is the same in every place it is written", () => {
  const version = /^\[workspace\.package\]\nversion = "(.+)"$/m.exec(read("Cargo.toml"))?.[1];
  expect(version).toBeDefined();
  for (const part of ["ui", "desktop"]) {
    expect(JSON.parse(read(`${part}/package.json`)).version, part).toBe(version);
    const lock = JSON.parse(read(`${part}/package-lock.json`));
    expect([lock.version, lock.packages[""].version], `${part}'s lock`).toEqual([version, version]);
  }
});
