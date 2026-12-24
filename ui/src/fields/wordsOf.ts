import type { Problem } from "../store";

/** Why a write was refused and what to do next, in one text. */
export const wordsOf = (problem: Problem | undefined): string | undefined =>
  problem && [problem.message, problem.next].filter(Boolean).join(" ");
