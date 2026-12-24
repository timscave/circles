import { useState } from "react";
import { daysOf, EveryField, everyText } from "../../fields/EveryField";
import { wordsOf } from "../../fields/wordsOf";
import { Button } from "../../parts/Button";
import { sendWithKeys } from "../../parts/Form";
import { type CircleView, type Problem, useOpened, useWrite } from "../../store";

interface CircleRhythmProps {
  readonly circle: CircleView;
  readonly onClose: () => void;
}

const startInField = (form: HTMLFormElement | null) => {
  const field = form?.querySelector("input");
  field?.focus();
  field?.select();
};

/** The rhythm of a circle, changed over its people. */
export function CircleRhythm({ circle, onClose }: CircleRhythmProps) {
  const run = useWrite();
  const seen = useOpened();
  const [value, setValue] = useState(() => everyText(circle.every));
  const [problem, setProblem] = useState<Problem>();
  const every = daysOf(value);

  const save = () => {
    if (every === undefined) return;
    if (every !== (circle.every ?? null)) {
      const input = { circle: circle.id, every };
      const sent = run("edit_circle", input, { basedOn: seen, quiet: true });
      if (sent.problem) return setProblem(sent.problem);
    }
    onClose();
  };
  return (
    <form
      ref={startInField}
      className="circle-rhythm"
      aria-label={`The rhythm of ${circle.name}`}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      onKeyDown={(event) => {
        sendWithKeys(event, save, { short: true });
        if (event.key === "Escape") onClose();
      }}
    >
      <EveryField value={value} onChange={setValue} />
      <Button onClick={onClose}>Cancel</Button>
      <Button type="submit" look="main" disabled={every === undefined}>
        Save
      </Button>
      {problem && (
        <p className="field-error" role="alert">
          {wordsOf(problem)}
        </p>
      )}
    </form>
  );
}
