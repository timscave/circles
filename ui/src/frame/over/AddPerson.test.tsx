import { act, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

const panel = () => screen.getByRole("dialog", { name: "Add a person" });
const field = (name: string | RegExp, role = "textbox") =>
  within(panel()).getByRole<HTMLInputElement>(role, { name });
const name = () => field("Name", "combobox");
const add = () => screen.getByRole<HTMLButtonElement>("button", { name: "Add" });
const find = (store: Awaited<ReturnType<typeof openApp>>["store"], person: string) =>
  store.read("get_person", { person }).data;

it("takes a name and a circle, without the mouse, and stays on the screen", async () => {
  const { user, store, address } = await openApp("/calendar?over=person");
  expect(document.activeElement).toBe(name());
  await user.keyboard("Rosa Klein");
  expect(add().disabled).toBe(true);
  await user.keyboard("{Tab}{Tab}{Tab}mus{Enter}");
  expect(add().disabled).toBe(false);
  expect(within(panel()).getByText(/^First contact on/).textContent).toBe(
    "First contact on 5 Jan, from Music",
  );
  await user.keyboard("{Control>}{Enter}{/Control}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(address()).toBe("/calendar");
  screen.getByText("Added Rosa Klein.");
  expect(find(store, "Rosa Klein")?.circles.map((one) => one.name)).toEqual(["Music"]);
});

it("takes the contact details and a first conversation", async () => {
  const { user, store } = await openApp("/?over=person&over.name=Rosa+Klein&over.circle=1");
  expect(name().value).toBe("Rosa Klein");
  expect(document.activeElement).toBe(field(/^Role/));
  await user.keyboard("Singer");
  await user.type(field(/^How you met/), "Nora Blum named her.");
  await user.click(screen.getByRole("button", { name: "+ Contact details" }));
  await user.selectOptions(field("Best channel", "combobox"), "Phone");
  await user.type(field("Address"), "+32 9 000 00 02");
  await user.type(field("City"), "Ghent");
  await user.click(screen.getByRole("button", { name: "+ A first conversation" }));
  expect(document.activeElement).toBe(field("What was said"));
  await user.keyboard("She sings on Fridays.");
  within(panel()).getByText(/^Next contact on/);
  await user.click(add());
  expect(find(store, "Rosa Klein")).toMatchObject({
    role: "Singer",
    how_met: "Nora Blum named her.",
    channel: { name: "Phone" },
    address: "+32 9 000 00 02",
    city: "Ghent",
    last: { said: "She sings on Fridays.", how: "in_person" },
  });
});

it("shows who has the name already, and opens them", async () => {
  const { user, store, address } = await openApp("/people?over=person");
  await user.type(name(), "lea pe");
  const list = screen.getByRole("listbox", { name: "Name" });
  within(list).getByText("Already in People");
  expect(within(list).getByRole("option").textContent).toContain("Baker, Corner Bakery");
  // Enter takes nobody by itself.
  await user.keyboard("{Enter}");
  expect(name().value).toBe("lea pe");
  await user.keyboard("{ArrowDown}{Enter}");
  await waitFor(() => expect(address()).toBe(`/people/${find(store, "Lea Petit")?.id}`));
});

it("adds someone with the same name only on purpose", async () => {
  const { user, store } = await openApp("/?over=person&over.circle=1");
  await user.type(name(), "LEA PETIT");
  expect(add().disabled).toBe(true);
  await user.click(
    within(panel()).getByRole("checkbox", { name: "Someone else who is called Lea Petit" }),
  );
  await user.click(add());
  expect(screen.queryByRole("dialog")).toBeNull();
  const found = store.read("find_names", { kind: "people", text: "Lea Petit" }).data?.found;
  expect(found).toHaveLength(2);
});

it("starts with an organization, and asks about a name that looks like one", async () => {
  const { user, store, router } = await openApp("/");
  const press = store.read("get_organization", { organization: "North Press" }).data?.id;
  await act(() =>
    router.navigate(`/?over=person&over.organization=${press}&over.name=Rosa&over.circle=1`),
  );
  const organization = field(/^Organization/, "combobox");
  expect(organization.value).toBe("North Press");
  await user.clear(organization);
  await user.type(organization, "North");
  await user.click(add());
  expect(within(panel()).getByRole("alert").textContent).toBe(
    "North looks like North Press, which is there. Pick it in the list, or create another one there.",
  );
  await user.click(organization);
  await user.type(organization, " Bank");
  await user.click(screen.getByRole("option", { name: /Create “North Bank”/ }));
  await user.click(add());
  expect(find(store, "Rosa")?.role).toBe("North Bank");
});

it("asks for no circle on the first day, when there is none", async () => {
  const { user, store } = await openApp("/?over=person", { book: "empty" });
  await user.type(name(), "Rosa Klein");
  expect(within(panel()).queryByText("Circles")).toBeNull();
  await user.click(add());
  expect(find(store, "Rosa Klein")).toBeDefined();
});
