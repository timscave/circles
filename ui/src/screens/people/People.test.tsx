import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

const title = (name: string) => screen.findByRole("heading", { level: 1, name });
const list = () => screen.getByRole("list", { name: "People" });
const names = () =>
  within(list())
    .getAllByRole("link")
    .map((link) => link.textContent);
const filter = () =>
  screen.getByRole<HTMLInputElement>("searchbox", { name: "Filter by name or organization" });

it("shows everyone, whom he talked to last first, with the days left", async () => {
  await openApp("/people");
  await title("People");
  screen.getByText("8 people");
  expect(names().slice(0, 3)).toEqual(["Jan Vos", "Ada Marsh", "Ivo Lund"]);
  const [jan] = within(list()).getAllByRole("listitem");
  expect(jan?.textContent).toContain("Carpenter");
  expect(jan?.textContent).toContain("in 42 d");
});

it("puts them in the order he picks", async () => {
  const { user } = await openApp("/people");
  await title("People");
  const sort = screen.getByRole("combobox", { name: "Sort" });
  await user.selectOptions(sort, "Name");
  expect(names().slice(0, 3)).toEqual(["Ada Marsh", "Ivo Lund", "Jan Vos"]);
  await user.selectOptions(sort, "Next contact");
  expect(names()[0]).toBe("Tom Weiss");
});

it("filters by name or organization, and Back comes to the same list", async () => {
  const { user, address, router } = await openApp("/people");
  await title("People");
  await user.type(filter(), "north");
  expect(names()).toEqual(["Ivo Lund", "Paul Stern"]);
  screen.getByText("2 of 8 people");

  await user.click(screen.getByRole("link", { name: "Paul Stern" }));
  await screen.findByRole("heading", { level: 1, name: "Paul Stern" });
  expect(address()).toMatch(/^\/people\/\d+$/);
  await act(() => router.navigate(-1));
  await title("People");
  expect(filter().value).toBe("north");
  expect(names()).toEqual(["Ivo Lund", "Paul Stern"]);

  await user.click(screen.getByRole("link", { name: "People" }));
  await waitFor(() => expect(filter().value).toBe(""));
});

it("keeps the order when he types before the address has it", async () => {
  const { address } = await openApp("/people");
  await title("People");
  fireEvent.change(screen.getByRole("combobox", { name: "Sort" }), { target: { value: "name" } });
  fireEvent.change(filter(), { target: { value: "north" } });
  await waitFor(() => expect(address()).toBe("/people?sort=name&filter=north"));
  expect(names()).toEqual(["Ivo Lund", "Paul Stern"]);
});

it("offers to add the name that nobody has", async () => {
  const { user, address } = await openApp("/people");
  await title("People");
  await user.type(filter(), "Rosa Klein");
  await user.click(screen.getByRole("link", { name: "Add Rosa Klein as a person" }));
  const { searchParams } = new URL(address(), "http://page");
  expect(searchParams.get("over")).toBe("person");
  expect(searchParams.get("over.name")).toBe("Rosa Klein");
});

it("shows one circle, whose new person starts in it", async () => {
  const { user, address } = await openApp("/");
  await user.click(await screen.findByRole("link", { name: /^Music/ }));
  await title("Music");
  screen.getByText("2 of 8 people · contact every 14 days");
  expect(names()).toEqual(["Nora Blum", "Tom Weiss"]);
  const circle = new URL(address(), "http://page").searchParams.get("circle");
  await user.click(screen.getByRole("link", { name: "Add a person" }));
  const { searchParams } = new URL(address(), "http://page");
  expect(searchParams.get("over.circle")).toBe(circle);
});

it("changes the rhythm of the circle there", async () => {
  const { user } = await openApp("/");
  await user.click(await screen.findByRole("link", { name: /^Music/ }));
  await title("Music");
  const change = screen.getByRole("button", { name: "Change the rhythm" });
  await user.click(change);
  const days = screen.getByRole<HTMLInputElement>("textbox", { name: "Contact every" });
  expect(document.activeElement).toBe(days);
  await user.clear(days);
  await user.type(days, "2000{Enter}");
  expect(screen.getByRole("alert").textContent).toBe("A rhythm is between 1 and 1000 days.");
  await user.clear(days);
  await user.type(days, "21{Enter}");
  screen.getByText("2 of 8 people · contact every 21 days");
  expect(document.activeElement).toBe(change);

  await user.click(change);
  await user.click(screen.getByRole("checkbox", { name: "No rhythm" }));
  await user.click(screen.getByRole("button", { name: "Save" }));
  screen.getByText("2 of 8 people · no rhythm");
});

it("opens on everyone when the circle is not there any more", async () => {
  const { address } = await openApp("/people?circle=999");
  await title("People");
  expect(address()).toBe("/people");
});

it("opens on an empty address book with one sentence and its button", async () => {
  await openApp("/people", { book: "empty" });
  await title("People");
  screen.getByText("You have added nobody yet.");
  screen.getByRole("link", { name: "Add a person" });
  expect(screen.queryByRole("searchbox")).toBeNull();
});
