// @vitest-environment node

import fc from "fast-check";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Writes } from "../api/generated";
import { StandIn } from "../mock/StandIn";
import { mockModule } from "../test/module";
import { Network } from "../test/Network";
import { Rules } from "./rules";
import { Store } from "./Store";
import type { WriteName } from "./server";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const NOW = "2026-12-22T14:30";

/** Few of everything, so that writes often meet. */
const SET_UP: readonly (readonly [WriteName, object])[] = [
  ["add_circle", { name: "Work", every: 30 }],
  ["add_circle", { name: "Garden" }],
  ["add_person", { name: "Lea Petit", circles: ["Work"] }],
  ["add_person", { name: "Tom Weiss", circles: ["Garden"] }],
  ["add_person", { name: "Nora Blum" }],
  ["add_fact", { person: "Lea Petit", kind: "interest", text: "Choirs" }],
  ["add_fact", { person: "Tom Weiss", kind: "interest", text: "Roses" }],
  ["start_thread", { title: "The spring concert", with: ["Nora Blum"] }],
  ["add_event", { what: "Coffee", with: ["Tom Weiss"], on: "2026-12-20" }],
  [
    "log_conversation",
    { with: ["Lea Petit"], how: "call", said: "First.", promises: [{ owes: "you", what: "Call" }] },
  ],
];

const DOINGS = [
  "log",
  "log",
  "log with someone new",
  "add person",
  "rename",
  "delete person",
  "rhythm",
  "circle",
  "promise",
  "keep",
  "edit talk",
  "remove talk",
  "thread",
  "close",
  "event",
  "missed",
  "fact",
  "fact",
  "edit fact",
  "remove fact",
] as const;

/** What somebody may do. The numbers choose among the records there are when it is done. */
const doing = fc.record({
  what: fc.constantFrom(...DOINGS),
  which: fc.nat({ max: 5 }),
  other: fc.nat({ max: 5 }),
});
type Doing = typeof doing extends fc.Arbitrary<infer T> ? T : never;

interface Fact {
  readonly entry: number;
  readonly text: string;
}
interface Line {
  readonly id: number;
  readonly said?: string;
  readonly facts?: readonly Fact[];
}
type Kind = "circles" | "people" | "threads" | "events" | "conversations" | "promises";
interface Book extends Readonly<Record<Kind, readonly Line[]>> {
  readonly version: number;
}

const factsOf = (book: Book) =>
  book.people.flatMap(({ id, facts = [] }) => facts.map((fact) => ({ person: id, ...fact })));
/** What a fact was called when it was written. Each edit adds a star. */
const firstText = (text: string) => text.replaceAll("*", "");

/** The operation and its input, for the records its author sees. Some of these are refused. */
function written({ what, which, other }: Doing, book: Book, said: string) {
  const pick = (kind: Kind, at = which) => book[kind][at % book[kind].length]?.id ?? 0;
  const write = <Name extends WriteName>(name: Name, input: Writes[Name]) => ({ name, input });
  const person = pick("people");
  const name = `Person ${other}`;
  switch (what) {
    case "log":
      return write("log_conversation", {
        with: [...new Set([person, pick("people", other)])],
        how: "call",
        said,
        ...(other % 3 === 0 && { thread: pick("threads") }),
        promises: other % 2 ? [{ owes: "you", what: `Promise ${other}`, person }] : [],
      });
    case "log with someone new":
      return write("log_conversation", { with: [person], new_people: [name], how: "email", said });
    case "add person":
      return write("add_person", {
        name,
        circles: [pick("circles")],
        conversation: { how: "in_person", said },
      });
    case "rename":
      return write("edit_person", { person, name });
    case "delete person":
      return write("delete_person", { person });
    case "rhythm":
      return write("set_rhythm", { person, every: other + 1 });
    case "circle":
      return write("edit_circle", { circle: pick("circles"), every: other + 1 });
    case "promise":
      return write("add_promise", { with: [person], owes: "them", what: `Promise ${other}` });
    case "keep":
      return write("keep_promise", { promise: pick("promises") });
    case "edit talk":
      return write("edit_conversation", {
        conversation: pick("conversations"),
        with: [person],
        on: "2026-12-21",
      });
    case "remove talk":
      return write("remove_conversation", { conversation: pick("conversations") });
    case "thread":
      return write("start_thread", { title: `Thread ${other}`, with: [person], every: 7 });
    case "close":
      return write("close_thread", { thread: pick("threads"), outcome: "landed" });
    case "event":
      return write("add_event", { what: "Lunch", with: [person], on: "2026-12-22", at: "15:00" });
    case "missed":
      return write("event_did_not_happen", { event: pick("events") });
    case "fact":
      return write("add_fact", { person, kind: "interest", text: said });
    case "edit fact":
    case "remove fact": {
      const facts = factsOf(book);
      const { text, ...fact } = facts[which % facts.length] ?? { person, entry: 0, text: "" };
      return what === "edit fact"
        ? write("edit_fact", { person: fact.person, entry: fact.entry, text: `${text}*` })
        : write("remove_entry", { person: fact.person, entry: fact.entry });
    }
  }
}

