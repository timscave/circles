import { act, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

const panel = () => screen.getByRole("dialog", { name: /conversation/ });
const field = (name: string | RegExp) => within(panel()).getByLabelText(name);

/** The latest conversation of somebody, as the page has it. */
const latest = (store: Awaited<ReturnType<typeof openApp>>["store"], person: string) => {
  const { data } = store.read("get_person", { person });
  return data?.conversations[0];
};

it("goes from N to saved without the mouse", async () => {
  const { user, store, address } = await openApp("/");
  await user.keyboard("n");
  expect(document.activeElement).toBe(field("With"));
  await user.keyboard("lea{Enter}");
  expect(within(panel()).getByText(/^Next contact/).textContent).toBe("Next contact stays 5 Jan");
  await user.keyboard("{Tab}{Tab}{Tab}{Tab}");
  expect(document.activeElement).toBe(field("What was said"));
  await user.keyboard("The oven comes in March.{Control>}{Enter}{/Control}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(address()).toBe("/");
  expect(latest(store, "Lea Petit")).toMatchObject({
    said: "The oven comes in March.",
    how: "call",
    on: "2026-12-22",
  });
});

it("takes a new person, a promise, something to keep and what was kept", async () => {
  const { user, store } = await openApp("/people?over=log");
  await screen.findByRole("dialog", { name: "Log a conversation" });
  await user.type(field("With"), "Lea{Enter}Rosa Klein{Enter}");
  await user.click(within(panel()).getByRole("checkbox", { name: /Bring the book about rye/ }));

  await user.click(screen.getByRole("button", { name: "+ A promise" }));
  const promise = screen.getByRole("region", { name: "A promise" });
  await user.type(within(promise).getByLabelText("What"), "Taste the first loaf");
  await user.selectOptions(within(promise).getByLabelText("Whose"), "Rosa Klein");

  await user.click(screen.getByRole("button", { name: "+ Something to keep" }));
  await user.type(field("Keep in mind"), "She sings in a choir.");
  await user.click(screen.getByRole("button", { name: "Save" }));

  const rosa = store.read("get_person", { person: "Rosa Klein" }).data;
  expect(rosa?.promises.map(({ what }) => what)).toEqual(["Taste the first loaf"]);
  const lea = store.read("get_person", { person: "Lea Petit" }).data;
  expect(lea?.promises.map(({ what }) => what)).toEqual(["Send her the name of the oven maker"]);
  expect(lea?.keep_in_mind.map(({ text }) => text)).toContain("She sings in a choir.");
});

it("starts from the page it is opened on, with the one thread it can be part of", async () => {
  const { store, user, router } = await openApp("/");
  const nora = store.read("get_person", { person: "Nora Blum" }).data;
  await act(() => router.navigate(`/people/${nora?.id}`));
  await user.keyboard("n");
  await screen.findByRole("button", { name: "Remove Nora Blum" });
  screen.getByRole("button", { name: "Remove The spring concert" });
  expect(document.activeElement).toBe(field("What was said"));
});

it("tells how an event went", async () => {
  const { store, user, router } = await openApp("/");
  const event = store
    .read("get_today", {})
    .data?.to_meet.find(({ event: one }) => one.what === "Coffee")?.event;
  await act(() => router.navigate(`/?over=log&over.event=${event?.id}`));
  await user.keyboard("He is back in January.{Control>}{Enter}{/Control}");
  expect(latest(store, "Paul Stern")).toMatchObject({ how: "in_person", event: event?.id });
});

it("edits a conversation, and removes one at the second press", async () => {
  const { store, user, router } = await openApp("/");
  const id = latest(store, "Ada Marsh")?.id;
  await act(() => router.navigate(`/?over=log&over.edit=${id}`));
  await user.clear(await screen.findByLabelText("What was said"));
  await user.type(field("What was said"), "The roses are out.");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(latest(store, "Ada Marsh")?.said).toBe("The roses are out.");

  await act(() => router.navigate(`/?over=log&over.edit=${id}`));
  await screen.findByRole("dialog", { name: "Edit the conversation" });
  await user.click(within(panel()).getByRole("button", { name: "Remove" }));
  expect(latest(store, "Ada Marsh")).toBeDefined();
  await user.click(screen.getByRole("button", { name: "Press again to remove it" }));
  expect(latest(store, "Ada Marsh")).toBeUndefined();
});
