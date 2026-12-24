import { act, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Written } from "../../mock/StandIn";
import { openApp } from "../../test/app";

/** The tab about somebody of the known address book. */
async function openAbout(name: string, more: readonly Written[] = []) {
  const app = await openApp("/people", { more });
  const person = () => app.store.read("get_person", { person: name }).data;
  const id = person()?.id;
  await act(() => app.router.navigate(`/people/${id}?tab=about`));
  await screen.findByRole("region", { name: "Experience" });
  return { ...app, id, person, profile: () => person()?.profile };
}
const section = (name: string) => within(screen.getByRole("region", { name }));
const press = (name: string) => screen.getByRole("button", { name });
const field = (name: string | RegExp) =>
  screen.getByLabelText(name, { selector: "input, textarea, select" });
const lines = (name: string) =>
  section(name)
    .getAllByRole("listitem")
    .map((line) => line.textContent);
const SAVE = "{Control>}{Enter}{/Control}";
/** The agent of the known address book, by its number. */
const NOTES = 5;

it("opens from its tab, and says what someone did and where", async () => {
  const { user, address, id, router } = await openAbout("Paul Stern");
  expect(lines("Experience")).toEqual([
    "EditorNorth Press",
    "Music teacherHill School2019 – Jun 2024",
  ]);
  const school = section("Experience").getByRole("link", { name: "Hill School" });
  expect(school.getAttribute("href")).toMatch(/^\/organizations\/\d+$/);
  await user.click(screen.getByRole("link", { name: "Between you" }));
  expect(address()).toBe(`/people/${id}`);
  await user.click(screen.getByRole("link", { name: "About Paul" }));
  expect(address()).toBe(`/people/${id}?tab=about`);
  // A tab takes the place of the other in the history.
  await act(() => router.navigate(-1));
  expect(address()).toBe("/people");
});

it("writes, changes and removes the text about someone", async () => {
  const { user, profile } = await openAbout("Ada Marsh");
  await user.click(press("Add the text about them"));
  await user.keyboard(`She keeps the garden of the abbey.${SAVE}`);
  expect(section("About").getByText("She keeps the garden of the abbey.")).toBeDefined();
  expect(document.activeElement).toBe(press("Edit the text about them"));

  await user.keyboard("{Enter}");
  await user.type(field("About"), " It has 40 roses.");
  await user.click(press("Save"));
  expect(profile()?.about?.text).toBe("She keeps the garden of the abbey. It has 40 roses.");

  await user.click(press("Edit the text about them"));
  await user.click(press("Remove"));
  await user.click(press("Press again to remove it"));
  expect(profile()?.about).toBeNull();
});

it("changes a role where it stands, with an organization he has", async () => {
  const { user, store, profile } = await openAbout("Paul Stern");
  const organizations = () => store.read("list_organizations", {}).data?.total;
  const before = organizations();
  await user.click(press("Music teacher"));
  // The other role stays in view.
  expect(press("Editor")).toBeDefined();
  await user.clear(field("Organization"));
  await user.type(field("Organization"), "corner");
  await user.click(screen.getByRole("option", { name: /Corner Bakery/ }));
  await user.selectOptions(field("From, month"), "Nov");
  await user.clear(field("To, year"));
  await user.type(field("To, year"), "202");
  expect(press("Save")).toHaveProperty("disabled", true);
  await user.type(field("To, year"), "5");
  await user.click(press("Save"));
  expect(lines("Experience")).toContain("Music teacherCorner BakeryNov 2019 – Jun 2025");
  expect(organizations()).toBe(before);
  expect(document.activeElement).toBe(press("Music teacher"));
  expect(profile()?.roles).toHaveLength(2);
});

it("adds a role at a new organization, and removes one", async () => {
  const { user, profile } = await openAbout("Ada Marsh");
  await user.click(press("Add a role"));
  await user.type(field("Role"), "Florist");
  await user.type(field("Organization"), "The Green Door");
  await user.type(field("From, year"), "2015");
  await user.type(field("To, year"), "2012");
  await user.click(press("Save"));
  expect(screen.getByRole("alert").textContent).toBe("It ends before it begins.");
  await user.clear(field("To, year"));
  await user.type(field("To, year"), "2020");
  await user.click(press("Save"));
  expect(lines("Experience")).toContain("FloristThe Green Door2015 – 2020");

  await user.click(press("Florist"));
  await user.click(press("Remove"));
  await user.click(press("Press again to remove it"));
  expect(profile()?.roles.map(({ title }) => title)).toEqual(["Gardener"]);

  // The next one gets the number of the one that went, and is not open for that.
  await user.click(press("Add a role"));
  await user.type(field("Role"), `Painter${SAVE}`);
  expect(press("Painter")).toBeDefined();
});