const at = fc.nat({ max: 5 });
const net = (what: "arrive" | "answer" | "event" | "lose" | "cut" | "restart" | "wait") =>
  fc.record({ net: fc.constant(what), at });
const step = fc.oneof(
  { weight: 7, arbitrary: fc.record({ who: fc.constant("page"), doing, seen: fc.boolean() }) },
  { weight: 4, arbitrary: fc.record({ who: fc.constant("other"), doing }) },
  { weight: 5, arbitrary: net("arrive") },
  { weight: 5, arbitrary: net("answer") },
  { weight: 5, arbitrary: net("event") },
  { weight: 2, arbitrary: net("lose") },
  { weight: 1, arbitrary: net("cut") },
  { weight: 1, arbitrary: net("restart") },
  { weight: 2, arbitrary: net("wait") },
);

interface Held {
  readonly confirmed: Book;
  readonly shown: Book;
  readonly waiting: readonly { readonly number: number; readonly call: object }[];
}

/** The waiting writes done again on what is confirmed, by rules that saw nothing else. */
async function onTop({ confirmed, waiting }: Held): Promise<Book> {
  const rules = await Rules.start(await mockModule());
  const start = { at: "", now: NOW, book: confirmed };
  rules.load(new TextEncoder().encode(JSON.stringify(start)));
  for (const { number, call } of waiting) rules.ask({ write: { number, call } });
  return rules.must<Held>('"held"').shown;
}

/** The number of the write that made a record or an entry in the page, for a number it gave. */
function makerOf(given: number): number | undefined {
  if (given < 0) return Math.trunc(-given / 1_000_000);
  return given >= 1_000_000_000 ? Math.trunc((given - 1_000_000_000) / 1000) : undefined;
}

const settled = () => vi.advanceTimersByTimeAsync(0);

async function open() {
  const module = await mockModule();
  const standIn = await StandIn.start(module, { now: NOW, fixed: true });
  for (const [name, input] of SET_UP) standIn.mustWrite({ name, input: { ...input } });
  const network = new Network(standIn);
  const page = await Rules.start(module);
  const store = new Store(page, network, standIn.snapshot());
  return {
    network,
    store,
    held: () => page.must<Held>('"held"'),
    heldText: () => page.text('"held"'),
  };
}

