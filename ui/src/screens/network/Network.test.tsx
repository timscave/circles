import { act, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

/** jsdom draws no picture. `browser/network.test.ts` holds what is done in it. */
const title = () => screen.findByRole("heading", { level: 1, name: "Network" });
const part = (name: string) => within(screen.getByRole("region", { name }));
const lines = (list: HTMLElement) =>
  within(list)
    .getAllByRole("listitem")
    .map((line) => line.textContent);

it("says how many are linked, and that this machine draws no picture", async () => {
  await openApp("/network");
  await title();
  screen.getByText("6 of 8 people · 4 links");
  screen.getByText("The picture cannot be drawn on this machine.");
});

it("shows the organizations and the people with no link when he asks, and keeps it in the address", async () => {
  const { user, address } = await openApp("/network");
  await title();
  await user.click(screen.getByRole("checkbox", { name: /^Organizations/ }));
  screen.getByText("6 of 8 people · 3 organizations · 8 links");
  screen.getByRole("combobox", { name: "Find a person or an organization" });
  await user.click(screen.getByRole("checkbox", { name: /^People with no link/ }));
  screen.getByText("8 people · 3 organizations · 8 links");
  await waitFor(() => expect(address()).toBe("/network?organizations=yes&alone=yes"));
});

it("leaves a circle out, and brings all of them back", async () => {
  const { user } = await openApp("/network");
  await title();
  await user.click(screen.getByRole("checkbox", { name: "Work, 3 people" }));
  screen.getByText("3 of 8 people · 1 link");
  for (const name of ["Workshop, 1 person", "Music, 2 people", "No circle, 1 person"]) {
    await user.click(screen.getByRole("checkbox", { name }));
  }
  screen.getByText("Nobody is left to show.");
  await user.click(screen.getByRole("button", { name: "Show every circle" }));
  screen.getByText("6 of 8 people · 4 links");
});

it("names who has the most force, by each of the three measures", async () => {
  const { user, address } = await openApp("/network");
  await title();
  const force = part("Force");
  expect(force.queryByRole("list")).toBeNull();
  const strongest = () => lines(force.getByRole("list", { name: "The strongest" }));
  await user.click(force.getByRole("radio", { name: "Links" }));
  force.getByText("How many each is linked to.");
  expect(strongest().slice(0, 2).sort()).toEqual(["Ivo Lund 2", "Nora Blum 2"]);
  expect(strongest()).toHaveLength(5);
  await user.click(force.getByRole("radio", { name: "Bridge" }));
  // The others are on the way between no two.
  expect(strongest().sort()).toEqual(["Ivo Lund 100", "Nora Blum 100"]);
  await waitFor(() => expect(address()).toBe("/network?force=bridge"));

  await user.click(force.getByRole("button", { name: "Nora Blum 100" }));
  await waitFor(() => expect(address()).toBe("/network?force=bridge&chosen=p11"));
});

it("finds someone, and says who they are linked to and why", async () => {
  const { user, address } = await openApp("/network");
  await title();
  await user.keyboard("/");
  const field = screen.getByRole("combobox", { name: "Find a person" });
  expect(document.activeElement).toBe(field);
  screen.getByText("Most linked");
  await user.keyboard("nora{Enter}");
  const card = part("Nora Blum");
  expect(document.activeElement).toBe(card.getByRole("heading", { name: "Nora Blum" }));
  card.getByText("Head of Music, Hill School");
  const [first] = lines(card.getByRole("list", { name: /^Linked to/ }));
  expect(first).toMatch(/^ILIvo Lund Together once, on 10 Dec/);
  expect(card.getByText("Bridge").nextSibling?.textContent).toBe("100");

  await user.click(card.getByRole("button", { name: /Mina Roth/ }));
  part("Mina Roth");
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("region", { name: "Mina Roth" })).toBeNull();
  expect(document.activeElement).toBe(field);
  await waitFor(() => expect(address()).toBe("/network"));
});

it("says so when a name is nobody's", async () => {
  const { user } = await openApp("/network");
  await title();
  await user.keyboard("/nobody at all");
  screen.getByText("Nothing found.");
  await user.keyboard("{Escape}");
  expect(screen.getByRole<HTMLInputElement>("combobox", { name: "Find a person" }).value).toBe("");
});

it("opens an organization with who is there now and who was before", async () => {
  await openApp("/network?organizations=yes&chosen=o8");
  await title();
  const card = part("Hill School");
  expect(lines(card.getByRole("list", { name: "Linked to 2" }))).toEqual([
    "NBNora Blum Head of Music",
    expect.stringMatching(/^PSPaul Stern .*2024/),
  ]);
  expect(card.getByRole("link", { name: "Open the page" })).toBeDefined();
});

it("follows the address book", async () => {
  const { server } = await openApp("/network");
  await title();
  const input = { with: ["Ada Marsh", "Jan Vos"], how: "call", said: "The roses need a frame." };
  act(() => void server.elsewhere({ name: "log_conversation", input }));
  await screen.findByText("8 people · 5 links");
});

it("says what makes a link while there is none", async () => {
  const more = [{ name: "add_person", input: { name: "Rosa Klein" } } as const];
  await openApp("/network", { book: "empty", more });
  await title();
  screen.getByText("No two of your people are linked yet.");
  within(screen.getByRole("main")).getByRole("link", { name: "Log a conversation" });
});
