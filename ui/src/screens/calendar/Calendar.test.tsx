import { act, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { openApp } from "../../test/app";

beforeEach(() => localStorage.clear());

/** A day of a grid by its number, with all it holds. */
const dayOf = (day: string) => {
  const cell = screen.getByRole("link", { name: `${day}, add an event` }).closest("li");
  if (!cell) throw new Error(`no ${day}`);
  return within(cell);
};
const show = (view: string) => screen.getByRole("radio", { name: view });
const title = (name: string) => screen.findByRole("list", { name });

it("shows two weeks the first time, and the last view after that", async () => {
  const { user, page } = await openApp("/calendar");
  await title("21 Dec – 3 Jan");
  dayOf("Tue 22 Dec").getByRole("link", { name: /Coffee/ });
  dayOf("Wed 23 Dec").getByRole("link", { name: /Send a price for the posters/ });
  dayOf("Thu 24 Dec").getByRole("link", { name: /Nora’s birthday/ });
  await user.click(show("Month"));
  await title("December 2026");
  page.unmount();

  await openApp("/calendar");
  await title("December 2026");
});

it("goes to the period before and after, and back to today", async () => {
  const { user } = await openApp("/calendar");
  await title("21 Dec – 3 Jan");
  await user.click(screen.getByRole("button", { name: "Later" }));
  await title("4 – 17 Jan");
  dayOf("Tue 5 Jan").getByRole("link", { name: /Call about the oven/ });
  await user.click(screen.getByRole("button", { name: "Earlier" }));
  await user.click(screen.getByRole("button", { name: "Earlier" }));
  await title("7 – 20 Dec");
  await user.click(screen.getByRole("button", { name: "Today" }));
  await title("21 Dec – 3 Jan");
});

it("opens what a day holds", async () => {
  const { user, router, address } = await openApp("/calendar");
  await title("21 Dec – 3 Jan");
  await user.click(screen.getByRole("link", { name: /Rehearsal/ }));
  within(screen.getByRole("dialog")).getByRole("heading", { name: "Edit the event" });
  await act(() => router.navigate(-1));
  await user.click(screen.getByRole("link", { name: /Send a price for the posters/ }));
  expect(address()).toMatch(/over=promise&over\.edit=\d+/);
  await act(() => router.navigate(-1));
  await user.click(screen.getByRole("link", { name: /Nora’s birthday/ }));
  await waitFor(() => expect(address()).toMatch(/^\/people\/\d+$/));
});

it("adds an event on a day without the mouse", async () => {
  const { user, store } = await openApp("/calendar");
  await title("21 Dec – 3 Jan");
  const today = screen.getByRole("link", { name: "Tue 22 Dec, add an event" });
  // Tab comes to today first.
  expect(today.tabIndex).toBe(0);
  today.focus();
  await user.keyboard("{Tab}");
  expect(document.activeElement).toBe(screen.getByRole("link", { name: /Coffee/ }));
  await user.keyboard("{ArrowDown}{ArrowRight}");
  expect(document.activeElement).toBe(
    screen.getByRole("link", { name: "Wed 30 Dec, add an event" }),
  );
  await user.keyboard("{Enter}");
  await user.keyboard("Tea{Tab}lea{Enter}{Control>}{Enter}{/Control}");
  expect(screen.queryByRole("dialog")).toBeNull();
  dayOf("Wed 30 Dec").getByRole("link", { name: /Tea/ });
  const days = store.read("get_calendar", { on: "2026-12-30" }).data?.days;
  expect(days?.find(({ on }) => on === "2026-12-30")?.events).toMatchObject([
    { what: "Tea", at: null, people: [{ name: "Lea Petit" }] },
  ]);
});

it("shows three things of a day, and the others behind a count", async () => {
  const { user, server } = await openApp("/calendar");
  await title("21 Dec – 3 Jan");
  act(() => {
    for (const at of ["09:00", "11:00", "13:00", "15:00", "18:00"]) {
      const input = { what: `Visit of ${at}`, with: ["Tom Weiss"], on: "2026-12-30", at };
      server.elsewhere({ name: "add_event", input });
    }
  });
  const day = dayOf("Wed 30 Dec");
  expect(day.getAllByRole("link", { name: /Visit/ })).toHaveLength(3);
  await user.click(day.getByRole("button", { name: "2 more" }));
  expect(day.getAllByRole("link", { name: /Visit/ })).toHaveLength(5);
  await user.click(day.getByRole("button", { name: "Show fewer" }));
  expect(day.getAllByRole("link", { name: /Visit/ })).toHaveLength(3);
});

it("puts the events of a week at their hour, beside those of the same hour", async () => {
  const { user, server } = await openApp("/calendar");
  await title("21 Dec – 3 Jan");
  await user.click(show("Week"));
  await title("21 – 27 Dec");
  const placeOf = (name: RegExp) =>
    dayOf("Tue 22 Dec").getByRole("link", { name }).closest("li")?.style;
  expect(placeOf(/Rehearsal/)?.getPropertyValue("--top")).toBe("0.75");
  expect(placeOf(/Rehearsal/)?.getPropertyValue("--lanes")).toBe("1");
  act(() => {
    const input = { what: "Tuning", with: ["Tom Weiss"], on: "2026-12-22", at: "17:30" };
    server.elsewhere({ name: "add_event", input });
  });
  expect(placeOf(/Rehearsal/)?.getPropertyValue("--lanes")).toBe("2");
  expect(placeOf(/Tuning/)?.getPropertyValue("--lane")).toBe("1");
  // What has no hour is there too.
  dayOf("Thu 24 Dec").getByRole("link", { name: /Nora Blum’s birthday/ });
});

it("lists what is ahead by its day, without what he told about already", async () => {
  const { user, server, store } = await openApp("/calendar");
  await title("21 Dec – 3 Jan");
  await user.click(show("List"));
  const list = await title("What is ahead");
  within(list).getByRole("heading", { name: "Today Tue 22 Dec" });
  within(list).getByRole("heading", { name: "Wed 23 Dec tomorrow" });
  within(list).getByRole("link", { name: "Coffee" });
  within(list).getByRole("link", { name: "Nora Blum’s birthday" });
  expect(screen.queryByRole("button", { name: "Later" })).toBeNull();

  const today = store.read("get_calendar", { view: "week" }).data?.days[1];
  const event = today?.events.find(({ what }) => what === "Coffee")?.id;
  const input = { with: ["Paul Stern"], how: "in_person", said: "Back soon.", event };
  act(() => void server.elsewhere({ name: "log_conversation", input }));
  expect(within(list).queryByRole("link", { name: "Coffee" })).toBeNull();
});

it("says so when there is nobody to meet yet", async () => {
  const { user } = await openApp("/calendar", { book: "empty" });
  await screen.findByText("There is nobody to meet yet.");
  await user.click(screen.getByRole("link", { name: "Add a person" }));
  screen.getByRole("dialog");
});
