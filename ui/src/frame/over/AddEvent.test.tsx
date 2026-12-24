import { act, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Store } from "../../store/Store";
import { openApp } from "../../test/app";

const panel = () => screen.getByRole("dialog");
const field = (name: string) => within(panel()).getByLabelText(name);

const eventsOf = (store: Store, on: string) => {
  const { data } = store.read("get_calendar", { on, view: "week" });
  return data?.days.find((day) => day.on === on)?.events ?? [];
};

/** The panel of an event of the known address book, over another screen. */
async function openEvent(what: string, on: string) {
  const app = await openApp("/threads");
  const event = () => eventsOf(app.store, on).find((one) => one.what === what);
  await act(() => app.router.navigate(`/threads?over=event&over.edit=${event()?.id}`));
  await screen.findByRole("heading", { name: "Edit the event" });
  return { ...app, event };
}

it("starts from the people, the thread and the day it is given", async () => {
  const { store, user, router } = await openApp("/threads");
  const nora = store.read("get_person", { person: "Nora Blum" }).data?.id;
  const thread = store.read("get_thread", { thread: "The spring concert" }).data?.id;
  const about = `over.with=${nora}&over.thread=${thread}&over.on=2026-12-30`;
  await act(() => router.navigate(`/threads?over=event&${about}`));
  expect(document.activeElement).toBe(await screen.findByLabelText("What"));
  await user.keyboard("Lunch");
  await user.click(field("Video"));
  await user.keyboard("{Control>}{Enter}{/Control}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(eventsOf(store, "2026-12-30")).toMatchObject([
    {
      what: "Lunch",
      how: "video",
      at: null,
      people: [{ name: "Nora Blum" }],
      thread: { title: "The spring concert" },
    },
  ]);
});

it("edits an event, and removes one at the second press", async () => {
  const { user, event, store, router } = await openEvent("Rehearsal", "2026-12-22");
  const id = event()?.id;
  expect(screen.queryByRole("link", { name: "Log how it went" })).toBeNull();
  await user.clear(field("What"));
  await user.type(field("What"), "Last rehearsal");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(store.read("get_event", { event: id as number }).data).toMatchObject({
    what: "Last rehearsal",
    at: "17:00",
    thread: { title: "The spring concert" },
  });

  await act(() => router.navigate(`/threads?over=event&over.edit=${id}`));
  await user.click(await screen.findByRole("button", { name: "Remove" }));
  expect(eventsOf(store, "2026-12-22")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "Press again to remove it" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(eventsOf(store, "2026-12-22")).toHaveLength(1);
});

it("asks how it went once its time has passed", async () => {
  const { user, event, address } = await openEvent("Coffee", "2026-12-22");
  const id = event()?.id;
  await user.click(screen.getByRole("link", { name: "Log how it went" }));
  expect(address()).toBe(`/threads?over=log&over.event=${id}`);
  within(panel()).getByRole("button", { name: "Remove Paul Stern" });
  await user.type(field("What was said"), "He is back in January.");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(event()?.state).toBe("logged");
});

it("takes an event that did not happen off the calendar", async () => {
  const { user, event } = await openEvent("Coffee", "2026-12-22");
  await user.click(screen.getByRole("button", { name: "It did not happen" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(event()).toBeUndefined();
});
