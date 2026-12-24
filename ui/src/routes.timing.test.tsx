import { act } from "@testing-library/react";
import type { RouteObject } from "react-router";
import { expect, test } from "vitest";
import {
  organizationAt,
  personAt,
  profileAt,
  settingsAt,
  TODAY,
  threadAt,
} from "./frame/addresses";
import { routes } from "./routes";
import type { Store } from "./store/Store";
import { openApp } from "./test/app";
import { FRAME, medianOf, stepsWithinBudget, withinBudget } from "./test/budget";

/** A screen that is there within a tenth of a second is felt to be there at once. */
const SWITCH = 100;
const PEOPLE = "/people";

/** The paths of the screens. One that only leads to another draws nothing. */
const pathsOf = (table: readonly RouteObject[]): string[] =>
  table.flatMap(({ index, path = "", lazy, children }) => [
    ...(index || lazy ? [path] : []),
    ...pathsOf(children ?? []),
  ]);

/** The one with the most conversations. */
function longest<One extends { readonly id: number }>(
  all: readonly One[] = [],
  view: (id: number) => { readonly conversations_total: number } | undefined,
): number {
  const lengths = all.map(({ id }) => ({ id, length: view(id)?.conversations_total ?? 0 }));
  return lengths.reduce((most, one) => (one.length > most.length ? one : most)).id;
}

function addressesOf({ read }: Store, person: number): string[] {
  const thread = longest(
    read("list_threads", {}).data?.threads,
    (id) => read("get_thread", { thread: id }).data,
  );
  const organization = longest(
    read("list_organizations", { limit: 5000 }).data?.organizations,
    (id) => read("get_organization", { organization: id }).data,
  );
  const pages: Readonly<Record<string, readonly string[]>> = {
    "people/:id": [personAt(person), profileAt(person)],
    "threads/:id": [threadAt(thread)],
    "organizations/:id": [organizationAt(organization)],
    "settings/:tab": [settingsAt("circles"), settingsAt("agents"), settingsAt("data")],
  };
  return pathsOf(routes)
    .filter((path) => path !== "/gallery")
    .flatMap((path) => {
      const at = pages[path] ?? [`/${path}`];
      if (at.some((one) => one.includes(":"))) throw new Error(`Say which page of ${path} to open`);
      return at;
    });
}

test("every screen, opened and changed under him, on ten years", { timeout: 120_000 }, async () => {
  const { router, store } = await openApp("/", { book: "large" });
  const person = longest(
    store.read("list_people", { limit: 5000 }).data?.people,
    (id) => store.read("get_person", { person: id }).data,
  );
  const addresses = addressesOf(store, person);
  expect(addresses).toEqual(expect.arrayContaining([TODAY, PEOPLE, settingsAt("data")]));
  const go = (at: string) => act(() => router.navigate(at));
  // The address book is another one each time, so nothing is known from the time before.
  const write = () =>
    act(
      () =>
        void store.run("log_conversation", { with: [person], how: "call", said: "All goes on." }),
    );

  for (const at of addresses) {
    await stepsWithinBudget(
      `A switch to ${at}`,
      SWITCH,
      Array.from({ length: 12 }, () => () => go(at)),
      async () => {
        // From the longest list there is.
        await go(at === PEOPLE ? TODAY : PEOPLE);
        write();
      },
    );
    expect(document.querySelector("main h1")).not.toBeNull();
    withinBudget(`A write, drawn on ${at}`, FRAME, () =>
      medianOf(Array.from({ length: 12 }, () => write)),
    );
  }
});
