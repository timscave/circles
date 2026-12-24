import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { drawOn } from "../../test/app";
import { medianOf, withinBudget } from "../../test/budget";
import { Promises } from "./Promises";

const DRAWN = 100;

test("The kept promises, on ten years", async () => {
  function Opened() {
    const [isOpen, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(!isOpen)}>
          Open
        </button>
        {isOpen && <Promises />}
      </>
    );
  }
  const { store, router } = await drawOn(<Opened />, "large");
  await router.navigate("/?tab=kept", { replace: true });
  const button = screen.getByText("Open");
  const press = () => fireEvent.click(button);

  withinBudget("The kept promises, opened", DRAWN, () =>
    medianOf(
      Array.from({ length: 12 }, () => press),
      () => {
        if (document.querySelector("h1")) press();
        // The address book is another one each time, so nothing is known from the time before.
        store.run("add_person", { name: "Rosa Klein", another: true });
      },
    ),
  );
  expect(store.read("list_promises", { limit: 0 }).data?.kept).toBeGreaterThan(1000);

  const more = () => screen.getAllByText("Show 50 older")[0] as HTMLElement;
  withinBudget("50 older ones", DRAWN, () =>
    medianOf(Array.from({ length: 12 }, () => () => fireEvent.click(more()))),
  );
  // Far fewer lines than were asked for are drawn.
  expect(document.querySelectorAll("[data-line]").length).toBeLessThan(80);
});
