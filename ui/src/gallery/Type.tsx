import { Section } from "./Section";

const WEIGHTS = [400, 500, 600];

export function Type() {
  return (
    <Section name="Type">
      {WEIGHTS.map((weight) => (
        <p key={weight} style={{ fontWeight: weight }}>
          Lea Petit and Tomáš Łukasz, {weight}
        </p>
      ))}
      {WEIGHTS.map((weight) => (
        <p key={weight} className="mono" style={{ fontWeight: weight }}>
          Thu 24 Dec 10:00, {weight}
        </p>
      ))}
    </Section>
  );
}