it("asks which one it is when a name looks like an organization he has", async () => {
  const { user, profile } = await openAbout("Ada Marsh");
  await user.click(press("Add a role"));
  await user.type(field("Organization"), "Corner");
  await user.keyboard(SAVE);
  expect(screen.getByRole("alert").textContent).toBe(
    "Corner looks like Corner Bakery, which is there. Pick it in the list, or create another one there.",
  );
  await user.click(field("Organization"));
  await user.keyboard("{ArrowDown}");
  await user.click(screen.getByRole("option", { name: /Create/ }));
  await user.click(press("Save"));
  expect(profile()?.roles.map(({ at }) => at?.name)).toContain("Corner");
});

it("adds a study, a skill and a language, and changes one", async () => {
  const { user, profile } = await openAbout("Tom Weiss");
  const add = async (what: string) => {
    await user.click(press("Add a study, a skill or a language"));
    await user.selectOptions(field("What"), what);
  };
  await add("Skill");
  await user.type(field("Skill"), `Carves scrolls${SAVE}`);
  await add("Language");
  await user.type(field("Language"), `German${SAVE}`);
  await add("Study");
  await user.type(field("Study"), "Violin making");
  await user.type(field("From, year"), `1999${SAVE}`);
  expect(lines("Education and skills")).toEqual([
    expect.stringMatching(/^Violin making1999/),
    "Repairs old violins",
    "Carves scrolls",
  ]);

  await user.click(press("Carves scrolls"));
  await user.clear(field("Skill"));
  await user.type(field("Skill"), `Varnish${SAVE}`);
  await user.click(press("German"));
  await user.type(field("Language"), `, a little${SAVE}`);
  expect(profile()?.skills.map(({ text }) => text)).toEqual(["Repairs old violins", "Varnish"]);
  expect(profile()?.languages.map(({ text }) => text)).toEqual(["German, a little"]);
});

it("adds, changes and removes a birthday, with or without the year", async () => {
  const { user, profile } = await openAbout("Ada Marsh");
  await user.click(press("Add something personal"));
  await user.selectOptions(field("What"), "Birthday");
  await user.type(field("Day"), "30");
  await user.selectOptions(field("Month"), "February");
  await user.click(press("Save"));
  expect(screen.getByRole("alert").textContent).toBe("There is no such day.");
  await user.clear(field("Day"));
  await user.type(field("Day"), `9${SAVE}`);
  expect(profile()?.birthday?.on).toBe("02-09");

  await user.click(press("9 February"));
  await user.type(field(/^Year/), `1971${SAVE}`);
  expect(profile()?.birthday?.on).toBe("1971-02-09");
  // There is one birthday.
  await user.click(press("Add something personal"));
  expect(within(field("What")).queryByText("Birthday")).toBeNull();
  await user.keyboard("{Escape}");

  await user.click(press("9 February 1971"));
  await user.click(press("Remove"));
  await user.click(press("Press again to remove it"));
  expect(profile()?.birthday).toBeNull();
});

it("shows what an agent added with its name, and changes it", async () => {
  const add = (kind: "family" | "interest", text: string): Written => ({
    agent: NOTES,
    name: "add_fact",
    input: { person: "Ada Marsh", kind, text },
  });
  const { user } = await openAbout("Ada Marsh", [
    add("family", "Has a twin sister."),
    add("interest", "Old maps"),
  ]);
  const personal = section("Personal");
  expect(personal.getByRole("button", { name: "Has a twin sister. via Notes" })).toBeDefined();
  await user.click(personal.getByRole("button", { name: "Old maps via Notes" }));
  await user.type(field("Interest"), `, and atlases${SAVE}`);
  expect(press("Old maps, and atlases via Notes")).toBeDefined();
});
