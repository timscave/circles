import { screen } from "@testing-library/react";
import { test } from "vitest";
import { openApp } from "../../test/app";
import { filterWithinBudget } from "../../test/budget";

test("a letter in the filter of Organizations", async () => {
  await openApp("/organizations", { book: "large" });
  const field = await screen.findByRole("searchbox", { name: "Filter by name or city" });
  await filterWithinBudget("A letter in the filter of 500 organizations", field, "north gh");
});
