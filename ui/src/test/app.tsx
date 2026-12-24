import { act, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { createMemoryRouter, type RouteObject } from "react-router";
import { expect, onTestFinished, vi } from "vitest";
import { App } from "../App";
import { fillKnown, NOW } from "../mock/known";
import { MockServer } from "../mock/MockServer";
import { StandIn, type Written } from "../mock/StandIn";
import { routes } from "../routes";
import { Opening } from "../store/Opening";
import type { Store } from "../store/Store";
import { mockModule } from "./module";

/** `large` is the generated one of ten years, for the tests of time. */
export type AddressBook = "known" | "empty" | "large";

/** A server on the known address book of `mock/known.ts`, an empty one or a large one, at the same moment. */
export async function mockServer(
  book: AddressBook = "known",
  more: readonly Written[] = [],
): Promise<MockServer> {
  const standIn = await StandIn.start(await mockModule(), {
    now: NOW,
    fixed: true,
    ...(book === "large" && { sample: book }),
  });
  if (book === "known") fillKnown(standIn);
  for (const written of more) standIn.mustWrite(written);
  return new MockServer(standIn);
}

interface AppOptions {
  readonly book?: AddressBook;
  /** What is in the address book beside it. */
  readonly more?: readonly Written[];
  /** In place of the routes of the app. */
  readonly table?: RouteObject[];
}

/**
 * The whole app at an address, as `/people/12` or a list of them, on the known address book.
 *
 * `server.elsewhere` writes as an agent or another window would, inside `act`.
 */
export async function openApp(
  at: string | readonly string[],
  { book, more, table = routes }: AppOptions = {},
) {
  // jsdom has no scrolling.
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const server = await mockServer(book, more);
  const opening = new Opening(server, await mockModule());
  const store = await opened(opening);
  onTestFinished(() => store.close());
  const router = createMemoryRouter(table, { initialEntries: [...[at].flat()] });
  const page = await act(async () => {
    const drawn = render(<App router={router} opening={opening} />);
    // A screen that is loaded when it is opened comes a moment later.
    await waitFor(() => expect(router.state.initialized).toBe(true));
    return drawn;
  });
  const address = () => router.state.location.pathname + router.state.location.search;
  return { user: userEvent.setup(), page, server, store, router, address };
}

/** One component on the known address book, without the frame. */
export const drawOn = (what: ReactNode, book?: AddressBook) =>
  openApp("/", { table: [{ path: "*", element: what }], ...(book && { book }) });

const opened = (opening: Opening): Promise<Store> =>
  new Promise((resolve) => {
    const look = () => {
      const { store } = opening.opened();
      if (store) resolve(store);
    };
    opening.subscribe(look);
    look();
  });
