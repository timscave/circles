import type { ComponentType } from "react";
import { Navigate, type RouteObject } from "react-router";
import { settingsAt, TODAY } from "./frame/addresses";
import { Frame } from "./frame/Frame";
import { ScreenError } from "./frame/ScreenError";
import { Screens } from "./frame/Screens";
import { Today } from "./screens/today/Today";

/** A screen that is loaded when it is opened. */
const screen = (path: string, load: () => Promise<ComponentType>): RouteObject => ({
  path,
  errorElement: <ScreenError />,
  lazy: async () => ({ Component: await load() }),
});

/** The gallery is for working on the page: a build for use leaves it out. */
const gallery: RouteObject[] = import.meta.env.DEV
  ? [screen("/gallery", async () => (await import("./gallery/Gallery")).Gallery)]
  : [];

/** The app opens on Today, so that one is in the first file. */
const screens: RouteObject[] = [
  { index: true, errorElement: <ScreenError />, element: <Today /> },
  screen("calendar", async () => (await import("./screens/calendar/Calendar")).Calendar),
  screen("promises", async () => (await import("./screens/promises/Promises")).Promises),
  screen("threads", async () => (await import("./screens/threads/Threads")).Threads),
  screen("threads/:id", async () => (await import("./screens/threads/ThreadPage")).ThreadPage),
  screen("people", async () => (await import("./screens/people/People")).People),
  screen("people/:id", async () => (await import("./screens/people/PersonPage")).PersonPage),
  screen(
    "organizations",
    async () => (await import("./screens/organizations/Organizations")).Organizations,
  ),
  screen(
    "organizations/:id",
    async () => (await import("./screens/organizations/OrganizationPage")).OrganizationPage,
  ),
  screen("network", async () => (await import("./screens/network/Network")).Network),
  screen("settings/:tab", async () => (await import("./screens/settings/Settings")).Settings),
  { path: "settings", element: <Navigate to={settingsAt("circles")} replace /> },
  { path: "*", element: <Navigate to={TODAY} replace /> },
];

export const routes: RouteObject[] = [
  {
    element: <Frame />,
    HydrateFallback: () => null,
    children: [
      {
        // A form that fails takes the place of the screen, and leaves the frame.
        errorElement: <ScreenError />,
        element: <Screens />,
        children: screens,
      },
    ],
  },
  ...gallery.map((route) => ({ ...route, HydrateFallback: () => null })),
];
