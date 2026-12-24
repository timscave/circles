import { type ReactNode, useId } from "react";
import { classes } from "./classes";
import "./Section.css";

interface SectionProps {
  readonly title: string;
  readonly count?: number;
  /** On the right of the title: a small button. */
  readonly action?: ReactNode;
  /** The heavy rule above it. The first section under tabs has none: the tabs drew it. */
  readonly ruled?: boolean;
  readonly children: ReactNode;
}

/** A part of a screen under a title. */
export function Section({ title, count, action, ruled = true, children }: SectionProps) {
  const id = useId();
  return (
    <section className={classes("section", ruled && "ruled")} aria-labelledby={id}>
      <header>
        <h2 id={id}>
          {title}
          {count !== undefined && <span className="section-count mono"> {count}</span>}
        </h2>
        {action}
      </header>
      {children}
    </section>
  );
}
