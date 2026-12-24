import { Button } from "../parts/Button";
import { useInPlace } from "../parts/InPlace";
import { Section } from "../parts/Section";
import type { FactView } from "../store";
import { FactForm } from "./FactForm";
import type { Owner } from "./owner";
import { Via } from "./Via";
import "./profile.css";

const KEEP = { kind: "keep_in_mind", label: "Keep in mind" } as const;

interface NoteProps {
  readonly owner: Owner;
  readonly fact: FactView;
}

/** A note, which becomes a form where it stands. */
function Note({ owner, fact }: NoteProps) {
  const { isOpen, opener, close } = useInPlace();
  if (isOpen) return <FactForm {...KEEP} owner={owner} fact={fact} onClose={close} />;
  return (
    <button type="button" className="note" {...opener}>
      {fact.text}
      <Via agent={fact.via} />
    </button>
  );
}

interface KeepInMindProps {
  readonly owner: Owner;
  readonly facts: readonly FactView[];
  readonly ruled?: boolean;
}

/** What to keep in mind about a person or an organization. */
export function KeepInMind({ owner, facts, ruled }: KeepInMindProps) {
  const { isOpen, opener, close } = useInPlace();
  return (
    <Section
      title={KEEP.label}
      ruled={ruled}
      action={
        <Button small aria-label="Add something to keep in mind" {...opener}>
          Add
        </Button>
      }
    >
      {isOpen && <FactForm {...KEEP} owner={owner} onClose={close} />}
      {facts.map((fact) => (
        <Note key={fact.entry} owner={owner} fact={fact} />
      ))}
      {facts.length === 0 && !isOpen && <p className="section-empty">Nothing yet.</p>}
    </Section>
  );
}
