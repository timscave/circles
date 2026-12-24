/** The loose bound: enough to catch what grew by far, on a machine that also does other work. */
const LOOSE = 6;

/**
 * Holds a time budget of `docs/plan.md`. It passes when one of three tries is within it, and prints
 * what it measured. `CIRCLES_REQUIRE_TIME_BUDGETS=1`, which CI sets, asks for the strict bound.
 */
export function withinBudget(what: string, budget: number, measure: () => number) {
  const bound = process.env.CIRCLES_REQUIRE_TIME_BUDGETS === "1" ? budget : budget * LOOSE;
  const tries: number[] = [];
  while (tries.length < 3) {
    const took = measure();
    tries.push(took);
    if (took <= bound) break;
  }
  const best = Math.min(...tries);
  console.info(`${what}: ${best.toFixed(2)} ms, budget ${budget} ms`);
  if (best > bound) throw new Error(`${what} took ${best.toFixed(2)} ms, more than ${bound} ms`);
}

/**
 * The median of what each step takes, without the first five, which warm the code up. What `ready`
 * does before each one is not measured.
 */
export function medianOf(steps: readonly (() => void)[], ready?: () => void): number {
  const times = steps.map((step) => {
    ready?.();
    const before = performance.now();
    step();
    return performance.now() - before;
  });
  const sorted = times.slice(5).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
}
