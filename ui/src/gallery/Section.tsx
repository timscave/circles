import type { ReactNode } from "react";
import { classes } from "../parts/classes";

interface SectionProps {
  readonly name: string;
  /** One thing under the other, each as wide as the page. */
  readonly wide?: boolean;
  /** Lined up at their tops. */
  readonly top?: boolean;
  readonly children: ReactNode;
}

/** One part of the gallery, with its name over it. */
export function Section({ name, wide, top, children }: SectionProps) {
  return (
    <section className="gallery-section" aria-label={name}>
      <h2>{name}</h2>
      <div className={classes("gallery-states", wide && "wide", top && "top")}>{children}</div>
    </section>
  );
}
