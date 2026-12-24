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

/** How long a letter in a field may take. */
const KEYSTROKE = 16;

/**
 * Holds that a letter in the filter of a screen is drawn in time, with the list it leaves. Then the
 * address follows, which holds up no letter: it is waited for and not measured.
 */
export async function filterWithinBudget(what: string, field: HTMLElement, words: string) {
  let best = Number.POSITIVE_INFINITY;
  for (let at = 0; at < TRIES && best > boundOf(KEYSTROKE); at += 1) {
    const times: number[] = [];
    for (let typed = 0; typed < 48; typed += 1) {
      const value = words.slice(0, (typed % words.length) + 1);
      const before = performance.now();
      fireEvent.change(field, { target: { value } });
      times.push(performance.now() - before);
      await act(async () => {});
    }
    best = Math.min(best, median(times));
  }
  judge(what, KEYSTROKE, best);
}
