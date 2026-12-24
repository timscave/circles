import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { drawOn } from "../../test/app";
import { medianOf, withinBudget } from "../../test/budget";
import { Today } from "./Today";

const DRAWN = 100;

test("Today, on ten years", async () => {
  function Opened() {
    const [isOpen, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(!isOpen)}>
          Open
        </button>
        {isOpen && <Today />}
      </>
    );
  }
  const { store } = await drawOn(<Opened />, "large");
  const button = screen.getByText("Open");
  const press = () => fireEvent.click(button);
  const isDrawn = () => document.querySelector("h1") !== null;

  withinBudget("Today, opened", DRAWN, () =>
    medianOf(
      Array.from({ length: 12 }, () => press),
      () => {
        if (isDrawn()) press();
        // The address book is another one each time, so nothing is known from the time before.
        store.run("add_person", { name: "Rosa Klein", another: true });
      },
    ),
  );
  expect(document.querySelectorAll("[aria-setsize='50']").length).toBeGreaterThan(5);

  const due = screen.getByRole("list", { name: "Promises due this week" });
  const before = due.children.length;
  let box: Element | null = null;
  withinBudget("A promise kept on Today", DRAWN, () =>
    medianOf(
      Array.from({ length: before - 1 }, () => () => box && fireEvent.click(box)),
      () => {
        box = due.querySelector("input");
      },
    ),
  );
  expect(due.children).toHaveLength(1);
});
