import { act, fireEvent, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { openApp } from "../../test/app";
import { FRAME, medianOf, typing, withinBudget } from "../../test/budget";
import { OVERS } from "../useOver";

/** What was said in a conversation of an hour. */
const LONG = "She said that the plan holds, and that they go on with it. ".repeat(60);

const FIELDS = "form textarea, form input:not([type=checkbox], [type=radio])";
type Field = HTMLInputElement | HTMLTextAreaElement;

/** Gives what stands in a field after each key. */
function keysIn({ type }: Field): () => string {
  const text = typing("hanna be");
  let day = 0;
  const date = () => {
    day += 1;
    return `2026-12-${10 + (day % 20)}`;
  };
  if (type === "date") return date;
  if (type === "datetime-local") return () => `${date()}T15:00`;
  return type === "textarea" ? () => LONG + text() : text;
}

/** Holds a key in every field of the form that is open, and says how many there are. */
function typeInEach(form: string): number {
  const fields = [...document.querySelectorAll<Field>(FIELDS)];
  for (const field of fields) {
    const name = field.labels?.[0]?.textContent ?? field.getAttribute("aria-label") ?? field.type;
    const next = keysIn(field);
    withinBudget(`A key in "${name}" of ${form}`, FRAME, () =>
      medianOf(
        Array.from({ length: 24 }, () => () => {
          fireEvent.change(field, { target: { value: next() } });
        }),
      ),
    );
  }
  return fields.length;
}

test("a key in every field of every form, over ten years", async () => {
  const { router, store } = await openApp("/", { book: "large" });
  const [person] = store.read("list_people", { limit: 1 }).data?.people ?? [];
  const typed: string[] = [];
  for (const over of OVERS.filter((name) => name !== "search")) {
    // With someone in it, so that it says where the next contact lands while he types.
    await act(() => router.navigate(`/calendar?over=${over}&over.with=${person?.id}`));
    if (typeInEach(`the form "${over}"`) > 0) typed.push(over);
  }
  expect(typed).toEqual(expect.arrayContaining(["log", "thread", "promise"]));

  await act(() => router.navigate(`/people/${person?.id}`));
  fireEvent.click(await screen.findByText("Edit"));
  expect(typeInEach("the card of a person")).toBeGreaterThan(5);
});
