/** The eight colours of a circle, in the order they are offered. */
export const CIRCLE_COLOURS = [
  "blue",
  "teal",
  "ochre",
  "violet",
  "rust",
  "green",
  "rose",
  "slate",
] as const;
export type CircleColour = (typeof CIRCLE_COLOURS)[number];
