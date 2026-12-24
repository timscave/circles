import { useLocation, useNavigate } from "react-router";

/** What opens over a screen: the search, and the four forms. */
export const OVERS = ["search", "log", "person", "event", "thread"] as const;
export type OverName = (typeof OVERS)[number];

/** Says that it was opened from the screen under it, so that closing it goes back there. */
const OPENED = { isOpened: true };

/**
 * What is open over the screen is in the address, as `?over=log`, next to what the screen keeps there.
 * So it opens over any screen, Back closes it, and it is still there after loading again.
 */
export function useOver() {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const over = OVERS.find((name) => name === new URLSearchParams(search).get("over"));

  const addressOf = (name?: OverName) => {
    const params = new URLSearchParams(search);
    if (name) params.set("over", name);
    else params.delete("over");
    return { pathname, search: params.toString() };
  };
  /** For a `Link` or a `LinkButton` that opens it. */
  const linkTo = (name: OverName) => ({
    to: addressOf(name),
    // From one to another, such as from the search to adding a person, Back closes both.
    replace: over !== undefined,
    state: over === undefined ? OPENED : state,
    preventScrollReset: true,
  });
  const open = (name: OverName) => {
    const { to, ...options } = linkTo(name);
    navigate(to, options);
  };
  const close = () => {
    if (state?.isOpened) navigate(-1);
    else navigate(addressOf(), { replace: true, preventScrollReset: true });
  };
  return { over, linkTo, open, close };
}
