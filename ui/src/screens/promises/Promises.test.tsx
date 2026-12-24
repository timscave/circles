import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

type SideName = "You promised" | "Promised to you";
const side = (name: SideName) => screen.getByRole("region", { name: new RegExp(name) });
const whats = (name: SideName) =>
  [...side(name).querySelectorAll("[data-line-link]")].map((link) => link.textContent);
const lineOf = (what: string) => {
  const line = screen.getByText(what).closest("li");
  if (!line) throw new Error("It is in no line.");
  return within(line);
};
const tabs = () => screen.getAllByRole("radio").map((tab) => tab.closest("label")?.textContent);

const openPromises = async (at = "/promises", book?: "empty") => {
  const app = await openApp(at, book && { book });
  await screen.findByRole("heading", { name: "Promises" });
  return app;
};

const OVEN = "Send her the name of the oven maker";
const KITCHEN = "Measure the kitchen";
const RYE = "Bring the book about rye";
const POSTERS = "Send a price for the posters";
const BILL = "Send the bill";

it("has the two sides, the soonest first", async () => {
  await openPromises();
  expect(tabs()).toEqual(["Open 5", "Kept 0"]);
  expect(whats("You promised")).toEqual([OVEN, KITCHEN, RYE]);
  expect(whats("Promised to you")).toEqual([POSTERS, BILL]);

  const oven = lineOf(OVEN);
  oven.getByText("Lea Petit");
  oven.getByText("by 18 Dec");
  oven.getByText("4 days late");
  lineOf(RYE).getByText("when you next talk");
  lineOf(POSTERS).getByText("tomorrow");
  lineOf(KITCHEN).getByText("Notes");
});

it("keeps one with its box and lets one go, and the Kept tab opens them again", async () => {
  const { user, address } = await openPromises();
  await user.click(screen.getByRole("checkbox", { name: OVEN }));
  await user.click(lineOf(BILL).getByRole("button", { name: /^Let it go/ }));
  expect(whats("You promised")).toEqual([KITCHEN, RYE]);
  expect(whats("Promised to you")).toEqual([POSTERS]);
  expect(tabs()).toEqual(["Open 3", "Kept 2"]);

  await user.click(screen.getByRole("radio", { name: /Kept/ }));
  expect(address()).toBe("/promises?tab=kept");
  lineOf(OVEN).getByText("kept 22 Dec");
  lineOf(BILL).getByText("let go 22 Dec");
  expect(screen.getByText(BILL).className).toContain("let-go");
  expect(screen.queryByRole("button", { name: /^Let it go/ })).toBeNull();

  await user.click(lineOf(BILL).getByRole("button", { name: `Open it again: ${BILL}` }));
  within(side("Promised to you")).getByText("None was kept yet.");
  await user.click(screen.getByRole("checkbox", { name: OVEN }));
  expect(tabs()).toEqual(["Open 5", "Kept 0"]);
});

it("opens the person", async () => {
  const { user, store, address } = await openPromises();
  await user.click(screen.getByRole("link", { name: POSTERS }));
  const ivo = store.read("get_person", { person: "Ivo Lund" }).data;
  await waitFor(() => expect(address()).toBe(`/people/${ivo?.id}`));
});

it("changes the date in the panel, which opens on the day", async () => {
  const { user, address } = await openPromises();
  await user.click(lineOf(RYE).getByRole("link", { name: `Change the date: ${RYE}` }));
  const day = screen.getByLabelText<HTMLInputElement>("By");
  expect(document.activeElement).toBe(day);
  expect(day.value).toBe("2026-12-22");
  fireEvent.change(day, { target: { value: "2026-12-24" } });
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(address()).toBe("/promises");
  expect(whats("You promised")).toEqual([OVEN, RYE, KITCHEN]);
  lineOf(RYE).getByText("by 24 Dec");
});

it("shows what an agent adds while it is open", async () => {
  const { server, store } = await openPromises();
  const agent = store.read("list_agents", {}).data?.agents[0]?.id;
  await act(async () => {
    server.elsewhere({
      name: "add_promise",
      input: { with: ["Tom Weiss"], owes: "them", what: "Lend his violin", due: "2026-12-22" },
      agent,
    });
  });
  await waitFor(() => expect(whats("Promised to you")).toEqual(["Lend his violin", POSTERS, BILL]));
});

it("says that there is none yet, and adds one once there is somebody", async () => {
  const { user, address, server } = await openPromises("/promises", "empty");
  screen.getByText("No promise is written down yet.");
  expect(screen.queryByRole("radio")).toBeNull();
  act(() => void server.elsewhere({ name: "add_person", input: { name: "Rosa Klein" } }));
  await user.click(screen.getByRole("link", { name: "Add a promise" }));
  expect(address()).toBe("/promises?over=promise");
  await user.type(screen.getByLabelText("With"), "Rosa Kling");
  screen.getByText("Nobody here is called Rosa Kling.");
});
