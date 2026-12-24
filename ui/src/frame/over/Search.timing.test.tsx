import { fireEvent, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { openApp } from "../../test/app";
import { FRAME, medianOf, typing, withinBudget } from "../../test/budget";

test("a letter in the search, over ten years", async () => {
  await openApp("/?over=search", { book: "large" });
  const field = screen.getByRole("combobox", { name: "Search" });
  const letters = ["karim", "budget", "the project", "meeting"].flatMap((word) => {
    const next = typing(word);
    return [...word].map(() => () => fireEvent.change(field, { target: { value: next() } }));
  });
  withinBudget("A letter in the search", FRAME, () => medianOf(letters));
  expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
});
