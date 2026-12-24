import { act, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

const title = () => screen.findByRole("heading", { level: 1, name: "Organizations" });
const list = () => screen.getByRole("list", { name: "Organizations" });
const names = () =>
  within(list())
    .getAllByRole("link")
    .map((link) => link.textContent);
const filter = () => screen.getByRole("searchbox", { name: "Filter by name or city" });

it("shows who he knows where, whom he talked with last first", async () => {
  await openApp("/organizations");
  await title();
  screen.getByText("3 organizations");
  const lines = within(list()).getAllByRole("listitem");
  expect(names()[2]).toBe("Corner Bakery");
  expect(lines[2]?.textContent).toContain("Bakery · Ghent");
  expect(lines[2]?.textContent).toContain(
    "20 Nov Lea: She opens a second shop in spring and looks for an oven.",
  );
  const school = lines.find((line) => line.textContent?.includes("Hill School"));
  expect(school?.textContent).toContain("1 thread open");
});

it("filters by name or city, and puts them in the order he picks", async () => {
  const { user, router, address } = await openApp("/organizations");
  await title();
  await user.selectOptions(screen.getByRole("combobox", { name: "Sort" }), "Name");
  expect(names()).toEqual(["Corner Bakery", "Hill School", "North Press"]);
  await user.type(filter(), "ghent");
  expect(names()).toEqual(["Corner Bakery", "Hill School"]);
  screen.getByText("2 of 3 organizations");

  await user.click(screen.getByRole("link", { name: "Hill School" }));
  await screen.findByRole("heading", { level: 1, name: "Hill School" });
  expect(address()).toMatch(/^\/organizations\/\d+$/);
  await act(() => router.navigate(-1));
  await title();
  expect(names()).toEqual(["Corner Bakery", "Hill School"]);
});

it("offers to add the name that is not there", async () => {
  const { user, address } = await openApp("/organizations");
  await title();
  await user.type(filter(), "Old Mill");
  await user.click(screen.getByRole("link", { name: "Add Old Mill as an organization" }));
  const { searchParams } = new URL(address(), "http://page");
  expect(searchParams.get("over")).toBe("organization");
  expect(searchParams.get("over.name")).toBe("Old Mill");
});

it("opens on an empty address book with one sentence and its button", async () => {
  await openApp("/organizations", { book: "empty" });
  await title();
  screen.getByText("You have added no organization yet.");
  expect(screen.queryByRole("searchbox")).toBeNull();
  screen.getByRole("link", { name: "Add an organization" });
});
