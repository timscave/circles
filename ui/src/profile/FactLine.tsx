import type { FactView } from "../store";
import { Via } from "./Via";
import "./profile.css";

interface FactLineProps {
  readonly fact: Pick<FactView, "text" | "via">;
  /** `line` is a line of its own, `word` stands among others, and `tag` has a border. */
  readonly look: "line" | "word" | "tag";
  /** From `useOneInPlace`: it opens the form of this one. */
  readonly opener: { readonly id: string; readonly onClick: () => void };
}

/** A fact of a profile, with the agent that added it. Pressing it opens its form. */
export function FactLine({ fact: { text, via }, look, opener }: FactLineProps) {
  return (
    <button type="button" className={`fact fact-${look}`} {...opener}>
      {text}
      <Via agent={via} />
    </button>
  );
}
