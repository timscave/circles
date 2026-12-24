import { fireEvent, screen } from "@testing-library/react";
import { test } from "vitest";
import { openApp } from "../../test/app";
import { medianOf, withinBudget } from "../../test/budget";

const typed = (field: HTMLElement, words: string) =>
  Array.from({ length: 48 }, (_, at) => () => {
    fireEvent.change(field, { target: { value: words.slice(0, (at % words.length) + 1) } });
  });

test("a letter in the panel of an event, over the calendar of a large address book", async () => {
  await openApp("/calendar?over=event", { book: "large" });
  const what = await screen.findByLabelText("What");
  withinBudget("A letter in what an event is", 16, () => medianOf(typed(what, "Lunch at noon")));
  const people = screen.getByLabelText("With");
  withinBudget("A letter in who comes, of 2 000", 16, () => medianOf(typed(people, "marie no")));
});
