// @vitest-environment node

import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
const TOKENS = new Map([...css.matchAll(/--([\w-]+):(#[0-9A-F]{6});/g)].map((m) => [m[1], m[2]]));
const CIRCLES = ["blue", "teal", "ochre", "violet", "rust", "green", "rose", "slate"];

const channel = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

function light(name: string): number {
  const hex = TOKENS.get(name);
  if (hex === undefined) throw new Error(`tokens.css has no colour ${name}`);
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) =>
    channel(Number.parseInt(hex.slice(at, at + 2), 16) / 255),
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The contrast of two colours, as WCAG 2 works it out: from 1 to 21. */
function contrast(one: string, other: string): number {
  const [a, b] = [light(one), light(other)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Every colour of a text, and what it is written on. */
const TEXT: Readonly<Record<string, readonly string[]>> = {
  ink: ["paper", "white", "tint", "lit", "org-mark", "found"],
  slate: ["paper", "white", "tint", "lit", "org-mark", "found"],
  hint: ["paper", "white", "tint"],
  "blue-t": ["paper", "white", "tint", "lit"],
  late: ["paper", "white", "tint", "lit"],
  paper: ["ink", "late"],
  white: ["blue"],
  "side-t": ["ink", "ink-2"],
  "side-m": ["ink", "ink-2"],
};
const pairs = Object.entries(TEXT).flatMap(([text, grounds]) =>
  grounds.map((ground) => [text, ground] as const),
);

test.each(pairs)("%s can be read on %s", (text, ground) => {
  expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
});

// A ring and a square are pictures, which need 3. `browser/places.test.ts` reads the initials as they are drawn.
test.each(CIRCLES)("%s can be told on its tint", (name) => {
  expect(contrast(`circle-${name}`, `circle-${name}-tint`)).toBeGreaterThanOrEqual(3);
});

// The marks of the network: letters of the page's colour on a circle, and a link as a picture.
test.each(CIRCLES)("the page's colour can be read on %s", (name) => {
  expect(contrast("paper", `circle-${name}`)).toBeGreaterThanOrEqual(4.5);
});
test("a link can be told on the page", () => {
  expect(contrast("link", "paper")).toBeGreaterThanOrEqual(3);
});

test("the contrast is the one of WCAG", () => {
  expect(contrast("ink", "white")).toBeCloseTo(15.55, 2);
  expect(contrast("ink", "ink")).toBe(1);
});
