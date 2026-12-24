import type { RouteObject } from "react-router";

/** The gallery is for working on the page: a build for use leaves it out. */
const gallery: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: "/gallery",
        HydrateFallback: () => null,
        lazy: async () => ({ Component: (await import("./gallery/Gallery")).Gallery }),
      },
    ]
  : [];

export const routes: RouteObject[] = [{ index: true, element: <h1>Today</h1> }, ...gallery];
