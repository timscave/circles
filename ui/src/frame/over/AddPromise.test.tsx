import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

const panel = () => screen.getByRole("dialog", { name: /promise/ });
const field = (name: string) => within(panel()).getByLabelText<HTMLInputElement>(name);
const button = (name: string) => within(panel()).getByRole<HTMLButtonElement>("button", { name });

type Store = Awaited<ReturnType<typeof openApp>>["store"];
const openOf = (store: Store, person: string) =>
  store.read("get_person", { person }).data?.promises ?? [];
const RYE = "Bring the book about rye";
const ryeOf = (store: Store) => openOf(store, "Lea Petit").find(({ what }) => what === RYE);

it("adds one without the mouse, for when they next talk", async () => {
  const { user, store, address } = await openApp("/?over=promise");
  expect(document.activeElement).toBe(field("With"));
  expect(button("Add").disabled).toBe(true);
  await user.keyboard("ada{Enter}{Tab}Bring the bulbs{Control>}{Enter}{/Control}");
  expect(address()).toBe("/");
  expect(openOf(store, "Ada Marsh")).toMatchObject([
    { what: "Bring the bulbs", owes: "you", due: null, by: "when you next talk" },
  ]);
});

it("starts from the person and the thread, and takes the side and a day", async () => {
  const known = await openApp("/");
  const nora = known.store.read("get_person", { person: "Nora Blum" }).data;
  const thread = nora?.threads[0];
  known.page.unmount();

  const { user, store } = await openApp(
    `/?over=promise&over.with=${nora?.id}&over.thread=${thread?.id}`,
  );
  expect(document.activeElement).toBe(field("What"));
  await user.type(field("What"), "Send the seating plan");
  await user.click(within(panel()).getByRole("radio", { name: "Nora" }));
  await user.click(within(panel()).getByRole("radio", { name: "A day" }));
  fireEvent.change(field("By"), { target: { value: "2027-01-08" } });
  await user.click(button("Add"));
  expect(openOf(store, "Nora Blum")).toMatchObject([
    {
      what: "Send the seating plan",
      owes: "them",
      due: "2027-01-08",
      thread: { title: "The spring concert" },
    },
  ]);
});

const openRye = async () => {
  const app = await openApp("/");
  const id = ryeOf(app.store)?.id;
  await app.router.navigate(`/?over=promise&over.edit=${id}`);
  await screen.findByRole("dialog", { name: "Edit the promise" });
  return app;
};

it("edits one", async () => {
  const { user, store } = await openRye();
  expect(field("What").value).toBe(RYE);
  within(panel()).getByText("Lea Petit");
  await user.type(field("What"), " bread");
  await user.click(within(panel()).getByRole("radio", { name: "A day" }));
  await user.click(button("Save"));
  expect(screen.queryByRole("dialog")).toBeNull();
  const lea = openOf(store, "Lea Petit").map(({ what, due }) => [what, due]);
  expect(lea).toContainEqual([`${RYE} bread`, "2026-12-22"]);
});

it("lets one go, and removes one when it is asked twice", async () => {
  const first = await openRye();
  await first.user.click(button("Let it go"));
  expect(ryeOf(first.store)).toBeUndefined();
  expect(first.store.read("list_promises", { limit: 0 }).data?.kept).toBe(1);
  first.page.unmount();

  const { user, store } = await openRye();
  await user.click(button("Remove"));
  expect(ryeOf(store)).toBeDefined();
  await user.click(button("Press again to remove it"));
  expect(store.read("list_promises", { limit: 0 }).data).toMatchObject({ open: 4, kept: 0 });
});

it("opens one that is closed", async () => {
  const { store, router } = await openApp("/");
  const promise = ryeOf(store)?.id ?? 0;
  await act(async () => {
    store.run("keep_promise", { promise });
    await router.navigate(`/?over=promise&over.edit=${promise}`);
  });
  await screen.findByRole("dialog", { name: "Edit the promise" });
  expect(field("What").value).toBe(RYE);
  expect(within(panel()).queryByRole("button", { name: "Let it go" })).toBeNull();
});

it("says that one is gone, and what the rules refuse", async () => {
  const gone = await openApp("/?over=promise&over.edit=9999");
  screen.getByText("This promise is not there any more.");
  gone.page.unmount();

  const { user } = await openRye();
  await user.click(button("Save"));
  within(panel()).getByText("Nothing to change.");
});
