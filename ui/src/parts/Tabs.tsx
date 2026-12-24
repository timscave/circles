import { Link } from "react-router";
import "./Tabs.css";

interface TabsProps {
  /** Its name for a screen reader. */
  readonly label: string;
  readonly tabs: readonly { readonly name: string; readonly count?: number; readonly to: string }[];
  /** The address of the one that is open. */
  readonly current: string;
}

/** The parts of a page. Each has an address, which takes the place of the last one: Back leaves the page. */
export function Tabs({ label, tabs, current }: TabsProps) {
  return (
    <nav className="tabs" aria-label={label}>
      {tabs.map(({ name, count, to }) => (
        <Link key={to} to={to} replace aria-current={to === current ? "page" : undefined}>
          {name}
          {count !== undefined && <span className="mono"> {count}</span>}
        </Link>
      ))}
    </nav>
  );
}
