import { expect, it } from "vitest";
import { webOf } from "../../../test/webs";
import { createHost, type HostIn, type HostOut, RATE, RATE_HELD } from "./host";
import { createSim, type Sim } from "./sim";

const WEB = webOf(100);
const BYTES = WEB.n * 8;
const init = (gen = 1, unseen = false): HostIn => ({ t: "init", gen, unseen, ...WEB });

/** A host with a clock of its own, which goes on when it is told, or by `cost` with each tick. */
function hosted({ cost = 0 } = {}) {
  let now = 0;
  let waiting: { at: number; fn: () => void }[] = [];
  let sim: Sim | undefined;
  const said: HostOut[] = [];
  const chunks: { ticks: number; ms: number }[] = [];
  const tell = createHost({
    createSim: (graph) => {
      const made = createSim(graph);
      const step = made.step.bind(made);
      made.step = (most) => {
        const did = step(most);
        now += did * cost;
        return did;
      };
      sim = made;
      return made;
    },
    now: () => now,
    schedule: (fn, ms) => waiting.push({ at: now + ms, fn }),
    post: (msg) => said.push(msg),
  });
  const ticks = () => sim?.ticks ?? 0;
  const wait = (ms: number) => {
    const until = now + ms;
    for (;;) {
      const next = waiting.toSorted((one, other) => one.at - other.at)[0];
      if (!next || next.at > until) break;
      waiting = waiting.filter((one) => one !== next);
      now = Math.max(now, next.at);
      const [began, before] = [now, ticks()];
      next.fn();
      if (ticks() > before) chunks.push({ ticks: ticks() - before, ms: now - began });
    }
    now = Math.max(now, until);
  };
  const frames = () => said.filter((msg) => msg.t === "frame");
  return { tell, wait, said, frames, chunks, ticks, sim: () => sim, isIdle: () => !waiting.length };
}

it("ticks by the clock, and half as fast while a mark is held", () => {
  const host = hosted();
  host.tell(init());
  host.wait(500);
  expect(Math.abs(host.ticks() - RATE / 2)).toBeLessThanOrEqual(1);
  host.tell({ t: "pin", i: 3, x: 0, y: 0 });
  const before = host.ticks();
  host.wait(500);
  expect(Math.abs(host.ticks() - before - RATE_HELD / 2)).toBeLessThanOrEqual(1);
});

it("settles unseen as fast as it can", () => {
  const host = hosted();
  host.tell(init(1, true));
  host.wait(20);
  expect(host.sim()?.live).toBe(false);
  expect(host.said.at(-1)).toEqual({ t: "rest", gen: 1 });
});

it("hears what it is told every 8 ms, on a slow machine too", () => {
  const host = hosted({ cost: 3 });
  host.tell(init());
  host.wait(500);
  for (const { ms } of host.chunks) expect(ms).toBeLessThanOrEqual(9);
  expect(Math.abs(host.ticks() - RATE / 2)).toBeLessThanOrEqual(3);
});

it("lets go of the ticks it is too far behind with", () => {
  const host = hosted({ cost: 10 });
  host.tell(init());
  host.wait(1000);
  expect(host.ticks()).toBeGreaterThan(90);
  for (const { ticks } of host.chunks) expect(ticks).toBe(1);
});

it("stops at rest and says so, and goes on for a mark that is held", () => {
  const host = hosted();
  host.tell(init(4));
  host.wait(2000);
  expect(host.isIdle()).toBe(true);
  expect(host.said.at(-1)).toEqual({ t: "rest", gen: 4 });
  host.tell({ t: "pin", i: 0, x: 50, y: 50 });
  host.wait(3000);
  expect(host.sim()?.live).toBe(true);
  host.tell({ t: "drop" });
  host.wait(3000);
  expect(host.isIdle()).toBe(true);
});

it("stops when it is paused, and goes on from there", () => {
  const host = hosted();
  host.tell(init());
  host.wait(100);
  host.tell({ t: "pause" });
  host.wait(1000);
  const before = host.ticks();
  expect(host.isIdle()).toBe(true);
  host.tell({ t: "resume" });
  host.wait(100);
  expect(Math.abs(host.ticks() - before - RATE / 10)).toBeLessThanOrEqual(1);
});

it("fills the buffer it is handed with the places, and hands it back", () => {
  const host = hosted();
  host.tell(init(2));
  host.wait(50);
  const buf = new ArrayBuffer(BYTES);
  host.tell({ t: "frame", gen: 2, buf });
  host.wait(10);
  const [frame] = host.frames();
  expect(frame).toMatchObject({ gen: 2, filled: true, live: true });
  expect(frame?.buf).toBe(buf);
  expect(new Float32Array(buf).some((one) => one !== 0)).toBe(true);
});

it("answers at once when it is at rest", () => {
  const host = hosted();
  host.tell(init());
  host.wait(2000);
  host.tell({ t: "frame", gen: 1, buf: new ArrayBuffer(BYTES) });
  expect(host.frames().at(-1)).toMatchObject({ filled: true, live: false });
  expect(host.isIdle()).toBe(true);
});

it("does not fill the buffer of another web, nor one that is too short", () => {
  const host = hosted();
  host.tell(init(3));
  host.wait(2000);
  host.tell({ t: "frame", gen: 2, buf: new ArrayBuffer(BYTES) });
  host.tell({ t: "frame", gen: 3, buf: new ArrayBuffer(8) });
  expect(host.frames().map(({ gen, filled }) => [gen, filled])).toEqual([
    [2, false],
    [3, false],
  ]);
});
