import { act, fireEvent, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { openApp } from "../../test/app";
import { medianOf, withinBudget } from "../../test/budget";

const FRAME = 16;
const MANY = 4000;
/** What a hard turn of the wheel moves in a frame, in pixels: 14 000 in a second. */
const STEP = 240;

test("thousands of conversations scroll without a stop", async () => {
  const more = Array.from({ length: MANY }, (_, at) => ({
    name: "log_conversation" as const,
    input: { with: ["Ada Marsh"], how: "call", on: "2026-12-01", said: `Row ${at} is planted.` },
  }));
  const { router, store } = await openApp("/people", { more });
  const ada = store.read("get_person", { person: "Ada Marsh" }).data;
  await act(() => router.navigate(`/people/${ada?.id}`));
  const list = await screen.findByRole("list", { name: "Conversations" });
  const lines = () => [...list.querySelectorAll("li")];
  expect(lines()[0]?.getAttribute("aria-setsize")).toBe(`${MANY + 1}`);

  // jsdom has no layout: the list says where it would be.
  let top = 0;
  list.getBoundingClientRect = () => new DOMRect(0, -top, 638, 0);
  withinBudget(`A frame of scrolling through ${MANY} conversations`, FRAME, () => {
    top = 0;
    return medianOf(
      Array.from({ length: 200 }, () => () => {
        top += STEP;
        fireEvent.scroll(window);
      }),
    );
  });
  expect(lines().length).toBeLessThan(40);
  // The first one stays drawn: it is the one Tab goes to.
  const seen = lines()
    .slice(1)
    .map((line) => line.textContent ?? "");
  expect(seen.every((text) => text.includes("is planted."))).toBe(true);
  expect(Number(lines().at(-1)?.getAttribute("aria-posinset"))).toBeGreaterThan(800);
});
