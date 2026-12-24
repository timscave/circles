import { act, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../test/app";

/** What has the focus. Where the browser gives it back by itself, `browser/focus.test.ts` looks. */
const focused = () => document.activeElement?.textContent;
const settles = (words: string) => waitFor(() => expect(focused()).toBe(words));

it("goes to the title of a screen that a line opened, and of the one Alt and a digit opened", async () => {
  const { user } = await openApp("/people");
  act(() => screen.getByRole("link", { name: "Lea Petit" }).focus());
  await user.keyboard("{Enter}");
  await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"));
  await settles("Lea Petit");
  await user.keyboard("{Alt>}[Digit4]{/Alt}");
  await settles("Threads");
});

it("goes to what took the place of the button that opened a form", async () => {
  const { user } = await openApp("/settings/circles", { book: "empty" });
  await user.click(screen.getByRole("button", { name: "Add a circle" }));
  await user.keyboard("Choir{Control>}{Enter}{/Control}");
  await settles("Add a circle");
});

it("goes to the title once the first person is added from Today", async () => {
  const { user } = await openApp("/", { book: "empty" });
  await user.click(within(screen.getByRole("main")).getByRole("link", { name: "Add a person" }));
  await user.type(await screen.findByLabelText("Name"), "Rosa Klein{Control>}{Enter}{/Control}");
  await settles("Today");
});

it("goes back to where it was when a notice is closed", async () => {
  const { user, store } = await openApp("/people/9");
  const edit = screen.getByRole("button", { name: "Edit Lea Petit" });
  act(() => edit.focus());
  act(() => void store.run("add_circle", { name: "Choir", every: 7 }));
  act(() => screen.getByRole("button", { name: "Close" }).focus());
  await user.keyboard("{Enter}");
  await waitFor(() => expect(document.activeElement).toBe(edit));
});

it("stays away from who pressed beside everything", async () => {
  const { user, server } = await openApp("/");
  act(() => screen.getByRole("link", { name: "Tom Weiss" }).focus());
  await user.click(screen.getByRole("heading", { level: 1 }));
  act(() => {
    server.elsewhere({ name: "wait_a_week", input: { person: "Tom Weiss" } });
  });
  await new Promise((done) => setTimeout(done));
  expect(document.activeElement).toBe(document.body);
});
