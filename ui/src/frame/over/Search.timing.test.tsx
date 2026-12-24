import { fireEvent, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { openApp } from "../../test/app";
import { medianOf, withinBudget } from "../../test/budget";

test("a letter in the search, over ten years", async () => {
  await openApp("/?over=search", { book: "large" });
  const field = screen.getByRole("combobox", { name: "Search" });
  const words = ["karim", "budget", "the project", "meeting"];
  const texts = words.flatMap((word) => [...word].map((_, at) => word.slice(0, at + 1)));
  withinBudget("A letter in the search", 16, () =>
    medianOf(texts.map((value) => () => fireEvent.change(field, { target: { value } }))),
  );
  expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
});
