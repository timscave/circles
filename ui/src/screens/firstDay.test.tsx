import { act, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { openApp } from "../test/app";

const main = () => within(screen.getByRole("main"));

it.each([
  ["/", "You know nobody here yet.", "Add a person"],
  ["/calendar", "There is nobody to meet yet.", "Add a person"],
  ["/promises", "No promise is written down yet.", "Add a person"],
  ["/promises?tab=kept", "No promise is written down yet.", "Add a person"],
  ["/threads", "You have started no thread yet.", "Add a person"],
  ["/threads?tab=closed", "You have started no thread yet.", "Add a person"],
  ["/people", "You have added nobody yet.", "Add a person"],
  ["/organizations", "You have added no organization yet.", "Add an organization"],
  ["/network", "You have added nobody yet.", "Add a person"],
  ["/settings/circles", "You have added no circle yet.", "Add a circle"],
  ["/settings/agents", "You have added no agent yet.", "Add an agent"],
])("%s says one thing and has one button on the first day", async (at, sentence, button) => {
  const { user } = await openApp(at, { book: "empty" });
  await screen.findByText(sentence);
  const inside = main();
  const ways = [...inside.queryAllByRole("button"), ...inside.queryAllByRole("link")];
  const add = ways.filter((way) => way.textContent?.match(/^(Add|Start)/));
  expect(add.map((way) => way.textContent)).toEqual([button]);
  if (add[0]) await user.click(add[0]);
  // Its form, in a panel or in the place of the sentence.
  expect(await screen.findByLabelText("Name")).toBe(document.activeElement);
});

it("/settings/data opens on the first day", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ program: "/opt/circles", backups: {} }));
  await openApp("/settings/data", { book: "empty" });
  await screen.findByRole("button", { name: "Back up now" });
  vi.unstubAllGlobals();
});

it.each([
  ["log", "Log a conversation"],
  ["person", "Add a person"],
  ["event", "Add an event"],
  ["thread", "Start a thread"],
  ["promise", "Add a promise"],
  ["organization", "Add an organization"],
])("the panel %s opens on the first day", async (over, title) => {
  await openApp(`/?over=${over}`, { book: "empty" });
  const panel = await screen.findByRole("dialog", { name: title });
  expect(panel.contains(document.activeElement)).toBe(true);
});

it("the search says what will be there, and adds a name it does not know", async () => {
  const { user, address } = await openApp("/?over=search", { book: "empty" });
  await screen.findByText("The people you opened last will be here.");
  await user.keyboard("Rosa Klein");
  screen.getByText("Nothing found.");
  await user.keyboard("{Enter}");
  expect(address()).toBe("/?over=person&over.name=Rosa+Klein");
});

it("leads from nothing to a circle, a person in it and a conversation", async () => {
  const { user, store } = await openApp("/", { book: "empty" });
  const press = (name: string) => user.click(screen.getByRole("button", { name }));
  await user.click(screen.getByRole("link", { name: "Settings" }));
  await user.click(await screen.findByRole("button", { name: "Add a circle" }));
  await user.keyboard("Choir");
  await press("Add");

  await user.click(screen.getByRole("link", { name: /^Choir/ }));
  await screen.findByText("Nobody is in Choir yet.");
  await user.click(main().getByRole("link", { name: "Add a person" }));
  await user.type(await screen.findByLabelText("Name"), "Rosa Klein");
  await press("Add");
  expect(screen.queryByText("Nobody is in Choir yet.")).toBeNull();

  // The rhythm counts from the day she was added.
  await user.click(screen.getByRole("link", { name: /^Today/ }));
  screen.getByText("Nobody to meet or to contact today.");
  const comingUp = within(screen.getByRole("list", { name: "Coming up" }));
  await user.click(comingUp.getByRole("link", { name: "Rosa Klein" }));
  await user.click(await main().findByRole("link", { name: "Log a conversation" }));
  await user.type(await screen.findByLabelText("What was said"), "She sings from January.");
  await press("Save");
  const rosa = store.read("get_person", { person: "Rosa Klein" }).data;
  expect(rosa).toMatchObject({ last: { said: "She sings from January." } });
  await main().findByText("She sings from January.");
});

it("opens every tab of a person, an organization and a thread with nothing in them", async () => {
  const { server, router } = await openApp("/", { book: "empty" });
  const add = (name: "add_person" | "add_organization" | "start_thread", input: object) => {
    let record: number | null | undefined;
    act(() => {
      record = server.elsewhere({ name, input: { ...input } }).record;
    });
    return record;
  };
  const rosa = add("add_person", { name: "Rosa Klein" });
  const mill = add("add_organization", { name: "Old Mill", kind: "company" });
  const fair = add("start_thread", { title: "The spring fair", with: ["Rosa Klein"] });
  for (const [at, sentence] of [
    [`/people/${rosa}`, "You have not talked yet."],
    [`/people/${rosa}?tab=about`, "Nothing yet."],
    [`/organizations/${mill}`, "You know nobody here yet."],
    [`/organizations/${mill}?tab=conversations`, "You have talked with nobody here yet."],
    [`/organizations/${mill}?tab=about`, "Nothing yet."],
    [`/threads/${fair}`, "The spring fair"],
    ["/threads?tab=closed", "No thread is closed yet."],
  ] as const) {
    await act(() => router.navigate(at));
    expect((await main().findAllByText(sentence)).length, at).toBeGreaterThan(0);
  }
});
