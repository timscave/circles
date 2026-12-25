import { describe, expect, test } from "vitest";
import { nameOf, PLACES } from "../src/test/places";
import { focused, openPlace, settled, shared, withChromium } from "./chromium";

const open = withChromium();

const adds = (at: string, ...press: string[]) => ({ at, press });
/** A form in place, a dialog or a panel, and what opens it. */
const OPENED = [
  ...PLACES.known.filter(
    ({ at, press: names }) => names && !at.includes("over=") && !at.startsWith("/calendar"),
  ),
  adds("/", "Edit: Jan Vos"),
  adds("/", "Log how it went: Coffee"),
  adds("/", "Tom Weiss > Log a conversation with Tom Weiss"),
  adds("/calendar", "Add an event"),
  adds("/calendar", "Tue 29 Dec, add an event"),
  adds("/promises", "Add a promise"),
  adds("/threads", "Start a thread"),
  adds("/threads/16", "Edit The spring concert"),
  adds("/threads/16", "Log a conversation"),
  adds("/threads/16", "Add an event"),
  adds("/people", "Add a person"),
  adds("/people/9", "Log a conversation"),
  adds("/people/9", "Add a promise"),
  adds("/people/9", "Send her the name of the oven maker"),
  adds("/organizations", "Add an organization"),
  adds("/organizations/7", "Edit North Press"),
  adds("/organizations/7", "Add someone here"),
];

test("what was opened has the focus, and Esc gives it back to what opened it", async () => {
  const wrong = await shared(
    OPENED,
    () => open("known"),
    async (page, place) => {
      // The buttons that show under the pointer are gone then: their line has it.
      const opener = place.press?.at(-1)?.split(" > ")[0] ?? "";
      await openPlace(page, place);
      await page.locator("main form, dialog[open]").last().waitFor();
      const inside = await focused(page);
      await page.keyboard.press("Escape");
      const after = await settled(page, opener);
      const isRight = inside !== "" && inside !== opener && after === opener;
      return isRight ? [] : [`${nameOf(place)}: “${inside}”, then “${after}”`];
    },
  );
  expect(wrong).toEqual([]);
});

/** Where it is done, what is pressed one after the other, and what has the focus then. */
const DONE: readonly (readonly [at: string, press: readonly string[], then: string])[] = [
  // A line that goes away gives it to the next one, and the last one to the part or the screen.
  ["/", ["Remove: Mina Roth", "Press again: Mina Roth"], "Jan Vos"],
  ["/", ["It did not happen: Coffee"], "Nora Blum"],
  ["/", ["Mark all as checked"], "Send her the name of the oven maker"],
  ["/", ["Tom Weiss > Wait a week: Tom Weiss"], "Nora Blum’s birthday"],
  ["/promises", ["Send the bill > Let it go: Send the bill"], "Send a price for the posters"],
  // One button takes the place of another.
  ["/threads/17", ["Open it again"], "Close the thread"],
  ["/threads/16", ["Close the thread", "Close it"], "Open it again"],
  // What is saved, and what is deleted.
  ["/people/9", ["Edit Lea Petit", "Save"], "Edit Lea Petit"],
  ["/people/9", ["Edit Lea Petit", "Delete Lea Petit", "Delete"], "People"],
  [
    "/people/9",
    ["Never call before noon: she bakes at night.", "Remove", "Press again to remove it"],
    "Add something to keep in mind",
  ],
  ["/organizations/7?over=organization&over.edit=7", ["Delete", "Delete"], "Organizations"],
  ["/settings/circles", ["Add a circle", "Cancel"], "Add a circle"],
  ["/settings/circles", ["Edit Work", "Save"], "Edit Work"],
  ["/settings/circles", ["Edit Work", "Delete the circle", "Delete"], "Edit Workshop"],
  ["/settings/agents", ["Remove Notes", "Remove"], "Add an agent"],
  // Another screen has it on its title.
  ["/people", ["Lea Petit"], "Lea Petit"],
  ["/people/9", ["People"], "People"],
  // In a form.
  ["/?over=log&over.with=9", ["Remove Lea Petit"], "With"],
  ["/?over=log", ["+ A promise", "Remove: A promise"], "+ A promise"],
];

describe.concurrent("what is done leaves the focus near it", () => {
  test.each(DONE.map((row) => [`${row[0]} › ${row[1].join(" › ")}`, ...row] as const))(
    "%s",
    async (_, at, names, then) => {
      const page = await open("known");
      await openPlace(page, { at, press: names });
      expect(await settled(page, then)).toBe(then);
      await page.close();
    },
  );
});

test("the pointer leaves no line marked behind it", async () => {
  const page = await open("known");
  const shown = page.locator(".line-actions:visible");
  await page.getByRole("link", { name: "Tom Weiss" }).first().hover();
  expect(await shown.count()).toBe(1);
  await page.getByRole("button", { name: "Wait a week: Tom Weiss" }).click();
  await page.locator("main h1").hover();
  expect(await focused(page)).not.toBe("");
  expect(await shown.count()).toBe(0);
  await page.close();
});

test("Tab goes on from a field that has its suggestions open, a long list or a short one", async () => {
  for (const book of ["known", "large"] as const) {
    const page = await open(book, "/network");
    await page.getByRole("combobox", { name: "Find a person" }).focus();
    await page.getByRole("listbox").waitFor();
    await page.keyboard.press("Tab");
    await page.getByRole("listbox").waitFor({ state: "detached" });
    expect(await focused(page)).toMatch(/^(Work|Clients), \d+ people$/);
    await page.close();
  }
});
