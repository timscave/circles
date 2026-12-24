// @vitest-environment node

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fillKnown, NOW } from "../mock/known";
import { StandIn } from "../mock/StandIn";
import { mockModule } from "../test/module";
import { Network } from "../test/Network";
import { Rules } from "./rules";
import { Store } from "./Store";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const settled = () => vi.advanceTimersByTimeAsync(0);

/** The known address book behind a network that moves when it is told to. */
async function open({ fixed = true } = {}) {
  const module = await mockModule();
  const standIn = await StandIn.start(module, { now: NOW, fixed });
  fillKnown(standIn);
  const network = new Network(standIn);
  const store = new Store(await Rules.start(module), network, standIn.snapshot());
  const finish = async () => {
    await settled();
    network.arrive();
    network.answer();
    await settled();
  };
  return { network, store, finish };
}

const people = (store: Store) => store.read("list_people", { limit: 100 }).data?.people ?? [];

test("a person is used before the server has numbered them, and keeps the number they had", async () => {
  const { store, finish } = await open();
  const added = store.run("add_person", { name: "Olga Brandt", role: "Potter" });
  const id = added.result?.record ?? 0;
  expect(id).toBeLessThan(0);
  const logged = store.run("log_conversation", { with: [id], how: "call", said: "Hello." });
  expect(logged.problem).toBeUndefined();
  await finish();
  await finish();
  expect((await logged.answer).problem).toBeUndefined();
  const real = (await added.answer).result?.record;
  expect(real).toBeGreaterThan(0);
  // Their page was opened on the number of the page, and goes on.
  const { data } = store.read("get_person", { person: id });
  expect(data).toMatchObject({ id: real, name: "Olga Brandt", last: { said: "Hello." } });
});

test("a write is sent again with the same key, and done once", async () => {
  const { network, store, finish } = await open();
  const { version } = store.status();
  const { answer } = store.run("add_circle", { name: "Choir" });
  await settled();
  network.arrive();
  network.lose();
  await vi.advanceTimersByTimeAsync(250);
  await finish();
  expect((await answer).result?.did).toBe("Added Choir, no rhythm.");
  expect(network.now().version).toBe(version + 1);
});

test("a refusal of the server takes the write back and is said in its words", async () => {
  const { network, store, finish } = await open();
  const before = people(store);
  network.writeThere({ name: "add_person", input: { name: "Olga Brandt" } });
  const { result, answer } = store.run("add_person", { name: "Olga Brandt" }, { quiet: true });
  expect(result?.did).toBe("Added Olga Brandt.");
  expect(people(store)).toHaveLength(before.length + 1);
  await finish();
  const { problem } = await answer;
  expect(problem?.code).toBe("exists");
  expect(store.notice()).toMatchObject({ message: problem?.message, refused: true });
  expect(people(store)).toHaveLength(before.length);
});

test("what the rules refuse is not sent, and a form may keep it to itself", async () => {
  const { network, store } = await open();
  const { problem } = store.run("add_circle", { name: "work" }, { quiet: true });
  expect(problem?.code).toBe("exists");
  expect(store.notice()).toBeUndefined();
  store.run("add_circle", { name: "work" });
  expect(store.notice()).toMatchObject({ message: problem?.message, refused: true });
  expect(network.arrive()).toBe(false);
});

test("a form opened before somebody else's change is refused, and one after its own is not", async () => {
  const { network, store, finish } = await open();
  const lea = { person: "Lea Petit" };
  store.run("edit_person", { ...lea, city: "Bruges" });
  // The first is on its way, and the second form shows it already.
  const own = store.run("edit_person", { ...lea, city: "Ghent" }, { basedOn: store.seen() });
  await finish();
  await finish();
  expect((await own.answer).problem).toBeUndefined();

  const basedOn = store.seen();
  network.writeThere({ name: "edit_person", input: { ...lea, city: "Antwerp" } });
  const late = store.run("edit_person", { ...lea, city: "Bruges" }, { basedOn });
  await finish();
  expect((await late.answer).problem?.code).toBe("stale");
});

test("a write that nobody answers is said to be unsaved, then to be done", async () => {
  const { network, store, finish } = await open();
  store.run("add_circle", { name: "Choir" });
  expect(store.notice()).toMatchObject({ message: "Added Choir, no rhythm.", refused: false });
  await settled();
  for (const wait of [250, 500, 1000]) {
    network.lose();
    await vi.advanceTimersByTimeAsync(wait);
  }
  expect(store.notice()?.refused).toBe(false);
  network.lose();
  await settled();
  expect(store.notice()).toMatchObject({ message: "This is not saved yet.", refused: true });
  expect(store.waiting()).toBe(1);
  await vi.advanceTimersByTimeAsync(2000);
  await finish();
  expect(store.notice()).toMatchObject({ message: "Added Choir, no rhythm.", refused: false });
  expect(store.waiting()).toBe(0);
});

test("the stream that comes back sends what waits at once", async () => {
  const { network, store } = await open();
  network.event();
  network.cut();
  expect(store.connected()).toBe(false);
  store.run("add_circle", { name: "Choir" });
  await settled();
  for (const wait of [250, 500, 1000, 2000]) {
    network.lose();
    await vi.advanceTimersByTimeAsync(wait);
  }
  network.lose();
  await settled();
  expect(network.arrive()).toBe(false);
  network.event();
  await settled();
  expect(store.connected()).toBe(true);
  expect(network.arrive()).toBe(true);
});

test("another server is loaded again, and the page goes on showing until it is there", async () => {
  const { network, store } = await open();
  const before = people(store);
  network.writeThere({ name: "add_person", input: { name: "Olga Brandt" } });
  network.restart();
  await settled();
  expect(people(store)).toBe(before);
  network.arrive();
  network.answer();
  await settled();
  expect(people(store)).toHaveLength(before.length + 1);
});

test("an answer is the same object until it is another one", async () => {
  const { network, store } = await open();
  const circles = store.read("list_circles", {});
  const { turn } = store.status();
  network.event();
  network.writeThere({ name: "keep_promise", input: { promise: promiseOf(store) } });
  network.event();
  expect(store.status().turn).not.toBe(turn);
  expect(store.read("list_circles", {})).toBe(circles);
});
const promiseOf = (store: Store) => store.read("list_promises", {}).data?.you_promised[0]?.id ?? 0;

test("a new day is shown at midnight, and an event when its time has passed", async () => {
  vi.setSystemTime(new Date("2026-12-22T16:00:30"));
  const { store } = await open({ fixed: false });
  const today = () => store.read("get_today", {}).data;
  const rehearsal = () => today()?.to_meet.find((one) => one.event.what === "Rehearsal")?.event;
  expect(store.status().now).toBe("2026-12-22T16:00");
  const ahead = rehearsal();
  await vi.advanceTimersByTimeAsync(3 * 3_600_000);
  expect(rehearsal()).toBeDefined();
  expect(rehearsal()).not.toEqual(ahead);
  expect(today()?.day).toBe("Tue 22 Dec 2026");
  await vi.advanceTimersByTimeAsync(5 * 3_600_000);
  expect(today()?.day).toBe("Wed 23 Dec 2026");
  store.close();
});
