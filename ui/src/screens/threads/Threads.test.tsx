import { act, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

const panel = () => screen.getByRole("dialog");
const field = (name: string | RegExp) => within(panel()).getByLabelText(name);

/** The app on the page of a thread of the known address book. */
async function openThread(title: string) {
  const app = await openApp("/");
  const thread = () => app.store.read("get_thread", { thread: title }).data;
  const id = thread()?.id;
  await act(() => app.router.navigate(`/threads/${id}`));
  await screen.findByRole("heading", { level: 1, name: title });
  return { ...app, thread, id };
}

it("shows the open threads, and the closed ones in their tab", async () => {
  const { user, address, router } = await openApp("/threads");
  const open = await screen.findByRole("list", { name: "Threads" });
  expect(
    within(open)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["The spring concert"]);
  within(open).getByText("Nora Blum and Ivo Lund");
  within(open).getByText(/The hall is free on 21 March/);
  within(open).getByText("promise open", { exact: false });

  await user.click(screen.getByRole("radio", { name: /^Closed/ }));
  const closed = screen.getByRole("list", { name: "Threads" });
  within(closed).getByText("Landed 5 Oct");
  within(closed).getByText("Ask Jan for the next one.");
  await user.click(within(closed).getByRole("link", { name: "A shelf for the shop" }));
  await screen.findByRole("heading", { level: 1, name: "A shelf for the shop" });
  await act(() => router.navigate(-1));
  expect(address()).toBe("/threads?tab=closed");
});

it("shows who is in a thread, where each stands and what belongs to it", async () => {
  await openThread("The spring concert");
  const people = screen.getByRole("list", { name: "People" });
  within(people).getByRole("link", { name: "Nora Blum" });
  within(people).getByText("Head of Music, Hill School");
  within(people).getByText("today");
  screen.getByRole("link", { name: "Hill School" });
  screen.getByText("Find a hall and print the programme.");
  screen.getByRole("checkbox", { name: "Send a price for the posters" });
  within(screen.getByRole("list", { name: "Events" })).getByText("Rehearsal");
  within(screen.getByRole("list", { name: "Conversations" })).getByText("Nora and Ivo");
});

it("starts a thread without the mouse, with a new organization and a rhythm", async () => {
  const { user, store, address } = await openApp("/threads");
  (await screen.findByRole("link", { name: "Start a thread" })).focus();
  await user.keyboard("{Enter}");
  expect(document.activeElement).toBe(field("What are you trying to land"));
  await user.keyboard("A bench for the yard{Tab}lea{Enter}");
  await user.click(screen.getByRole("button", { name: "+ An organization" }));
  expect(document.activeElement).toBe(field("Name"));
  await user.keyboard("Oak Yard");
  await user.click(screen.getByRole("button", { name: "+ A rhythm while it is open" }));
  await user.click(field("Every week"));
  await user.keyboard("{Control>}{Enter}{/Control}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(address()).toBe("/threads");
  screen.getByRole("link", { name: "A bench for the yard" });
  expect(store.read("get_thread", { thread: "A bench for the yard" }).data).toMatchObject({
    organization: { name: "Oak Yard" },
    every: 7,
    people: [{ name: "Lea Petit" }],
  });
});

it("asks which organization is meant when the name looks like one that is there", async () => {
  const { user, store } = await openApp("/threads?over=thread");
  await user.type(await screen.findByLabelText("What are you trying to land"), "A poster");
  await user.type(field("With"), "ivo{Enter}");
  await user.click(screen.getByRole("button", { name: "+ An organization" }));
  await user.type(field("Name"), "North");
  await user.keyboard("{Escape}{Control>}{Enter}{/Control}");
  expect(within(panel()).getByRole("alert").textContent).toMatch(/North looks like North Press/);
  await user.type(field("Name"), " P{Enter}{Control>}{Enter}{/Control}");
  expect(store.read("get_thread", { thread: "A poster" }).data?.organization).toMatchObject({
    name: "North Press",
  });
});

it("edits a thread in the same panel, and adds someone to it", async () => {
  const { user, thread } = await openThread("The spring concert");
  await user.click(screen.getByRole("link", { name: "+ Add someone" }));
  expect(document.activeElement).toBe(field("With"));
  expect(field("Every 2 weeks")).toHaveProperty("checked", true);
  await user.keyboard("tom{Enter}");
  await user.click(screen.getByRole("button", { name: "Remove: A rhythm while it is open" }));
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(thread()).toMatchObject({ every: null, organization: { name: "Hill School" } });
  within(screen.getByRole("list", { name: "People" })).getByRole("link", { name: "Tom Weiss" });
});

it("starts the panel again when it is opened about something else", async () => {
  const { user, router, id } = await openThread("The spring concert");
  await act(() => router.navigate(`/threads/${id}?over=thread`));
  await user.type(field("What are you trying to land"), "Something new");
  await act(() => router.navigate(`/threads/${id}?over=thread&over.edit=${id}`));
  expect(field("What are you trying to land")).toHaveProperty("value", "The spring concert");
});

it("closes a thread with how it ended, and opens it again", async () => {
  const { user, thread } = await openThread("The spring concert");
  await user.click(screen.getByRole("button", { name: "Close the thread" }));
  expect(within(panel()).getByText("open promise").parentElement?.textContent).toBe(
    "The open promise stays open",
  );
  await user.click(field("Not landed"));
  await user.type(field(/^One line to remember/), "The hall was sold.");
  await user.click(screen.getByRole("button", { name: "Close it" }));
  expect(thread()?.ended).toMatchObject({ outcome: "not_landed", line: "The hall was sold." });
  screen.getByText("Not landed 22 Dec");
  screen.getByText("The hall was sold.");
  expect(screen.queryByRole("button", { name: "Close the thread" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "Open it again" }));
  expect(thread()?.open).toBe(true);
  screen.getByRole("button", { name: "Close the thread" });
});

it("says so when there is no thread yet, and when one is not there", async () => {
  const { router, server } = await openApp("/threads", { book: "empty" });
  await screen.findByText("You have started no thread yet.");
  act(() => void server.elsewhere({ name: "add_person", input: { name: "Rosa Klein" } }));
  screen.getByRole("link", { name: "Start a thread" });
  await act(() => router.navigate("/threads/99"));
  await screen.findByRole("link", { name: "See the threads" });
});
