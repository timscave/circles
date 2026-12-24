import { existsSync } from "node:fs";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, inject } from "vitest";
import type { Place } from "../src/test/places";

/** The browser of this machine, or the one `CIRCLES_CHROMIUM` names. */
const FOUND = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];

function executable(): string {
  const path = process.env.CIRCLES_CHROMIUM ?? FOUND.find(existsSync);
  if (!path) throw new Error("There is no Chromium here. CIRCLES_CHROMIUM can name one.");
  return path;
}

/** A browser for the tests of a file, with no window on the screen. */
export function withChromium() {
  let browser: Browser;
  let context: BrowserContext;
  beforeAll(async () => {
    browser = await chromium.launch({ executablePath: executable() });
    context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  });
  afterAll(() => browser?.close());

  /** The page of a new address book, at an address. */
  return async (book: "known" | "empty" | "large", at = "/"): Promise<Page> => {
    const page = await context.newPage();
    // Long enough for a computer that is busy with other work.
    page.setDefaultTimeout(30_000);
    await page.goto(`${inject("page")}?${book === "empty" ? "new" : book}#${at}`);
    await page.locator("main").first().waitFor();
    return page;
  };
}

/** Several pages at work beside each other, so that it takes less long. */
export async function shared<Item, Found>(
  items: readonly Item[],
  openOne: () => Promise<Page>,
  work: (page: Page, item: Item) => Promise<readonly Found[]>,
): Promise<Found[]> {
  const left = [...items];
  const found: Found[] = [];
  const one = async () => {
    const page = await openOne();
    for (let item = left.shift(); item !== undefined; item = left.shift()) {
      found.push(...(await work(page, item)));
    }
    await page.close();
  };
  await Promise.all(Array.from({ length: 4 }, one));
  return found;
}

/** What can be pressed under a name: over the page when something is open there. */
export async function control(page: Page, name: string) {
  const dialogs = page.locator("dialog[open]");
  const top = (await dialogs.count()) > 0 ? dialogs.last() : page.locator("main");
  const of = (role: "button" | "link" | "radio") => top.getByRole(role, { name, exact: true });
  return of("button").or(of("link")).or(of("radio")).first();
}

/**
 * Presses with the keyboard: the focus goes there, and Enter or Space does it. "Tom Weiss > Wait a
 * week: Tom Weiss" goes to the line first, whose buttons show while it has the focus.
 */
export async function press(page: Page, names: string) {
  const [line, button] = names.split(" > ");
  const name = button ?? names;
  if (button && line) await (await control(page, line)).focus();
  const found = await control(page, name);
  await found.focus();
  await page.keyboard.press((await found.getAttribute("type")) === "radio" ? "Space" : "Enter");
}

/** Nobody: where every place is opened from, so that nothing is left of the one before. */
const BETWEEN = "/people/999999";

/** Goes to a place in a page that is open. */
export async function openPlace(page: Page, { at, press: names = [], type }: Place) {
  const go = (to: string) =>
    page.evaluate((hash) => {
      location.hash = hash;
    }, to);
  await go(BETWEEN);
  const between = page.locator("main .empty-state", { hasText: "This person is not" });
  await between.evaluate((it) => it.setAttribute("data-between", ""));
  await page.locator("dialog[open]").waitFor({ state: "detached" });
  await go(at);
  await page.locator("[data-between]").waitFor({ state: "detached" });
  await page.locator("main :is(h1, .empty-state)").first().waitFor();
  if (at.includes("over=")) await page.locator("dialog[open]").waitFor();
  for (const name of names) await press(page, name);
  if (type) await page.keyboard.type(type);
}

/** The name of what has the focus, and nothing when nothing has it. */
export const focused = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const has = document.activeElement;
    if (!has || has === document.body) return "";
    const label = (has as HTMLInputElement).labels?.[0]?.textContent;
    return (has.getAttribute("aria-label") ?? label ?? has.textContent ?? "").trim() || has.tagName;
  });

/** What has the focus once it is what is expected, or after two seconds. */
export async function settled(page: Page, name: string): Promise<string> {
  for (let at = 0; at < 40 && (await focused(page)) !== name; at += 1)
    await page.waitForTimeout(50);
  return focused(page);
}
