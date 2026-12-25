import type { IconName } from "../parts/Icon";
import type { About } from "./useOver";

type Id = string | number;

/** The addresses of the screens: every link to one is made here. */
export const TODAY = "/";
export const personAt = (id: Id) => `/people/${id}`;
/** Their page, open on the tab of the profile. */
export const profileAt = (id: Id) => `/people/${id}?tab=about`;
export const threadAt = (id: Id) => `/threads/${id}`;
export const organizationAt = (id: Id, tab?: "conversations" | "about") =>
  tab ? `/organizations/${id}?tab=${tab}` : `/organizations/${id}`;
export const settingsAt = (tab: "circles" | "agents" | "data") => `/settings/${tab}`;
/** People, with only the ones of one circle. */
export const circleAt = (id: Id) => `/people?circle=${id}`;

interface Screen {
  readonly name: string;
  readonly at: string;
  readonly icon: IconName;
}

/** The seven screens in the order of the sidebar. Alt and its place opens each. */
export const SCREENS: readonly Screen[] = [
  { name: "Today", at: TODAY, icon: "today" },
  { name: "Calendar", at: "/calendar", icon: "calendar" },
  { name: "Promises", at: "/promises", icon: "promises" },
  { name: "Threads", at: "/threads", icon: "threads" },
  { name: "People", at: "/people", icon: "people" },
  { name: "Organizations", at: "/organizations", icon: "organizations" },
  { name: "Network", at: "/network", icon: "network" },
];

/** Whether this path is the screen at `at`, or a page under it. */
export const isAt = (path: string, at: string): boolean =>
  path === at || (at !== TODAY && path.startsWith(`${at}/`));

/** Whom or what a page is about, for the conversation that is logged from it. */
export const aboutPage = (path: string): About => {
  const [, screen, id] = /^\/(people|threads)\/(\d+)$/.exec(path) ?? [];
  if (!screen) return {};
  return screen === "people" ? { with: [Number(id)] } : { thread: Number(id) };
};
