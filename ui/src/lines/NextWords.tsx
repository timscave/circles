import { classes } from "../parts/classes";
import type { NextView } from "../store";
import "./lines.css";

const toneOf = ({ late, delay }: NextView) =>
  late > 0 ? "late" : delay === "today" ? "today" : undefined;

/** The days left until the next contact with someone: blue today, and rust when they are past. */
export const NextWords = ({ next }: { readonly next: NextView }) => (
  <span className={classes("next-words mono", toneOf(next))}>{next.short}</span>
);
