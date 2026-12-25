import type { Page } from "playwright-core";
import { describe, expect, test } from "vitest";
import { focused, openPlace, settled, shared, withChromium } from "./chromium";

const open = withChromium();
const dialog = (page: Page, name: string) => page.locator(`dialog[open][aria-label="${name}"]`);

/** Each screen with a list, what Down goes to, and what one more Down does. */
const SCREENS: readonly (readonly [at: string, first: string, second: string])[] = [
  ["/", "Paul Stern", "Nora Blum"],
  ["/calendar", "Tue 22 Dec, add an event", "Tue 29 Dec, add an event"],
  ["/promises", "Send her the name of the oven maker", "Measure the kitchen"],
  ["/promises?tab=kept", "", ""],
  ["/threads", "The spring concert", "The spring concert"],
  ["/threads/16", "Nora Blum", "Ivo Lund"],
  ["/people", "Jan Vos", "Nora Blum"],
  ["/people?circle=1", "Ivo Lund", "Ivo Lund"],
  ["/people/9", "Send her the name of the oven maker", "Bring the book about rye"],
  ["/people/14?tab=about", "Editor", "Music teacher"],
  ["/organizations", "Hill School", "North Press"],
  ["/organizations/7", "Ivo Lund", "Paul Stern"],
  ["/organizations/7?tab=conversations", "", ""],
  ["/network", "", ""],
  ["/settings/circles", "Edit Work", "Edit Workshop"],
  ["/settings/agents", "", ""],
  ["/settings/data", "", ""],
];

const ALT = ["Today", "Calendar", "Promises", "Threads", "People", "Organizations", "Network"];

test("the keys work on every screen", async () => {
  const wrong = await shared(
    SCREENS,
    () => open("known"),
    async (page, [at, first, second]) => {
      const found: string[] = [];
      const say = (key: string, what: string) => found.push(`${at}: ${key}: ${what}`);
      const address = () => page.evaluate("location.hash");
      await openPlace(page, { at });
      const before = await address();
      for (const [key, name] of [
        ["Control+k", "Search"],
        ["n", "Log a conversation"],
      ] as const) {
        await page.keyboard.press(key);
        await dialog(page, name)
          .waitFor({ timeout: 3000 })
          .catch(() => say(key, "opens nothing"));
        await page.keyboard.press("Escape");
        await page.locator("dialog[open]").waitFor({ state: "detached" });
        if ((await address()) !== before) say("Escape", `leads to ${await address()}`);
      }
      for (const name of [first, second]) {
        await page.keyboard.press("ArrowDown");
        const now = await focused(page);
        if (name && now !== name) say("ArrowDown", `goes to “${now}”`);
      }
      for (const [index, name] of ALT.entries()) {
        await page.keyboard.press(`Alt+Digit${index + 1}`);
        await page
          .locator("main h1", { hasText: name })
          .waitFor({ timeout: 3000 })
          .catch(() => say(`Alt ${index + 1}`, "does not lead there"));
        if ((await focused(page)) === "") say(`Alt ${index + 1}`, "nothing has the focus");
      }
      return found;
    },
  );
  expect(wrong).toEqual([]);
});

interface Saved {
  readonly book?: "known" | "empty";
  readonly at: string;
  readonly press: readonly string[];
  readonly type: string;
  /** What has the focus then: what opened the form, or what took its place. */
  readonly focus: string;
}

const FORMS: readonly Saved[] = [
  { at: "/people?circle=1", press: ["Add a person"], type: "Rosa Klein", focus: "Add a person" },
  { at: "/people/9", press: ["Log a conversation"], type: "An oven.", focus: "Log a conversation" },
  { at: "/people/9", press: ["Add a promise"], type: "Bring plates", focus: "Add a promise" },
  { at: "/people/9", press: ["Edit Lea Petit"], type: "Lea Roy", focus: "Edit Lea Roy" },
  {
    at: "/people/9",
    press: ["Add something to keep in mind"],
    type: "Likes rye.",
    focus: "Add something to keep in mind",
  },
  { at: "/people?circle=1", press: ["Change the rhythm"], type: "25", focus: "Change the rhythm" },
  {
    at: "/organizations",
    press: ["Add an organization"],
    type: "Old Mill",
    focus: "Add an organization",
  },
  { at: "/organizations/7", press: ["Edit details"], type: "50 people", focus: "Edit details" },
  { at: "/settings/circles", press: ["Add a circle"], type: "Friends", focus: "Add a circle" },
  { at: "/settings/circles", press: ["Edit Work"], type: "Clients", focus: "Edit Clients" },
  // On the first day the button that opened the form goes away with what it stood in.
  { book: "empty", at: "/", press: ["Add a person"], type: "Rosa Klein", focus: "Today" },
  { book: "empty", at: "/people", press: ["Add a person"], type: "Rosa Klein", focus: "People" },
  {
    book: "empty",
    at: "/promises",
    press: ["Add a person"],
    type: "Rosa Klein",
    focus: "Add a promise",
  },
  {
    book: "empty",
    at: "/threads",
    press: ["Add a person"],
    type: "Rosa Klein",
    focus: "Start a thread",
  },
  {
    book: "empty",
    at: "/calendar",
    press: ["Add a person"],
    type: "Rosa Klein",
    focus: "Calendar",
  },
  {
    book: "empty",
    at: "/organizations",
    press: ["Add an organization"],
    type: "Old Mill",
    focus: "Organizations",
  },
  {
    book: "empty",
    at: "/settings/circles",
    press: ["Add a circle"],
    type: "Choir",
    focus: "Add a circle",
  },
];

describe.concurrent("Ctrl Enter saves, and the focus is not lost", () => {
  test.each(
    FORMS.map((form) => [`${form.book ?? "known"}: ${form.at} › ${form.press[0]}`, form] as const),
  )("%s", async (_, { book = "known", at, press: names, type, focus }) => {
    const page = await open(book);
    await openPlace(page, { at, press: names });
    await page.locator("main form, dialog[open]").last().waitFor();
    await page.keyboard.press("Control+a");
    await page.keyboard.type(type);
    await page.keyboard.press("Control+Enter");
    await page.locator("form").waitFor({ state: "detached" });
    expect(await settled(page, focus)).toBe(focus);
    await page.close();
  });
});

test("the first agent leaves the focus on the next thing", async () => {
  const page = await open("empty");
  await openPlace(page, { at: "/settings/agents", press: ["Add an agent"] });
  await page.keyboard.type("Notes");
  await page.keyboard.press("Control+Enter");
  await page.getByRole("button", { name: "Done" }).waitFor();
  expect(await focused(page)).not.toBe("");
  await page.keyboard.press("Escape");
  expect(await settled(page, "What Notes may do")).toBe("What Notes may do");
});

test("nothing moves by itself for someone who asked for less motion, nor for anyone else", async () => {
  const page = await open("known");
  await openPlace(page, { at: "/people/9", press: ["Log a conversation"] });
  await page.locator("dialog[open]").waitFor();
  const moving = await page.evaluate(
    () =>
      [...document.querySelectorAll("*")].filter((one) => {
        const { transitionDuration, animationName, scrollBehavior } = getComputedStyle(one);
        return transitionDuration !== "0s" || animationName !== "none" || scrollBehavior !== "auto";
      }).length,
  );
  expect(moving).toBe(0);
});
