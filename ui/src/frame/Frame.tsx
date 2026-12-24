import { Outlet, ScrollRestoration, useLocation, useNavigate } from "react-router";
import { SCREENS } from "./addresses";
import { type Keys, useKeys } from "./keys";
import { Sidebar } from "./Sidebar";
import { useOver } from "./useOver";
import "./Frame.css";

/** Into the list of the screen from outside it: to the line it was left at, or the first one. */
const enterList = () => {
  const line = document.querySelector<HTMLElement>('main [data-line-link][tabindex="0"]');
  line?.focus();
  return line !== null;
};

/** The sidebar and the keys, around every screen. */
export function Frame() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { open } = useOver();

  const screens: Keys = Object.fromEntries(
    SCREENS.map(({ at }, index) => [`Alt ${index + 1}`, () => navigate(at)]),
  );
  useKeys({
    ...screens,
    "Ctrl K": () => open("search"),
    N: () => open("log"),
    ArrowUp: enterList,
    ArrowDown: enterList,
  });

  return (
    <div className="frame">
      <Sidebar path={pathname} />
      <main>
        <Outlet />
      </main>
      <ScrollRestoration />
    </div>
  );
}
