import { useLocation, useNavigate } from "react-router";

/** What opens over a screen: the search, and the forms. */
export const OVERS = [
  "search",
  "log",
  "person",
  "event",
  "thread",
  "promise",
  "organization",
] as const;
export type OverName = (typeof OVERS)[number];

/** What a form starts from. */
export interface About {
  /** The people who are in it already. */
  readonly with?: readonly number[];
  readonly thread?: number;
  readonly organization?: number;
  readonly circle?: number;
  /** The event a conversation tells about. */
  readonly event?: number;
  /** A day, as `2026-12-24`. */
  readonly on?: string;
  /** A name that was typed elsewhere. */
  readonly name?: string;
  /** The record the form changes, in place of making one. */
  readonly edit?: number;
}

const NUMBERS = ["thread", "organization", "circle", "event", "edit"] as const;
const TEXTS = ["on", "name"] as const;
/** So that nothing here has the name of something the screen keeps in the address. */
const keyOf = (name: keyof About) => `over.${name}`;

const read = (params: URLSearchParams): About => {
  const about: { -readonly [Key in keyof About]: About[Key] } = {};
  const people = params.get(keyOf("with"));
  if (people) about.with = people.split(",").map(Number);
  for (const name of NUMBERS) {
    const value = params.get(keyOf(name));
    if (value) about[name] = Number(value);
  }
  for (const name of TEXTS) {
    const value = params.get(keyOf(name));
    if (value) about[name] = value;
  }
  return about;
};

/** Says that it was opened from the screen under it, so that closing it goes back there. */
const OPENED = { isOpened: true };

const addressOf = (pathname: string, search: string, name?: OverName, about: About = {}) => {
  const params = new URLSearchParams(search);
  for (const key of [...params.keys()]) if (key.startsWith("over")) params.delete(key);
  if (name) params.set("over", name);
  for (const [key, value] of Object.entries(about)) {
    const text = String(value ?? "");
    if (text) params.set(keyOf(key as keyof About), text);
  }
  return { pathname, search: params.toString() };
};

/** Only the `linkTo` of `useOver`, for the lines of a list: there can be many. */
export function useLinkTo() {
  const { pathname, search, state } = useLocation();
  // As the address has it, without reading all of it.
  const isOver = /[?&]over=/.test(search);
  /** For a `Link` or a `LinkButton` that opens it: `linkTo("log", { with: [12] })`. */
  return (name: OverName, about?: About) => ({
    to: addressOf(pathname, search, name, about),
    // From one to another, such as from the search to adding a person, Back closes both.
    replace: isOver,
    state: isOver ? state : OPENED,
    preventScrollReset: true,
  });
}

/**
 * What is open over the screen is in the address, as `?over=log&over.with=12`, next to what the screen
 * keeps there. So it opens over any screen, Back closes it, and it is still there after loading again.
 */
export function useOver() {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const linkTo = useLinkTo();
  const now = new URLSearchParams(search);
  const over = OVERS.find((name) => name === now.get("over"));

  const open = (name: OverName, about?: About) => {
    const { to, ...options } = linkTo(name, about);
    navigate(to, options);
  };
  const close = () => {
    if (state?.isOpened) navigate(-1);
    else navigate(addressOf(pathname, search), { replace: true, preventScrollReset: true });
  };
  return { over, about: read(now), linkTo, open, close };
}
