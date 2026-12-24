import { act, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

type App = Awaited<ReturnType<typeof openApp>>;

/** The page of somebody of the known address book. */
async function openPerson(name: string) {
  const app = await openApp("/people");
  const person = () => app.store.read("get_person", { person: name }).data;
  await act(() => app.router.navigate(`/people/${person()?.id}`));
  await screen.findByRole("heading", { level: 1, name });
  return { ...app, person };
}
const card = (name: string) => within(screen.getByRole("complementary", { name }));
const section = (name: RegExp) => within(screen.getByRole("region", { name }));
/** What stands beside a label of the card. */
const beside = (name: string, label: string) =>
  card(name).getByText(label).parentElement?.querySelector("dd")?.textContent;
const idOf = ({ store }: App, name: string) => store.read("get_person", { person: name }).data?.id;

it("says who someone is, when they talk next and how to reach them", async () => {
  const app = await openPerson("Lea Petit");
  expect(beside("Lea Petit", "Last talked")).toBe("20 Nov email");
  expect(beside("Lea Petit", "Next contact")).toBe("Tue 5 Jan in 14 daysCall about the oven");
  expect(beside("Lea Petit", "Rhythm")).toBe("Every 30 days from WorkChange");
  expect(beside("Lea Petit", "City")).toBe("Ghent");
  const link = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
  expect(link("Open Email")).toBe("mailto:lea@corner-bakery.example");
  expect(link("Tom Weiss")).toBe(`/people/${idOf(app, "Tom Weiss")}`);
  expect(link("Corner Bakery")).toMatch(/^\/organizations\/\d+$/);
  // It waits for the event: there is nothing to move.
  expect(screen.queryByRole("button", { name: "Wait a week" })).toBeNull();
});

it("shows the thread, and the names in the breadcrumb", async () => {
  await openPerson("Ivo Lund");
  expect(beside("Ivo Lund", "Thread")).toBe("The spring concert");
  const trail = within(screen.getByRole("navigation", { name: "Where you are" }));
  expect(trail.getAllByRole("listitem").map((one) => one.textContent)).toEqual([
    "People",
    "Work",
    "Ivo Lund",
  ]);
});

it("waits a week", async () => {
  const { user } = await openPerson("Ivo Lund");
  expect(beside("Ivo Lund", "Next contact")).toBe("24 Dec in 2 daysWait a week");
  await user.click(screen.getByRole("button", { name: "Wait a week" }));
  expect(beside("Ivo Lund", "Next contact")).toBe("31 Dec in 9 daysWait a week");
});

it("changes the rhythm to a number of days, to none, and back to the one of the circles", async () => {
  const { user } = await openPerson("Tom Weiss");
  const rhythm = () => beside("Tom Weiss", "Rhythm");
  expect(rhythm()).toBe("Every 14 days from MusicChange");
  const change = async (to: string) => {
    await user.click(screen.getByRole("button", { name: "Change the rhythm" }));
    await user.selectOptions(screen.getByLabelText("Rhythm"), to);
  };

  await change("A number of days");
  await user.clear(screen.getByLabelText("Days"));
  await user.type(screen.getByLabelText("Days"), "200");
  expect(screen.getByRole("form", { name: "Change the rhythm" }).textContent).toContain(
    "Next contact moves to",
  );
  await user.keyboard("{Control>}{Enter}{/Control}");
  expect(rhythm()).toBe("Every 200 days their ownChange");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Change the rhythm" }));

  await change("No rhythm");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(rhythm()).toBe("No rhythm their ownChange");
  expect(card("Tom Weiss").queryByText("Next contact")).toBeNull();

  await change("Every 14 days, from Music");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(rhythm()).toBe("Every 14 days from MusicChange");
});

it("says why a rhythm is refused, and keeps the one there was", async () => {
  const { user } = await openPerson("Tom Weiss");
  await user.click(screen.getByRole("button", { name: "Change the rhythm" }));
  await user.selectOptions(screen.getByLabelText("Rhythm"), "A number of days");
  await user.clear(screen.getByLabelText("Days"));
  await user.type(screen.getByLabelText("Days"), "0{Control>}{Enter}{/Control}");
  expect(screen.getByRole("alert").textContent).toBe("A rhythm is between 1 and 1000 days.");
  await user.keyboard("{Escape}");
  expect(beside("Tom Weiss", "Rhythm")).toBe("Every 14 days from MusicChange");
});

it("adds, edits and removes what to keep in mind, in place", async () => {
  const { user, person } = await openPerson("Lea Petit");
  const notes = () => person()?.keep_in_mind.map(({ text }) => text);
  const there = "Never call before noon: she bakes at night.";
  const add = screen.getByRole("button", { name: "Add something to keep in mind" });
  await user.click(add);
  await user.keyboard("She sings in a choir.{Control>}{Enter}{/Control}");
  expect(notes()).toEqual([there, "She sings in a choir."]);
  expect(document.activeElement).toBe(add);

  await user.click(screen.getByRole("button", { name: there }));
  const field = screen.getByRole("textbox", { name: "Keep in mind" });
  await user.clear(field);
  await user.type(field, "Call her after noon.");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(notes()).toEqual(["Call her after noon.", "She sings in a choir."]);

  await user.click(screen.getByRole("button", { name: "She sings in a choir." }));
  await user.click(screen.getByRole("button", { name: "Remove" }));
  expect(notes()).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "Press again to remove it" }));
  expect(notes()).toEqual(["Call her after noon."]);
});

it("lists the promises of both sides, and keeps one at its box", async () => {
  const { user, address, person } = await openPerson("Lea Petit");
  const promises = section(/^Promises/);
  const lines = promises.getAllByRole("listitem").map((line) => line.textContent);
  expect(lines[0]).toBe("Send her the name of the oven makerYou promisedby 18 Dec");
  await user.click(promises.getByRole("checkbox", { name: "Bring the book about rye" }));
  expect(promises.getAllByRole("listitem")).toHaveLength(1);
  await user.click(promises.getByRole("link", { name: "Add a promise" }));
  expect(address()).toContain(`over=promise&over.with=${person()?.id}`);
});

it("says what an agent recorded", async () => {
  await openPerson("Jan Vos");
  expect(section(/^Conversations/).getByText("via Notes")).toBeDefined();
  await openPerson("Mina Roth");
  expect(card("Mina Roth").getByText("via Notes")).toBeDefined();
  expect(beside("Mina Roth", "Last talked")).toBe("Not yet");
  expect(screen.getByText("You have not talked yet.")).toBeDefined();
});

it("shows a conversation that is logged from it", async () => {
  const { user } = await openPerson("Ada Marsh");
  await user.click(
    within(screen.getByRole("main")).getByRole("link", { name: "Log a conversation" }),
  );
  await user.keyboard("The tulips are out.{Control>}{Enter}{/Control}");
  const lines = section(/^Conversations/).getAllByRole("listitem");
  expect(lines[0]?.textContent).toContain("The tulips are out.");
  expect(lines).toHaveLength(2);
});

it("says so when somebody is not there", async () => {
  await openApp("/people/999999");
  await screen.findByText("This person is not in your address book.");
});