test("after any writes and any network, the page holds what the server holds", async () => {
  const tally = {
    runs: 0,
    shown: 0,
    refusedHere: 0,
    refusedThere: 0,
    done: 0,
    others: 0,
    behind: 0,
    removed: 0,
  };
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 5, maxLength: 60 }), async (steps) => {
      const { network, store, held, heldText } = await open();
      const outcomes: Promise<void>[] = [];
      /** What became of each write of the page, by its number. */
      const became = new Map<number, "done" | "refused">();
      /** The facts he removed, with the version that did it. */
      const removed: { readonly version: number; readonly text: string }[] = [];
      let number = 0;

      let checked = "";
      const check = async () => {
        // Many steps move nothing, and the same state would be checked again.
        const text = heldText();
        if (text === checked) return;
        checked = text;
        const now = held();
        expect(now.confirmed, "what is confirmed is what the server had then").toEqual(
          JSON.parse(network.history.get(now.confirmed.version) ?? "null"),
        );
        expect(now.shown, "what is shown is that with the waiting writes").toEqual(
          await onTop(now),
        );
        const said = now.shown.conversations.map((one) => one.said);
        expect(new Set(said).size, "a write shows twice").toBe(said.length);
        if (now.waiting.length > 0) tally.behind += 1;
      };

      for (const one of steps) {
        if ("doing" in one) {
          const other = one.who === "other";
          const book = other ? network.now<Book>() : held().shown;
          number += other ? 0 : 1;
          const said = other ? `Theirs, ${tally.others}.` : `His, ${number}.`;
          const { name, input } = written(one.doing, book, said);
          if (other) {
            // The number of one that is gone may be given again, which is #92.
            if (name === "remove_entry") continue;
            network.writeThere({ name, input: { ...input } });
            tally.others += 1;
          } else {
            const own = number;
            const sent = store.run(
              name,
              input,
              "seen" in one && one.seen ? { basedOn: store.seen() } : {},
            );
            tally[sent.problem ? "refusedHere" : "shown"] += 1;
            outcomes.push(
              sent.answer.then(({ problem, result }) => {
                became.set(own, problem ? "refused" : "done");
                if (result && name === "remove_entry") {
                  const { person, entry } = input as Writes["remove_entry"];
                  const meant = factsOf(book).find(
                    (fact) => fact.person === person && fact.entry === entry,
                  );
                  removed.push({ version: result.version, text: firstText(meant?.text ?? "") });
                }
                if (sent.problem) return;
                tally[problem ? "refusedThere" : "done"] += 1;
                if (problem?.message.includes("what it is about was not")) {
                  const given = Object.values(input).flat().map(Number);
                  const makers = given.map((one) => became.get(makerOf(one) ?? 0));
                  expect(makers, "refused for a record that was saved").toContain("refused");
                }
              }),
            );
          }
        } else if (one.net === "wait") await vi.advanceTimersByTimeAsync(5000);
        else network[one.net](one.at);
        await settled();
        await check();
      }

      // The network works again, and everything arrives.
      for (let quiet = 0; quiet < 2; ) {
        const moved = [network.arrive(), network.answer(), network.event()].includes(true);
        await vi.advanceTimersByTimeAsync(moved ? 0 : 5000);
        quiet = moved ? 0 : quiet + 1;
      }
      await Promise.all(outcomes);
      const now = held();
      expect(store.waiting()).toBe(0);
      expect(now.waiting).toEqual([]);
      expect(now.shown).toEqual(network.now());
      expect(store.status()).toMatchObject({ version: now.shown.version, lost: false });
      store.close();

      // Each was done once, however often it was sent.
      const talks = new Map<string, Set<number>>();
      for (const book of network.history.values()) {
        for (const { id, said = "" } of (JSON.parse(book) as Book).conversations) {
          talks.set(said, (talks.get(said) ?? new Set()).add(id));
        }
      }
      for (const [said, ids] of talks) expect(ids.size, said).toBe(1);
      // An edit or a removal reached the fact it was about.
      for (const text of network.history.values()) {
        const texts = factsOf(JSON.parse(text)).map((fact) => firstText(fact.text));
        expect(new Set(texts).size, "an edit reached another fact").toBe(texts.length);
      }
      for (const { version, text } of removed) {
        const left = factsOf(JSON.parse(network.history.get(version) ?? "null"));
        const texts = left.map((fact) => firstText(fact.text));
        expect(texts, "another fact was removed").not.toContain(text);
      }
      tally.removed += removed.length;
      for (const [own, end] of became) {
        if (end === "refused") expect(talks.has(`His, ${own}.`), "refused and done").toBe(false);
      }
      tally.runs += 1;
    }),
    { numRuns: Number(process.env.CIRCLES_RUNS ?? 200) },
  );
  console.info(JSON.stringify(tally));
  // It says nothing if nothing happened in it. The bounds are far under what chance gives: 200 runs
  // have 18 to 40 writes that the server refuses.
  expect(tally.done).toBeGreaterThan(tally.runs);
  expect(tally.refusedThere).toBeGreaterThan(tally.runs / 40);
  expect(tally.behind).toBeGreaterThan(tally.runs);
  expect(tally.removed).toBeGreaterThan(0);
  // Seconds on a free machine. The limit is there to stop one that hangs, on a busy machine too.
}, 120_000);
