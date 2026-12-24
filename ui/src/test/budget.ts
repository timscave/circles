import { act, fireEvent } from "@testing-library/react";

/** The loose bound: enough to catch what grew by far, on a machine that also does other work. */
const LOOSE = 6;
const TRIES = 3;

const boundOf = (budget: number): number =>
  process.env.CIRCLES_REQUIRE_TIME_BUDGETS === "1" ? budget : budget * LOOSE;

function judge(what: string, budget: number, best: number) {
  console.info(`${what}: ${best.toFixed(2)} ms, budget ${budget} ms`);
  const bound = boundOf(budget);
  if (best > bound) throw new Error(`${what} took ${best.toFixed(2)} ms, more than ${bound} ms`);
}

/**
 * Holds a time budget of `docs/plan.md`. It passes when one of three tries is within it, and prints
 * what it measured. `CIRCLES_REQUIRE_TIME_BUDGETS=1`, which CI sets, asks for the strict bound.
 */
export function withinBudget(what: string, budget: number, measure: () => number) {
  let best = Number.POSITIVE_INFINITY;
  for (let at = 0; at < TRIES && best > boundOf(budget); at += 1) best = Math.min(best, measure());
  judge(what, budget, best);
}

/**
 * The median of what each step takes, without the first five, which warm the code up. What `ready`
 * does before each one is not measured.
 */
export function medianOf(steps: readonly (() => void)[], ready?: () => void): number {
  return median(
    steps.map((step) => {
      ready?.();
      const before = performance.now();
      step();
      return performance.now() - before;
    }),
  );
}

function median(times: readonly number[]): number {
  const sorted = times.slice(5).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
}

/** `withinBudget` and `medianOf` in one, for what ends a moment later, such as a change of the address. */
export async function stepsWithinBudget(
  what: string,
  budget: number,
  steps: readonly (() => Promise<void> | void)[],
  ready: () => Promise<void>,
) {
  let best = Number.POSITIVE_INFINITY;
  for (let at = 0; at < TRIES && best > boundOf(budget); at += 1) {
    const times: number[] = [];
    for (const step of steps) {
      await ready();
      const before = performance.now();
      const later = step();
      if (later) await later;
      times.push(performance.now() - before);
    }
    best = Math.min(best, median(times));
  }
  judge(what, budget, best);
}

/** How long a letter in a field may take, and a frame of scrolling. */
export const FRAME = 16;

/**
 * What stands in a field after each key of `words`, typed over and over. Every round ends with one more
 * space, which finds the same: a text that was asked before is answered from memory.
 */
export function typing(words: string): () => string {
  let keys = 0;
  return () => {
    const text = words.slice(0, (keys % words.length) + 1);
    const spaces = " ".repeat(Math.floor(keys / words.length));
    keys += 1;
    return text + spaces;
  };
}

/**
 * Holds that a letter in the filter of a screen is drawn in time, with the list it leaves. Then the
 * address follows, which holds up no letter: it is waited for and not measured.
 */
export function filterWithinBudget(what: string, field: HTMLElement, words: string) {
  const next = typing(words);
  const letter = () => void fireEvent.change(field, { target: { value: next() } });
  return stepsWithinBudget(what, FRAME, Array(48).fill(letter), () => act(async () => {}));
}

/** What a hard turn of the wheel moves in a frame, in pixels: 14 000 in a second. */
const TURN = 240;

/** Holds a frame of scrolling through a long list, from its top. */
export function scrollWithinBudget(what: string, list: HTMLElement, frames = 200) {
  // jsdom has no layout: the list says where it would be.
  let top = 0;
  list.getBoundingClientRect = () => new DOMRect(0, -top, 638, 0);
  withinBudget(what, FRAME, () => {
    top = 0;
    return medianOf(
      Array.from({ length: frames }, () => () => {
        top += TURN;
        fireEvent.scroll(window);
      }),
    );
  });
}
