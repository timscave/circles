import { type ReactNode, useState } from "react";
import { RemoveButton } from "../fields/RemoveButton";
import { wordsOf } from "../fields/wordsOf";
import { InPlaceForm } from "../parts/InPlace";
import { TextArea, TextField } from "../parts/TextField";
import { type FactKind, type FactView, type Problem, useOpened, useWrite } from "../store";
import type { Owner } from "./owner";

/** A word or two. The others can be several lines. */
const SHORT: readonly FactKind[] = ["skill", "language", "interest"];

interface FactFormProps {
  readonly owner: Owner;
  readonly kind: FactKind;
  /** Over the field: "Keep in mind". */
  readonly label: string;
  /** The one it changes. Without it, it adds one. */
  readonly fact?: FactView;
  readonly onClose: () => void;
  /** Over the field: what is added. */
  readonly children?: ReactNode;
}

/** One text of a profile, in place. */
export function FactForm({ owner, kind, label, fact, onClose, children }: FactFormProps) {
  const run = useWrite();
  const seen = useOpened();
  const [typed, setTyped] = useState(fact?.text ?? "");
  const [problem, setProblem] = useState<Problem>();
  const text = typed.trim();

  const Field = SHORT.includes(kind) ? TextField : TextArea;

  const end = (sent: { problem?: Problem | undefined }) =>
    sent.problem ? setProblem(sent.problem) : onClose();
  const save = () => {
    if (text === fact?.text) return onClose();
    const sent = fact
      ? run("edit_fact", { ...owner, entry: fact.entry, text }, { basedOn: seen, quiet: true })
      : run("add_fact", { ...owner, kind, text }, { quiet: true });
    end(sent);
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
            onRemove={() => end(run("remove_entry", { ...owner, entry: fact.entry }))}
          />
        )
      }
    >
      {children}
      <Field autoFocus label={label} value={typed} onChange={setTyped} />
    </InPlaceForm>
  );
}
