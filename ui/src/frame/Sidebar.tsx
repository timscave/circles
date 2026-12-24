import type { ReactNode } from "react";
import { Link } from "react-router";
import { CircleSquare } from "../parts/CircleName";
import { classes } from "../parts/classes";
import { Icon, type IconName } from "../parts/Icon";
import { Mark } from "../parts/Mark";
import { circleAt, isAt, SCREENS, settingsAt, TODAY } from "./addresses";
import { useFrame } from "./FrameData";
import { useOver } from "./useOver";
import "./Sidebar.css";

/** `path` is the address of the screen, whose place is lit. */
export function Sidebar({ path }: { readonly path: string }) {
  const { counts, circles } = useFrame();
  const { linkTo } = useOver();
  return (
    <div className="sidebar">
      <div className="brand">
        <Mark />
        Circles
      </div>
      <Link {...linkTo("search")} className="sidebar-search" aria-keyshortcuts="Control+K">
        <Icon name="search" />
        Search
        <span className="mono" aria-hidden="true">
          Ctrl K
        </span>
      </Link>
      <Link {...linkTo("log")} className="sidebar-log" aria-keyshortcuts="N">
        <Icon name="plus" size={15} stroke={2.3} />
        Log a conversation
      </Link>
      <Places label="Screens">
        {SCREENS.map(({ name, at, icon }, index) => (
          <Place key={at} at={at} icon={icon} isHere={isAt(path, at)} keys={`Alt+${index + 1}`}>
            {name} {at === TODAY && counts.today > 0 && <b className="mono">{counts.today}</b>}
          </Place>
        ))}
      </Places>
      {circles.length > 0 && (
        <nav className="sidebar-circles" aria-label="Circles">
          <p aria-hidden="true">
            <span>Circles</span>
            <span>contact every</span>
          </p>
          {circles.map(({ id, name, colour, every }) => (
            <Link key={id} to={circleAt(id)}>
              <CircleSquare colour={colour} />
              <span className="sidebar-circle-name">{name}</span>{" "}
              <span className="mono">{every === null ? "no rhythm" : daysOf(every)}</span>
            </Link>
          ))}
        </nav>
      )}
      <Places label="Settings" isLast>
        <Place at={settingsAt("circles")} icon="settings" isHere={isAt(path, "/settings")}>
          Settings
        </Place>
      </Places>
    </div>
  );
}

const daysOf = (every: number) => (every === 1 ? "1 day" : `${every} days`);

interface PlacesProps {
  readonly label: string;
  readonly isLast?: boolean;
  readonly children: ReactNode;
}

function Places({ label, isLast, children }: PlacesProps) {
  return (
    <nav className={classes("places", isLast && "last")} aria-label={label}>
      {children}
    </nav>
  );
}

interface PlaceProps {
  readonly at: string;
  readonly icon: IconName;
  readonly isHere: boolean;
  readonly keys?: string;
  readonly children: ReactNode;
}

function Place({ at, icon, isHere, keys, children }: PlaceProps) {
  return (
    <Link to={at} aria-current={isHere ? "page" : undefined} aria-keyshortcuts={keys}>
      <Icon name={icon} />
      {children}
    </Link>
  );
}
