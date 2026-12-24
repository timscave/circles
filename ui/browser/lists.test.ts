import { expect, test } from "vitest";
import { withChromium } from "./chromium";

const open = withChromium();

test("a long list fills the window after something above it has closed", async () => {
  const page = await open("large", "/people");
  const lines = page.locator("main li[data-index]");
  await lines.first().waitFor();
  /** How low the last drawn line ends. */
  const end = () =>
    lines.evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().bottom)));

  // It moves the list down, and the lines that are out of view then are no longer drawn.
  const before = await lines.count();
  await page.evaluate(() => {
    const above = document.createElement("div");
    above.id = "above";
    above.style.height = "600px";
    document.querySelector("main li[data-index]")?.parentElement?.before(above);
  });
  await expect.poll(() => lines.count()).toBeLessThan(before);

  await page.evaluate(() => document.getElementById("above")?.remove());
  await expect.poll(end).toBeGreaterThan(800);
});
