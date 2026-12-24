import { act, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

type App = Awaited<ReturnType<typeof openApp>>;

const field = (name: RegExp | string) => screen.getByRole("textbox", { name });
const nameField = () => screen.getByRole("combobox", { name: "Name" });
const get = ({ store }: App, name: string) =>
  store.read("get_organization", { organization: name }).data;
const isClosed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

/** The panel that edits one, over its page. */
async function openEdit(name: string) {
  const app = await openApp("/organizations");
  const id = get(app, name)?.id;
  await act(() => app.router.navigate(`/organizations/${id}`));
  await app.user.click(await screen.findByRole("link", { name: /^Edit / }));
  await screen.findByRole("dialog", { name: "Edit the organization" });
  return { ...app, id };
}

it("adds one, and stays on the screen he was on", async () => {
  const app = await openApp("/organizations?over=organization");
  const { user, address } = app;
  expect(document.activeElement).toBe(nameField());
  await user.type(nameField(), "Old Mill");
  await user.selectOptions(screen.getByRole("combobox", { name: "Kind" }), "Association");
  await user.type(field(/^Sector/), "Milling");
  await user.type(field(/^City/), "Damme");
  await user.type(field(/^Website/), "old-mill.example");
  await user.type(field(/^Note/), "They look for a miller.{Control>}{Enter}{/Control}");
  await isClosed();
  expect(address()).toBe("/organizations");
  expect(get(app, "Old Mill")).toMatchObject({
    kind: "association",
    line: "Milling · Damme",
    website_link: "https://old-mill.example",
    keep_in_mind: [{ text: "They look for a miller." }],
  });
});

it("opens the one that is there already", async () => {
  const app = await openApp("/organizations?over=organization");
  await app.user.type(nameField(), "north");
  screen.getByText("Already in Organizations");
  await app.user.click(screen.getByRole("option", { name: /North Press/ }));
  await screen.findByRole("heading", { level: 1, name: "North Press" });
  await isClosed();
});

it("asks before it adds another one with a name like it", async () => {
  const app = await openApp("/organizations?over=organization&over.name=North");
  const { user, store } = app;
  const submit = screen.getByRole<HTMLButtonElement>("button", { name: "Add" });
  await user.click(submit);
  screen.getByText("North looks like North Press, which is there.");
  expect(submit.disabled).toBe(true);
  await user.click(screen.getByRole("checkbox", { name: "Add it as another one" }));
  await user.click(submit);
  await isClosed();
  expect(store.read("list_organizations", {}).data?.total).toBe(4);
});

it("edits what the panel asks, and leaves the rest", async () => {
  const app = await openEdit("North Press");
  const { user } = app;
  await user.clear(field("Name"));
  await user.type(field("Name"), "North Print");
  await user.clear(field(/^Note/));
  await user.type(field(/^Note/), "Ask for Ivo.");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await isClosed();
  screen.getByRole("heading", { level: 1, name: "North Print" });
  expect(get(app, "North Print")).toMatchObject({
    size: "About 40 people",
    city: "Bruges",
    keep_in_mind: [{ text: "Ask for Ivo." }],
  });
});

it("deletes one after it says what stays, and leaves its page", async () => {
  const app = await openEdit("Hill School");
  const { user, store, address, id } = app;
  await user.click(screen.getByRole("button", { name: "Delete" }));
  const dialog = within(screen.getByRole("dialog", { name: "Delete Hill School?" }));
  dialog.getByText(/^Its people stay/);
  dialog.getByText(/^Its threads stay too/);
  await user.click(dialog.getByRole("button", { name: "Cancel" }));
  expect(field("Name")).toBeDefined();

  await user.click(screen.getByRole("button", { name: "Delete" }));
  await user.click(screen.getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(address()).toBe("/organizations"));
  expect(store.read("get_organization", { organization: id ?? 0 }).data).toBeUndefined();
  expect(store.read("get_person", { person: "Nora Blum" }).data?.role).toBe(
    "Head of Music, Hill School",
  );
});
