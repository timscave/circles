import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { routes } from "../routes";
import { mockServer } from "../test/app";
import { mockModule } from "../test/module";
import { Opening } from "./Opening";
import { LostConnection, type Server } from "./server";

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  opening?.opened().store?.close();
  vi.useRealTimers();
});
let opening: Opening | undefined;

/** The app on a server whose snapshot fails until `heal` is called. */
async function start(error: Error) {
  const good = await mockServer();
  let isWell = false;
  const snapshot = vi.fn(() => (isWell ? good.snapshot() : Promise.reject(error)));
  const server: Server = { snapshot, follow: good.follow, write: good.write };
  const opened = new Opening(server, await mockModule());
  opening = opened;
  const router = createMemoryRouter(routes, { initialEntries: ["/"] });
  await act(async () => render(<App router={router} opening={opened} />));
  const heal = () => {
    isWell = true;
  };
  return { snapshot, heal, user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }) };
}
const wait = (time: number) => act(() => vi.advanceTimersByTimeAsync(time));

test("the frame is there before the address book, and the screen as soon as it is", async () => {
  const { heal } = await start(new LostConnection());
  expect(screen.getByRole("link", { name: "Log a conversation" })).toBeDefined();
  expect(screen.getByRole("main").textContent).toBe("");
  heal();
  await wait(300);
  expect(screen.getByRole("heading", { name: "Today" })).toBeDefined();
});

test("a server that does not answer is said to, and asked again by itself", async () => {
  const { heal } = await start(new LostConnection());
  await wait(1000);
  expect(screen.getByRole("main").textContent).toBe("");
  await wait(3000);
  expect(screen.getByText("Circles does not answer.")).toBeDefined();
  heal();
  await wait(4000);
  expect(screen.getByRole("heading", { name: "Today" })).toBeDefined();
});

test("Try again does not wait for the next try", async () => {
  const { heal, snapshot, user } = await start(new LostConnection());
  await wait(8000);
  heal();
  const tries = snapshot.mock.calls.length;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  await wait(0);
  expect(snapshot.mock.calls.length).toBe(tries + 1);
  expect(screen.getByRole("heading", { name: "Today" })).toBeDefined();
});

test("any other failure is said at once, and waits for him", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const { heal, snapshot, user } = await start(
    new Error("The address book is of a newer Circles."),
  );
  expect(screen.getByText("Your address book could not be opened.")).toBeDefined();
  expect(screen.getByText("The address book is of a newer Circles.")).toBeDefined();
  await wait(10_000);
  expect(snapshot).toHaveBeenCalledOnce();
  heal();
  await user.click(screen.getByRole("button", { name: "Try again" }));
  await wait(0);
  expect(screen.getByRole("heading", { name: "Today" })).toBeDefined();
  quiet.mockRestore();
});
