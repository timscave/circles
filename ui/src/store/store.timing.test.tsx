import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { MemoryRouter } from "react-router";
import { beforeAll, expect, onTestFinished, test } from "vitest";
import { NOW } from "../mock/known";
import { MockServer } from "../mock/MockServer";
import { StandIn } from "../mock/StandIn";
import { medianOf, withinBudget } from "../test/budget";
import { mockModule } from "../test/module";
import { useRead } from ".";
import { StoreContext } from "./context";
import { Rules } from "./rules";
import { Store } from "./Store";

/** From a key to what it draws, and from a write to the screen that shows it. */
const FRAME = 16;
/** A read that a screen opens with. */
const READ = 16;
/** Everyone at once, without a page. */
const WHOLE = 50;
/** Of the second and a half from a cold start to Today. */
const LOAD = 300;

let server: MockServer;
let snapshot: Uint8Array;
beforeAll(async () => {
  const standIn = await StandIn.start(await mockModule(), {
    now: NOW,
    fixed: true,
    sample: "large",
  });
  server = new MockServer(standIn);
  snapshot = standIn.snapshot();
}, 60_000);

const newRules = async () => Rules.start(await mockModule());

const steps = (count: number, step: (at: number) => void) =>
  Array.from({ length: count + 5 }, (_, at) => () => step(at));

test("loading ten years", async () => {
  const fresh = [await newRules(), await newRules(), await newRules()];
  withinBudget(`Loading ${Math.round(snapshot.length / 1024)} KB`, LOAD, () => {
    const rules = fresh.pop();
    const before = performance.now();
    rules?.load(snapshot);
    return performance.now() - before;
  });
});

const PERSON = 700;
const READS: readonly (readonly [string, object])[] = [
  ["get_today", {}],
  ["get_calendar", { view: "month" }],
  ["list_promises", {}],
  ["list_threads", {}],
  ["get_person", { person: PERSON }],
  ["list_conversations", { person: PERSON }],
  ["list_people", { limit: 5000 }],
  ["list_people", { limit: 5000, filter: "an" }],
  ["list_organizations", { limit: 5000 }],
  ["list_organizations", { limit: 5000, filter: "mi" }],
  ["get_organization", { organization: 9 }],
  ["list_circles", {}],
  ["get_network", { organizations: false }],
  ["get_network", { organizations: true }],
  ["list_forces", { organizations: true }],
  ["list_links", { person: PERSON, organizations: true }],
  ["search", { text: "s" }],
  ["search", { text: "budget app" }],
  ["search", { text: "nothing has this" }],
  ["find_names", { kind: "people", text: "a" }],
  ["find_names", { kind: "organizations", text: "" }],
];

test("every read of a screen", async () => {
  const rules = await newRules();
  rules.load(snapshot);
  for (const [name, input] of READS) {
    const question = { read: { name, input } };
    expect(rules.ask(question), name).toHaveProperty("data");
    const budget = "limit" in input && !("filter" in input) ? WHOLE : READ;
    withinBudget(`${name} ${JSON.stringify(input)}`, budget, () =>
      medianOf(steps(20, () => void rules.ask(question))),
    );
  }
});

async function draw(what: ReactNode) {
  const store = new Store(await newRules(), server, snapshot);
  onTestFinished(() => store.close());
  render(
    <StoreContext value={store}>
      <MemoryRouter>{what}</MemoryRouter>
    </StoreContext>,
  );
  return store;
}

/** The two that ask the rules at each key, drawn as plainly as can be. */
function Searching() {
  const [typed, setTyped] = useState("");
  const found = useRead("search", { text: typed }).data;
  return (
    <>
      <input aria-label="Search" value={typed} onChange={(event) => setTyped(event.target.value)} />
      {found?.groups.map(({ kind, total, hits }) => (
        <ul key={kind} aria-label={kind}>
          <li>{total}</li>
          {hits.map((hit) => (
            <li key={hit.id}>
              {[...hit.title, ...hit.text].map((part) => part.text)} {hit.end}
            </li>
          ))}
        </ul>
      ))}
    </>
  );
}

function Naming() {
  const [typed, setTyped] = useState("");
  const found = useRead("find_names", { kind: "people", text: typed }).data;
  return (
    <>
      <input aria-label="Name" value={typed} onChange={(event) => setTyped(event.target.value)} />
      <ul>
        {found?.found.map((one) => (
          <li key={one.id}>{one.name}</li>
        ))}
      </ul>
    </>
  );
}

test.each([
  ["search", "Search", <Searching key="s" />],
  ["find_names", "Name", <Naming key="n" />],
])("a keystroke of %s", async (name, label, field) => {
  await draw(field);
  const typed = "the budget is app";
  withinBudget(`A keystroke of ${name}, drawn`, FRAME, () =>
    medianOf(
      steps(typed.length - 5, (at) => {
        fireEvent.change(screen.getByLabelText(label), {
          target: { value: typed.slice(0, at + 1) },
        });
      }),
    ),
  );
});

function Person() {
  const { data } = useRead("get_person", { person: PERSON });
  const counts = useRead("get_today", { limit: 0 }).data?.counts;
  return (
    <p>
      {data?.last?.said} {counts?.beside_today}
    </p>
  );
}

test("a write, shown", async () => {
  const store = await draw(<Person />);
  let said = 0;
  withinBudget("A write, shown", FRAME, () =>
    medianOf(
      steps(15, () => {
        said += 1;
        const input = { with: [PERSON], how: "call" as const, said: `Number ${said}.` };
        act(() => void store.run("log_conversation", input));
      }),
    ),
  );
  expect(screen.getByText(new RegExp(`^Number ${said}\\.`))).toBeDefined();
});
