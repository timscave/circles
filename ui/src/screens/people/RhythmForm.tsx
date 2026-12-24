import { useState } from "react";
import { NextNote } from "../../fields/NextNote";
import { wordsOf } from "../../fields/wordsOf";
import { InPlaceForm } from "../../parts/InPlace";
import { type PersonView, type Problem, useOpened, usePreview, useWrite } from "../../store";
import { RhythmField } from "./RhythmField";
import { choiceOf, isSameRhythm, rhythmInput } from "./rhythm";

interface RhythmFormProps {
  readonly person: PersonView;
  readonly onClose: () => void;
}

/** The rhythm on the card, while it is changed. */
export function RhythmForm({ person, onClose }: RhythmFormProps) {
  const run = useWrite();
  const seen = useOpened();
  const [start] = useState(() => choiceOf(person.rhythm));
  const [rhythm, setRhythm] = useState(start);
  const [problem, setProblem] = useState<Problem>();
  const input = { person: person.id, ...rhythmInput(rhythm) };
  const isSame = isSameRhythm(rhythm, start);
  const isEmpty = rhythm.kind === "days" && rhythm.days === "";
  const preview = usePreview("set_rhythm", isSame || isEmpty ? undefined : input);

  const save = () => {
    if (isSame) return onClose();
    const sent = run("set_rhythm", input, { basedOn: seen, quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };
  return (
    <InPlaceForm
      label="Change the rhythm"
      disabled={isEmpty}
      note={<NextNote contacts={preview.result?.next_contacts ?? []} />}
      error={wordsOf(preview.problem ?? problem)}
      onClose={onClose}
      onSubmit={save}
    >
      <RhythmField person={person} value={rhythm} onChange={setRhythm} />
    </InPlaceForm>
  );
}
