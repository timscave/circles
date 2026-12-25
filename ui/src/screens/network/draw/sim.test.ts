import { describe, expect, it } from "vitest";
import { linked, webOf } from "../../../test/webs";
import { ALPHA_MIN, createSim, type Sim, type SimGraph } from "./sim";

const places = (sim: Sim): Float32Array => {
  const out = new Float32Array(2 * sim.n);
  sim.read(out);
  return out;
};
const settle = (sim: Sim): Float32Array => {
  sim.step(10_000);
  return places(sim);
};
const x = (at: Float32Array, i: number) => at[2 * i] ?? 0;
const y = (at: Float32Array, i: number) => at[2 * i + 1] ?? 0;
const between = (at: Float32Array, one: number, other: number) =>
  Math.hypot(x(at, one) - x(at, other), y(at, one) - y(at, other));
/** How far from the middle the farthest is. */
const extent = (at: Float32Array) =>
  Math.max(0, ...Array.from({ length: at.length / 2 }, (_, i) => Math.hypot(x(at, i), y(at, i))));

const WEB = webOf(300);

it("settles the same web to the same picture", () => {
  expect(settle(createSim(WEB))).toEqual(settle(createSim(WEB)));
});

it("comes to rest within 300 ticks, and does nothing after", () => {
  const sim = createSim(WEB);
  expect(sim.live).toBe(true);
  const ticks = sim.step(1000);
  expect(ticks).toBeLessThanOrEqual(300);
  expect(sim.live).toBe(false);
  expect(sim.alpha).toBeLessThan(ALPHA_MIN);
  const at = places(sim);
  expect(sim.step(1)).toBe(0);
  expect(places(sim)).toEqual(at);
});

it("starts where it is told, and as warm", () => {
  const pos = Float32Array.from([10, 20, -30, 40]);
  const sim = createSim({ ...linked(2, [[0, 1]]), pos, alpha: 0.4 });
  expect(places(sim)).toEqual(pos);
  expect(sim.alpha).toBe(0.4);
});

it("leaves room for the names between any two", () => {
  const at = settle(createSim(WEB));
  let nearest = Number.POSITIVE_INFINITY;
  for (let one = 0; one < WEB.n; one += 1) {
    for (let other = one + 1; other < WEB.n; other += 1) {
      nearest = Math.min(nearest, between(at, one, other));
    }
  }
  // Both need 35: a web that pulls together takes a little of it.
  expect(nearest).toBeGreaterThan(50);
});

it("rests a link at its length, a longer one farther", () => {
  const web = linked(4, [
    [0, 1],
    [2, 3],
  ]);
  const at = settle(createSim({ ...web, length: Float32Array.from([80, 160]) }));
  expect(between(at, 2, 3)).toBeGreaterThan(between(at, 0, 1) + 40);
});

describe("does not blow up", () => {
  const star = Array.from({ length: 399 }, (_, i) => [0, i + 1] as const);
  const cases: readonly (readonly [string, SimGraph])[] = [
    ["nobody", linked(0, [])],
    ["one", linked(1, [])],
    ["no links", linked(300, [])],
    ["two in one place", { ...linked(2, [[0, 1]]), pos: new Float32Array(4).fill(5) }],
    ["one linked to every other", linked(400, star)],
    ["300 in one place", { ...WEB, pos: new Float32Array(600) }],
    ["one linked to itself", linked(3, [[1, 1]])],
  ];
  it.each(cases)("%s", (_, graph) => {
    const sim = createSim(graph);
    let worst = 0;
    for (let tick = 0; tick < 400 && sim.step(1); tick += 1) {
      const at = places(sim);
      expect(at.every(Number.isFinite)).toBe(true);
      worst = Math.max(worst, extent(at));
    }
    expect(sim.live).toBe(false);
    expect(worst).toBeLessThan(3000);
  });
});

it("keeps a held mark where it is held, and stays warm until it is dropped", () => {
  const sim = createSim(WEB);
  settle(sim);
  sim.pin(5, 400, -300);
  expect(sim.held).toBe(true);
  expect(sim.step(400)).toBe(400);
  expect([x(places(sim), 5), y(places(sim), 5)]).toEqual([400, -300]);
  sim.drop();
  expect(sim.held).toBe(false);
  expect(sim.step(1000)).toBeLessThan(1000);
});

it("holds nothing that is not there", () => {
  const sim = createSim(WEB);
  sim.pin(WEB.n, 0, 0);
  sim.pin(-1, 0, 0);
  sim.pin(3, Number.NaN, 0);
  expect(sim.held).toBe(false);
});

it("refuses a link to a mark that is not there", () => {
  expect(() => createSim(linked(2, [[0, 2]]))).toThrow(RangeError);
  expect(() => createSim({ ...linked(3, []), pos: new Float32Array(4) })).toThrow(RangeError);
});
