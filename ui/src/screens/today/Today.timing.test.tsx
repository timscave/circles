import { act, fireEvent, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { openApp } from "../../test/app";
import { FRAME, medianOf, withinBudget } from "../../test/budget";

test("a promise kept on Today, on ten years", async () => {
  const { store } = await openApp("/", { book: "large" });
  const due = screen.getByRole("list", { name: "Promises due this week" });
  const lines = due.children.length;
  const [first] = store.read("get_today", {}).data?.promises ?? [];
  if (!first) throw new Error("No promise is due");
  const box = () => due.querySelector("input") as HTMLElement;

  withinBudget("A promise kept on Today", FRAME, () =>
    medianOf(
      Array.from({ length: 12 }, () => () => {
        fireEvent.click(box());
      }),
      () => {
        // The same one again: each time it is there to keep.
        if (due.children.length < lines) {
          act(() => void store.run("reopen_promise", { promise: first.id }));
        }
      },
    ),
  );
  expect(due.children).toHaveLength(lines - 1);
});
