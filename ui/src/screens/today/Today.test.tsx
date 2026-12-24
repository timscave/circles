import { act, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

const part = (name: string) => screen.getByRole("region", { name });
const lineOf = (list: string, words: string | RegExp) => {
  const line = within(part(list)).getByText(words).closest("li");
  if (!line) throw new Error("It is in no line.");
  return line;
};
const names = (list: string) =>
  within(part(list))
    .getAllByRole("listitem")
    .map((line) => line.querySelector("[data-line-link]")?.textContent);
const close = () => screen.getByRole("button", { name: "Close" });

it("says who to meet, who to contact and what is due", async () => {
  await openApp("/");
  expect(screen.getByText("Tue 22 Dec 2026")).toBeDefined();
  const figures = document.querySelector(".page-header-figures")?.textContent;
  expect(figures).toBe("2 to meet1 to contact3 promises to keep2 promised to you");

  expect(names("Today you meet")).toEqual(["Paul Stern", "Nora Blum"]);
  const nora = within(lineOf("Today you meet", "Nora Blum"));
  nora.getByText("Head of Music, Hill School");
  nora.getByText("The spring concert");
  nora.getByText("The hall is free on 21 March. Ivo prints the programme for free.");
  nora.getByText("17:00");

  expect(names("To contact")[0]).toBe("Tom Weiss");
  within(lineOf("To contact", "Tom Weiss")).getByText("You have not talked yet.");
  expect(names("Later this week")).toEqual(["Nora Blum’s birthday"]);
  within(lineOf("Promises due this week", "Send a price for the posters")).getByText(
    "Ivo Lund, for you",
  );
});

it("opens the page of a person, and the form of an event", async () => {
  const { user, address } = await openApp("/");
  await user.click(screen.getByRole("link", { name: "Rehearsal" }));
  expect(address()).toMatch(/^\/\?over=event&over\.edit=\d+$/);
  await user.click(close());
  await user.click(within(part("Today you meet")).getByRole("link", { name: "Nora Blum" }));
  await waitFor(() => expect(address()).toMatch(/^\/people\/\d+$/));
});

it("asks how an event went once it is over", async () => {
  const { user, store, address } = await openApp("/");
  const paul = within(lineOf("Today you meet", "Paul Stern"));
  paul.getByText("Ended 10:30");
  expect(within(lineOf("Today you meet", "Nora Blum")).queryByText("Log how it went")).toBeNull();

  await user.click(paul.getByRole("link", { name: "Log how it went: Coffee" }));
  expect(address()).toMatch(/^\/\?over=log&over\.event=\d+$/);
  await user.click(close());
  await user.click(paul.getByRole("button", { name: "It did not happen: Coffee" }));
  expect(names("Today you meet")).toEqual(["Nora Blum"]);
  expect(store.read("get_today", {}).data?.counts.to_meet).toBe(1);
});

it("logs a conversation with somebody, or lets them wait a week", async () => {
  const { user, server, address } = await openApp("/");
  const tom = within(lineOf("To contact", "Tom Weiss"));
  await user.click(tom.getByRole("link", { name: "Log a conversation with Tom Weiss" }));
  await screen.findByRole("button", { name: "Remove Tom Weiss" });
  await user.click(close());
  expect(address()).toBe("/");

  act(() => {
    server.elsewhere({ name: "add_person", input: { name: "Rosa Klein", circles: ["Work"] } });
    server.elsewhere({ name: "set_rhythm", input: { person: "Ivo Lund", every: 7 } });
  });
  expect(names("To contact")).toEqual(["Tom Weiss", "Ivo Lund"]);
  // With the keyboard: the focus goes on to who takes the place.
  act(() => tom.getByRole("link", { name: "Tom Weiss" }).focus());
  await user.tab();
  await user.tab();
  await user.keyboard("{Enter}");
  screen.getByText(/^Tom Weiss can wait until/);
  expect(names("To contact")).toEqual(["Ivo Lund"]);
  expect(document.activeElement?.textContent).toBe("Ivo Lund");
});

it("keeps a promise with its box", async () => {
  const { user, store } = await openApp("/");
  await user.click(
    within(part("Promises due this week")).getByRole("checkbox", {
      name: "Send a price for the posters",
    }),
  );
  expect(screen.queryByText("Send a price for the posters")).toBeNull();
  const kept = store.read("list_promises", { tab: "kept" }).data?.promised_to_you;
  expect(kept?.map(({ what }) => what)).toContain("Send a price for the posters");
});

it("keeps what he promised somebody he is about to talk to", async () => {
  const { user, server } = await openApp("/");
  act(() => {
    server.elsewhere({
      name: "add_promise",
      input: { what: "Bring the score", owes: "you", with: ["Nora Blum"] },
    });
  });
  const line = "You promised: bring the score";
  await user.click(screen.getByRole("checkbox", { name: line }));
  expect(screen.queryByText(line)).toBeNull();
  expect(names("Today you meet")).toContain("Nora Blum");
});

it("shows what an agent records while it is open, until it is checked", async () => {
  const { user, server, store } = await openApp("/");
  const agent = store.read("list_agents", {}).data?.agents[0]?.id;
  expect(names("Recorded by your agents")).toEqual(["Mina Roth", "Jan Vos"]);
  act(() => {
    server.elsewhere({
      name: "log_conversation",
      input: {
        with: ["Ada Marsh"],
        how: "call",
        said: "She has seeds to give away.",
        promises: [{ owes: "you", what: "Fetch the seeds", due: "2026-12-24" }],
      },
      agent,
    });
    server.elsewhere({ name: "add_organization", input: { name: "Seed Library" }, agent });
  });
  const ada = within(lineOf("Recorded by your agents", "Ada Marsh"));
  ada.getByText("Notes · today 14:30");
  ada.getByText("She has seeds to give away.");
  ada.getByText("New promise: fetch the seeds, by 24 Dec");
  within(lineOf("Recorded by your agents", "Seed Library")).getByText("New organization");
  within(part("Promises due this week")).getByText("Fetch the seeds");

  await user.click(screen.getByRole("button", { name: "Mark all as checked" }));
  expect(screen.queryByRole("region", { name: "Recorded by your agents" })).toBeNull();
  expect(store.read("get_person", { person: "Ada Marsh" }).data?.conversations[0]?.said).toBe(
    "She has seeds to give away.",
  );
});

it("edits what an agent recorded where it belongs, and removes it at the second press", async () => {
  const { user, store, address } = await openApp("/");
  const jan = () => within(lineOf("Recorded by your agents", "Jan Vos"));
  await user.click(jan().getByRole("link", { name: "Edit: Jan Vos" }));
  expect(address()).toMatch(/^\/\?over=log&over\.edit=\d+$/);
  await user.click(close());

  await user.click(jan().getByRole("button", { name: "Remove: Jan Vos" }));
  await user.tab();
  // Leaving the button takes the question back.
  await user.click(jan().getByRole("button", { name: "Remove: Jan Vos" }));
  await user.click(jan().getByRole("button", { name: "Press again: Jan Vos" }));
  expect(names("Recorded by your agents")).toEqual(["Mina Roth"]);
  const said = store.read("get_person", { person: "Jan Vos" }).data?.conversations[0]?.said;
  expect(said).toBe("The shelf is up, and it holds.");

  await user.click(screen.getByRole("link", { name: "Edit: Mina Roth" }));
  await waitFor(() => expect(address()).toMatch(/^\/people\/\d+$/));
});

it("opens on an empty address book with one sentence", async () => {
  const { user, address } = await openApp("/", { book: "empty" });
  screen.getByText("You know nobody here yet.");
  await user.click(screen.getByRole("link", { name: "Add a person" }));
  expect(address()).toBe("/?over=person");
});

it("says so when there is nobody to meet or to contact", async () => {
  const { server } = await openApp("/", { book: "empty" });
  act(() => {
    server.elsewhere({ name: "add_person", input: { name: "Rosa Klein" } });
  });
  screen.getByText("Nobody to meet or to contact today.");
  expect(screen.queryByRole("list", { name: "To contact" })).toBeNull();
});
