import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { openApp } from "../../test/app";

beforeEach(() => localStorage.clear());

const box = () => within(screen.getByRole("dialog", { name: "Search" }));
const lines = () => box().queryAllByRole("option");
const said = () => lines().map((line) => line.textContent);
const lit = () => box().getByRole("option", { selected: true });

const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
/** The browser says `cancel` for Esc. */
const pressEsc = async () => {
  fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
  await closed();
};

/** The app on Today, with the search open. */
async function search() {
  const app = await openApp("/");
  await app.user.keyboard("{Control>}k{/Control}");
  const idOf = (person: string) => app.store.read("get_person", { person }).data?.id;
  return { ...app, idOf };
}

it("finds a person whatever the capitals, marks the letters and opens the page", async () => {
  const { user, address, idOf, router } = await search();
  await user.keyboard("nora");
  expect(within(box().getByRole("group", { name: "People" })).getAllByRole("option")).toHaveLength(
    1,
  );
  expect(lit().querySelector("mark")?.textContent).toBe("Nora");
  await user.keyboard("{Enter}");
  await closed();
  await waitFor(() => expect(address()).toBe(`/people/${idOf("Nora Blum")}`));
  await act(() => router.navigate(-1));
  expect(address()).toBe("/");
});

it("moves with the arrows, round the ends, and Esc closes", async () => {
  const { user, address } = await search();
  await user.keyboard("north press");
  const all = lines();
  expect(all.length).toBeGreaterThan(2);
  expect(lit()).toBe(all[0]);
  await user.keyboard("{ArrowDown}");
  expect(lit()).toBe(all[1]);
  await user.keyboard("{ArrowUp}{ArrowUp}");
  expect(lit()).toBe(all.at(-1));
  expect(screen.getByRole("combobox").getAttribute("aria-activedescendant")).toBe(lit().id);
  await pressEsc();
  expect(address()).toBe("/");
});

it("opens a word that was said over the page of the person", async () => {
  const { user, address, idOf } = await search();
  await user.keyboard("holds");
  await user.click(lit());
  await screen.findByRole("dialog", { name: "Edit the conversation" });
  await waitFor(() =>
    expect(address()).toMatch(new RegExp(`^/people/${idOf("Jan Vos")}\\?over=log&over.edit=\\d+$`)),
  );
  await pressEsc();
  await waitFor(() => expect(address()).toBe(`/people/${idOf("Jan Vos")}`));
});

it("shows five of a group, and all of them at See all", async () => {
  const { user, store } = await search();
  for (let count = 1; count <= 7; count++) {
    act(() => void store.run("add_person", { name: `Zed Number${count}` }));
  }
  await user.keyboard("zed");
  expect(lines()).toHaveLength(6);
  await user.keyboard("{ArrowUp}");
  expect(lit().textContent).toBe("See all 7");
  await user.keyboard("{Enter}");
  expect(lines()).toHaveLength(7);
  expect(lit()).toBe(lines()[0]);
});

it("offers the people opened last before anything is typed", async () => {
  const { user, router, idOf } = await search();
  expect(lines()).toHaveLength(0);
  await user.keyboard("{Enter}");
  await pressEsc();
  await act(() => router.navigate(`/people/${idOf("Lea Petit")}`));
  await act(() => router.navigate(`/people/${idOf("Tom Weiss")}`));
  await act(() => router.navigate("/"));
  await user.keyboard("{Control>}k{/Control}");
  expect(said()[0]).toContain("Tom Weiss");
  expect(said()[1]).toContain("Lea Petit");
  expect(lines()).toHaveLength(2);
});

it("offers to add a name that is not there", async () => {
  const { user, address } = await search();
  await user.keyboard("Yassine");
  expect(box().getByRole("status").textContent).toBe("Nothing found.");
  expect(said()).toEqual(["Add Yassine as a person"]);
  await user.keyboard("{Enter}");
  expect(address()).toBe("/?over=person&over.name=Yassine");
});
