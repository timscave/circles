import { useState } from "react";
import { wordsOf } from "../../fields/wordsOf";
import { Dialog } from "../../parts/Form";
import { ToggleField } from "../../parts/Segmented";
import { TextArea } from "../../parts/TextField";
import {
  type CloseThreadInput,
  type Problem,
  type ThreadView,
  useOpened,
  useWrite,
} from "../../store";

const OUTCOMES = [
  { id: "landed", name: "Landed" },
  { id: "not_landed", name: "Not landed" },
  { id: "dropped", name: "Dropped" },
] as const;

interface CloseThreadProps {
  readonly thread: ThreadView;
  readonly onClose: () => void;
}

/** Asks how it ended, and for one line to remember. */
export function CloseThread({ thread, onClose }: CloseThreadProps) {
  const { id, title, open_promises: open } = thread;
  const run = useWrite();
  const seen = useOpened();
  const [outcome, setOutcome] = useState<CloseThreadInput["outcome"]>("landed");
  const [line, setLine] = useState("");
  const [problem, setProblem] = useState<Problem>();

  const save = () => {
    const input = { thread: id, outcome, line: line.trim() };
    const sent = run("close_thread", input, { basedOn: seen, quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };
  return (
    <Dialog
      title="Close the thread"
      submit="Close it"
      note={
        open > 0 && (
          <>
            The <b>{open === 1 ? "open promise" : `${open} open promises`}</b>{" "}
            {open === 1 ? "stays" : "stay"} open
          </>
        )
      }
      error={wordsOf(problem)}
      onClose={onClose}
      onSubmit={save}
    >
      <ToggleField
        label={`${title} · how did it end?`}
        options={OUTCOMES}
        value={outcome}
        onChange={setOutcome}
      />
      <TextArea label="One line to remember" optional lines={2} value={line} onChange={setLine} />
    </Dialog>
  );
}
