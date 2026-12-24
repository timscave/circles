import { Outlet, ScrollRestoration, useLocation, useNavigate } from "react-router";
import { Notice } from "../parts/Notice";
import { aboutPage, SCREENS } from "./addresses";
import { useFrame } from "./FrameData";
import { useFocusKept } from "./focus";
import { type Keys, useKeys } from "./keys";
import { useRemembered } from "./recent";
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
  const { notice, onDismissNotice } = useFrame();
  useRemembered(pathname);
  useFocusKept();

  const screens: Keys = Object.fromEntries(
    SCREENS.map(({ at }, index) => [`Alt ${index + 1}`, () => navigate(at)]),
  );
  useKeys({
    ...screens,
    "Ctrl K": () => open("search"),
    N: () => open("log", aboutPage(pathname)),
    ArrowUp: enterList,
    ArrowDown: enterList,
  });

  const said = notice && (
    <Notice
      key={`${notice.id} ${notice.message}`}
      message={notice.message}
      next={notice.next}
      refused={notice.refused}
      onDismiss={onDismissNotice}
    />
  );
  return (
    <div className="frame">
      <Sidebar path={pathname} />
      <main>
        <Outlet />
      </main>
      {/* Always there: what comes together with its words may not be said by a screen reader. */}
      <div role="status">{!notice?.refused && said}</div>
      {notice?.refused && said}
      <ScrollRestoration />
    </div>
  );
}
