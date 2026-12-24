import { screen } from "@testing-library/react";
import { test } from "vitest";
import { openApp } from "../../test/app";
import { filterWithinBudget } from "../../test/budget";

test("a letter in the filter of People", async () => {
  await openApp("/people", { book: "large" });
  const field = await screen.findByRole("searchbox", { name: "Filter by name or organization" });
  await filterWithinBudget("A letter in the filter of 2 000 people", field, "marie no");
});
