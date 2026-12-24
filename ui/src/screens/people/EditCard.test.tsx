import { act, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

/** The page of somebody of the known address book, with their card open as fields. */
async function editCard(name: string) {
  const app = await openApp("/people");
  const id = app.store.read("get_person", { person: name }).data?.id ?? 0;
  const person = () => app.store.read("get_person", { person: id }).data;
  await act(() => app.router.navigate(`/people/${id}`));
  await screen.findByRole("heading", { level: 1, name });
  await app.user.click(screen.getByRole("button", { name: `Edit ${name}` }));
  return { ...app, id, person };
}
const press = (name: string) => screen.getByRole("button", { name });
const field = (name: string) =>
  screen.getByLabelText<HTMLInputElement>(name, { selector: "input, textarea, select" });

it("turns the card into fields, and saves what was changed", async () => {
  const { user, person } = await editCard("Lea Petit");
  expect(document.activeElement).toBe(field("Name"));
  expect(field("Organization").value).toBe("Corner Bakery");
  expect(field("How you met").value).toBe("Through Tom Weiss, at the market.");
  await user.clear(field("Role"));
  await user.type(field("Role"), "Head baker");
  await user.selectOptions(field("Best channel"), "Signal");
  await user.click(press("Remove Work"));
  await user.type(field("Circles"), "mus");
  await user.click(screen.getByRole("option", { name: "Music" }));
  expect(within(field("Rhythm")).getByText("The one of their circles")).toBeDefined();
  await user.clear(field("City"));
  await user.type(field("City"), "Bruges{Control>}{Enter}{/Control}");
  expect(person()).toMatchObject({
    works: { title: "Head baker", at: { name: "Corner Bakery" } },
    circles: [{ name: "Music" }],
    channel: { channel: "signal" },
    rhythm: { text: "Every 14 days", own: false },
    city: "Bruges",
    address: "lea@corner-bakery.example",
  });
  expect(document.activeElement).toBe(press("Edit Lea Petit"));
});

it("saves the card and a rhythm of their own at once", async () => {
  const { user, person } = await editCard("Tom Weiss");
  await user.clear(field("Name"));
  expect(press("Save")).toHaveProperty("disabled", true);
  await user.type(field("Name"), "Thomas Weiss");
  await user.selectOptions(field("Rhythm"), "A number of days");
  await user.clear(field("Days"));
  await user.type(field("Days"), "0{Control>}{Enter}{/Control}");
  // Nothing is saved while a part of it cannot be.
  expect(screen.getByRole("alert").textContent).toBe("A rhythm is between 1 and 1000 days.");
  expect(person()?.name).toBe("Tom Weiss");
  await user.clear(field("Days"));
  await user.type(field("Days"), "21{Control>}{Enter}{/Control}");
  expect(person()).toMatchObject({ name: "Thomas Weiss", rhythm: { own: true, days: 21 } });
  expect(screen.getByRole("heading", { level: 1, name: "Thomas Weiss" })).toBeDefined();
});

it("closes without a write when nothing was changed, and with Esc", async () => {
  const { user, person } = await editCard("Lea Petit");
  const before = person();
  await user.click(press("Save"));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("heading", { level: 1, name: "Lea Petit" })).toBeDefined();
  await user.click(press("Edit Lea Petit"));
  await user.type(field("Role"), " and more{Escape}");
  expect(person()).toEqual(before);
});

it("says what goes and what stays before someone is deleted", async () => {
  const { user, person, address } = await editCard("Ivo Lund");
  await user.click(press("Delete Ivo Lund"));
  const dialog = within(screen.getByRole("dialog", { name: "Delete Ivo Lund?" }));
  expect(dialog.getByText("Deleted with them: 1 promise.")).toBeDefined();
  expect(dialog.getByText("Kept with the others: 1 conversation and 1 thread.")).toBeDefined();
  await user.click(dialog.getByRole("button", { name: "Cancel" }));
  expect(person()?.name).toBe("Ivo Lund");

  await user.click(press("Delete Ivo Lund"));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
  expect(address()).toBe("/people");
  expect(person()).toBeUndefined();
});
