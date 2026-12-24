import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { createMemoryRouter, type RouteObject, RouterProvider } from "react-router";
import { beforeEach, expect, test, vi } from "vitest";
import { CIRCLES } from "../gallery/sample";
import { Line, LineLink } from "../parts/Line";
import { List } from "../parts/List";
import { FilterField } from "../parts/TextField";
import { routes } from "../routes";
import { Frame } from "./Frame";
import { FrameContext } from "./FrameData";
import { Over } from "./over/Over";
import { ScreenError } from "./ScreenError";

beforeEach(() => {
  // jsdom has no scrolling.
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

const DATA = { counts: { today: 2 }, circles: CIRCLES };

function open(at: string | readonly string[], table: RouteObject[] = routes) {
  const router = createMemoryRouter(table, { initialEntries: [...[at].flat()] });
  render(
    <FrameContext value={DATA}>
      <RouterProvider router={router} />
    </FrameContext>,
  );
  const address = () => router.state.location.pathname + router.state.location.search;
  return { user: userEvent.setup(), router, address };
}

/** The frame around one screen that the test draws. */
const around = (what: ReactNode): RouteObject[] => [
  {
    element: <Frame />,
    children: [
      {
        path: "*",
        errorElement: <ScreenError />,
        element: (
          <>
            {what}
            <Over />
          </>
        ),
      },
    ],
  },
];
const title = (name: string) => screen.findByRole("heading", { level: 1, name });

test.each([
  ["/", "Today", "Today"],
  ["/calendar", "Calendar", "Calendar"],
  ["/promises", "Promises", "Promises"],
  ["/threads", "Threads", "Threads"],
  ["/threads/4", "Thread", "Threads"],
  ["/people", "People", "People"],
  ["/people?circle=2", "People", "People"],
  ["/people/7", "Person", "People"],
  ["/organizations", "Organizations", "Organizations"],
  ["/organizations/2", "Organization", "Organizations"],
  ["/settings/agents", "Settings", "Settings"],
])("%s opens its screen, and its place is lit", async (at, name, place) => {
  open(at);
  await title(name);
  const lit = screen.getAllByRole("link").filter((link) => link.ariaCurrent === "page");
  expect(lit.map((link) => link.textContent?.replace(/\d+$/, "").trim())).toEqual([place]);
});

test("Settings opens on the circles, and an unknown address on Today", async () => {
  const settings = open("/settings");
  await title("Settings");
  expect(settings.address()).toBe("/settings/circles");
  const lost = open("/nowhere/at/all");
  await title("Today");
  expect(lost.address()).toBe("/");
});

test("the sidebar shows the count of today and the circles with their rhythm", async () => {
  const { user, address } = open("/");
  expect(screen.getByRole("link", { name: "Today 2" })).toBeDefined();
  const circles = screen.getByRole("navigation", { name: "Circles" });
  expect(
    within(circles)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Work 30 days", "Workshop 42 days", "Music 1 day", "Garden no rhythm"]);
  await user.click(within(circles).getByRole("link", { name: "Music 1 day" }));
  await title("People");
  expect(address()).toBe("/people?circle=3");
});

// ---- The keyboard map ----

test("Alt 1 to 6 open the six screens, from a field too", async () => {
  const { user, address } = open("/settings/circles");
  await title("Settings");
  const screens = ["Today", "Calendar", "Promises", "Threads", "People", "Organizations"];
  for (const [index, name] of screens.entries()) {
    await user.keyboard(`{Alt>}[Digit${index + 1}]{/Alt}`);
    await title(name);
    expect(address()).toBe(index === 0 ? "/" : `/${name.toLowerCase()}`);
  }
});

test("Ctrl K opens the search, from a field too", async () => {
  const { user, address } = open(
    "/people",
    around(<FilterField label="Filter" value="" onChange={() => {}} />),
  );
  await user.click(screen.getByRole("searchbox", { name: "Filter" }));
  await user.keyboard("{Control>}k{/Control}");
  expect(await screen.findByRole("dialog", { name: "Search" })).toBeDefined();
  expect(address()).toBe("/people?over=search");
});

test("N logs a conversation from any screen, and is a letter in a field", async () => {
  const { user, address } = open(
    "/people?circle=2",
    around(<FilterField label="Filter" value="" onChange={() => {}} />),
  );
  await user.click(screen.getByRole("searchbox", { name: "Filter" }));
  await user.keyboard("n");
  expect(screen.queryByRole("dialog")).toBeNull();
  act(() => (document.activeElement as HTMLElement).blur());
  await user.keyboard("n");
  expect(await screen.findByRole("dialog", { name: "Log a conversation" })).toBeDefined();
  // What the screen keeps in the address stays there.
  expect(address()).toBe("/people?circle=2&over=log");
});

test("Esc closes the panel, on the screen it was opened from", async () => {
  const { user, address, router } = open(["/calendar", "/people?circle=2"]);
  await title("People");
  await user.keyboard("n");
  const panel = await screen.findByRole("dialog");
  // The browser says `cancel` for Esc.
  act(() => {
    panel.dispatchEvent(new Event("cancel", { cancelable: true }));
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(address()).toBe("/people?circle=2");
  // It left nothing behind: Back goes to the screen before.
  await act(() => router.navigate(-1));
  expect(address()).toBe("/calendar");
});

const LINES = (
  <List label="People">
    {["Lea Petit", "Tom Weiss", "Nora Blum"].map((name) => (
      <Line key={name}>
        <LineLink to={`/people/${name.slice(0, 3)}`}>{name}</LineLink>
      </Line>
    ))}
  </List>
);

test("Up and Down go into the list of the screen and through it, and Enter opens the line", async () => {
  const { user, address } = open("/people", around(LINES));
  await user.keyboard("{ArrowDown}");
  expect(document.activeElement?.textContent).toBe("Lea Petit");
  await user.keyboard("{ArrowDown}{ArrowDown}{ArrowUp}");
  expect(document.activeElement?.textContent).toBe("Tom Weiss");
  // From the sidebar it comes back to the line it was left at.
  act(() => screen.getByRole("link", { name: "Calendar" }).focus());
  await user.keyboard("{ArrowUp}");
  expect(document.activeElement?.textContent).toBe("Tom Weiss");
  await user.keyboard("{Enter}");
  expect(address()).toBe("/people/Tom");
});

// Tab and Ctrl Enter through a form are in `parts/Form.test.tsx`.

test("no key works under a panel, nor while it is held", async () => {
  const { user, address } = open("/");
  await user.keyboard("{Control>}k{/Control}");
  await screen.findByRole("dialog", { name: "Search" });
  await user.keyboard("{Alt>}[Digit2]{/Alt}n");
  expect(address()).toBe("/?over=search");
});

test("a key with another one held is not a shortcut", async () => {
  const { user, address } = open("/");
  await user.keyboard("{Meta>}n{/Meta}{Shift>}n{/Shift}{Control>}n{/Control}");
  await user.keyboard("{Control>}{Alt>}[Digit2]{/Alt}{/Control}");
  expect(address()).toBe("/");
});

// ---- What opens over a screen ----

test.each([
  ["search", "Search"],
  ["log", "Log a conversation"],
  ["person", "Add a person"],
  ["event", "Add an event"],
  ["thread", "Start a thread"],
])("?over=%s opens over the screen", async (name, label) => {
  open(`/threads?over=${name}`);
  await title("Threads");
  expect(screen.getByRole("dialog", { name: label })).toBeDefined();
});

test("one that came with the address closes on its screen", async () => {
  const { user, address } = open(["/calendar", "/people?circle=2&over=person"]);
  await user.click(await screen.findByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(address()).toBe("/people?circle=2");
});

test("an unknown one opens nothing", async () => {
  open("/?over=constructor");
  await title("Today");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("the sidebar opens the search and the conversation", async () => {
  const { user } = open("/calendar");
  await title("Calendar");
  await user.click(screen.getByRole("link", { name: "Log a conversation" }));
  await user.click(await screen.findByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await user.click(screen.getByRole("link", { name: "Search" }));
  expect(await screen.findByRole("dialog", { name: "Search" })).toBeDefined();
});

// ---- A screen that fails ----

test("a screen that fails says so, and the others go on", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  function Broken(): ReactNode {
    throw new Error("broken");
  }
  const [frame] = around(<Broken />);
  const table = [
    {
      ...frame,
      children: [{ path: "calendar", element: <h1>Calendar</h1> }, ...(frame?.children ?? [])],
    } as RouteObject,
  ];
  const { user } = open("/people", table);
  await title("Something went wrong");
  expect(screen.getByRole("button", { name: "Load it again" })).toBeDefined();
  await user.keyboard("{Alt>}[Digit2]{/Alt}");
  await title("Calendar");
  quiet.mockRestore();
});
