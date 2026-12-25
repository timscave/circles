import type { SimGraph } from "../screens/network/draw/sim";

/** Chance that is the same each time. */
export function chance(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export const linked = (n: number, pairs: readonly (readonly [number, number])[]): SimGraph => ({
  n,
  src: Int32Array.from(pairs, ([one]) => one),
  dst: Int32Array.from(pairs, ([, other]) => other),
  length: new Float32Array(pairs.length).fill(96),
  room: new Float32Array(n).fill(35),
});

/** A web like that of an address book, for the tests: groups of ten, and a few who link them. */
export function webOf(n: number): SimGraph {
  const next = chance(n);
  const pairs: [number, number][] = [];
  for (let one = 1; one < n; one += 1) {
    const group = one - (one % 10);
    if (one > group) pairs.push([one, group + Math.floor(next() * (one - group))]);
    if (next() < 0.25) pairs.push([one, Math.floor(next() * one)]);
  }
  return linked(n, pairs);
}
