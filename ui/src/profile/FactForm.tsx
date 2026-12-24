import { useState } from "react";
import { RemoveButton } from "../fields/RemoveButton";
import { wordsOf } from "../fields/wordsOf";
import { InPlaceForm } from "../parts/InPlace";
import { TextArea } from "../parts/TextField";
import { type FactKind, type FactView, type Problem, useOpened, useWrite } from "../store";
import type { Owner } from "./owner";

interface FactFormProps {
  readonly owner: Owner;
  readonly kind: FactKind;
  /** Over the field: "Keep in mind". */
  readonly label: string;
  /** The one it changes. Without it, it adds one. */
  readonly fact?: FactView;
  readonly onClose: () => void;
}

/** One text of a profile, in place. */
export function FactForm({ owner, kind, label, fact, onClose }: FactFormProps) {
  const run = useWrite();
  const seen = useOpened();
  const [typed, setTyped] = useState(fact?.text ?? "");
  const [problem, setProblem] = useState<Problem>();
  const text = typed.trim();

  const save = () => {
    if (text === fact?.text) return onClose();
    const sent = fact
      ? run("edit_fact", { ...owner, entry: fact.entry, text }, { basedOn: seen, quiet: true })
      : run("add_fact", { ...owner, kind, text }, { quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };
  return (
    <InPlaceForm
      label={label}
      disabled={text === ""}
      error={wordsOf(problem)}
      onClose={onClose}
      onSubmit={save}
      remove={
        fact && (
          <RemoveButton
            look="quiet"
            onRemove={() => run("remove_entry", { ...owner, entry: fact.entry })}
          />
        )
      }
    >
      <TextArea label={label} value={typed} onChange={setTyped} />
    </InPlaceForm>
  );
}
