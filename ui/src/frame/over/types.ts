import type { About } from "../useOver";

/** What opens over a screen. */
export interface OverProps {
  /** What it starts from. */
  readonly about: About;
  readonly onClose: () => void;
}
