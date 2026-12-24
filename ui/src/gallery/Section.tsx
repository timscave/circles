import type { ReactNode } from "react";

interface SectionProps {
  readonly name: string;
  readonly children: ReactNode;
}

/** One part of the gallery, with its name over it. */
export function Section({ name, children }: SectionProps) {
  return (
    <section className="gallery-section" aria-label={name}>
      <h2>{name}</h2>
      <div className="gallery-states">{children}</div>
    </section>
  );
}
