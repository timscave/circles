import { screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { openApp } from "../../test/app";
import { filterWithinBudget, scrollWithinBudget } from "../../test/budget";

test("a letter in the filter of People", async () => {
  await openApp("/people", { book: "large" });
  const field = await screen.findByRole("searchbox", { name: "Filter by name or organization" });
  await filterWithinBudget("A letter in the filter of 2 000 people", field, "hanna be");
});

test("2 000 people scroll without a stop", async () => {
  await openApp("/people", { book: "large" });
  const list = await screen.findByRole("list", { name: "People" });
  // To the end of them: 667 rows of 52 pixels.
  scrollWithinBudget("A frame of scrolling through 2 000 people", list, 144);
  const lines = list.querySelectorAll("li");
  expect(lines.length).toBeLessThan(100);
  expect(Number([...lines].at(-1)?.getAttribute("aria-posinset"))).toBeGreaterThan(1900);
});
