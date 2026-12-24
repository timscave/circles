import { Section } from "./Section";

const TOKENS = [
  "ink",
  "ink-2",
  "paper",
  "white",
  "tint",
  "lit",
  "rule",
  "rule-tint",
  "edge",
  "underline",
  "slate",
  "hint",
  "blue",
  "blue-t",
  "late",
  "side-t",
  "side-m",
  "side-l",
  "ring-track",
  "ring-late",
  "org-mark",
];
const CIRCLES = ["blue", "teal", "ochre", "violet", "rust", "green", "rose", "slate"];

export function Colours() {
  return (
    <>
      <Section name="Colours">
        {TOKENS.map((name) => (
          <span key={name} className="gallery-colour">
            <i style={{ background: `var(--${name})` }} />
            {name}
          </span>
        ))}
      </Section>
      <Section name="The colours of a circle">
        {CIRCLES.map((name) => (
          <span key={name} className="gallery-colour">
            <i style={{ background: `var(--circle-${name})` }} />
            <i style={{ background: `var(--circle-${name}-tint)` }} />
            {name}
          </span>
        ))}
      </Section>
    </>
  );
}
