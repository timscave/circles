import type { RhythmView, SetRhythmInput } from "../../store";

/** What is in the field: the rhythm of the circles, a number of days, or none. */
export interface RhythmChoice {
  readonly kind: "circles" | "days" | "never";
  /** As it is typed. */
  readonly days: string;
}

export const choiceOf = ({ own, days }: RhythmView): RhythmChoice => ({
  kind: own ? (days ? "days" : "never") : "circles",
  days: `${days ?? 30}`,
});

/** The part of the write that says it. */
export const rhythmInput = ({ kind, days }: RhythmChoice): Omit<SetRhythmInput, "person"> => {
  if (kind === "days") return { every: Number(days) };
  return kind === "never" ? { never: true } : {};
};

export const isSameRhythm = (one: RhythmChoice, other: RhythmChoice): boolean =>
  one.kind === other.kind && (one.kind !== "days" || Number(one.days) === Number(other.days));
