import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { withChromium } from "./chromium";

const open = withChromium();

const picture = (page: Page) => page.getByRole("group", { name: "Picture" });
const rest = (page: Page) => page.locator('[data-picture="rest"]').waitFor();
const address = (page: Page) => page.evaluate(() => location.hash);

/** The places of the marks: where the pointer finds one. */
const marks = (page: Page): Promise<readonly (readonly [number, number])[]> =>
  picture(page).evaluate((stage) => {
    const { left, top, right, bottom } = stage.getBoundingClientRect();
    const found: [number, number][] = [];
    for (let y = top + 8; y < bottom; y += 8) {
      for (let x = left + 8; x < right; x += 8) {
        if (found.some(([one, other]) => Math.hypot(one - x, other - y) < 40)) continue;
        const at = { clientX: x, clientY: y, bubbles: true };
        stage.dispatchEvent(new PointerEvent("pointermove", at));
        if (stage.dataset.over) found.push([x, y]);
      }
    }
    return found;
  });

test("the picture settles with a mark for each, and one is chosen, moved and left", async () => {
  const page = await open("known", "/network");
  await rest(page);
  const all = await marks(page);
  expect(all).toHaveLength(6);
  const [first] = all;
  if (!first) return;
  await page.mouse.click(...first);
  const card = page.locator(".network-chosen");
  await card.waitFor();
  const chosen = await address(page);
  expect(chosen).toMatch(/^#\/network\?chosen=p\d+$/);

  // A drag moves the mark and chooses nobody else.
  await page.mouse.move(...first);
  await page.mouse.down();
  await page.mouse.move(first[0] - 60, first[1] - 30, { steps: 6 });
  await page.locator('[data-picture="moving"]').waitFor();
  await page.mouse.up();
  await rest(page);
  expect(await address(page)).toBe(chosen);

  // Where there is nothing, a press closes the card.
  const box = await picture(page).boundingBox();
  await page.mouse.click((box?.x ?? 0) + 8, (box?.y ?? 0) + 8);
  await card.waitFor({ state: "detached" });
  await page.close();
});

test("the arrows go from mark to mark, and Enter opens the page", async () => {
  const page = await open("known", "/network");
  await rest(page);
  await picture(page).focus();
  const seen = new Set<string>();
  for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]) {
    await page.keyboard.press(key);
    await page.locator(".network-chosen").waitFor();
    seen.add((await page.locator(".network-chosen h2").textContent()) ?? "");
  }
  expect(seen.size).toBeGreaterThan(1);
  const name = await page.locator(".network-chosen h2").textContent();
  await page.keyboard.press("Enter");
  await page.locator("main h1", { hasText: name ?? "" }).waitFor();
  // Back finds it as it was left, with nothing that moves.
  await page.goBack();
  await picture(page).waitFor();
  await page.evaluate(
    () => new Promise((then) => requestAnimationFrame(() => requestAnimationFrame(then))),
  );
  expect(await picture(page).getAttribute("data-picture")).toBe("rest");
  await page.close();
});

test("nothing is seen to move by someone who asked for less motion", async () => {
  const page = await open("known");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => {
    location.hash = "/network?organizations=yes&alone=yes";
  });
  await rest(page);
  const one = await page.screenshot();
  await page.waitForTimeout(300);
  expect((await page.screenshot()).equals(one)).toBe(true);
  await page.close();
});
