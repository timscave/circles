import { useRef, useState } from "react";
import { Button } from "../../parts/Button";
import { Dialog } from "../../parts/Form";
import { ToggleField } from "../../parts/Segmented";
import { TextField } from "../../parts/TextField";
import { type Access, useConnection, useFile, useWrite } from "../../store";

const MAY: readonly { readonly id: Access; readonly name: string }[] = [
  { id: "read_and_record", name: "Read and record" },
  { id: "read_only", name: "Read only" },
];

interface CopyableProps {
  readonly label: string;
  readonly note?: string;
  readonly text: string;
}

/** A text to take elsewhere, in one press. */
function Copyable({ label, note, text }: CopyableProps) {
  const [isCopied, setCopied] = useState(false);
  const field = useRef<HTMLOutputElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Without the clipboard it is selected, for Ctrl C.
      if (field.current) getSelection()?.selectAllChildren(field.current);
    }
  };
  return (
    <div>
      <span className="label">
        {label}
        {note !== undefined && <span className="optional"> {note}</span>}
      </span>
      <div className="copyable">
        <output ref={field} aria-label={label} className="mono">
          {text}
        </output>
        <Button aria-label={`Copy: ${label}`} onClick={copy}>
          {isCopied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}

/** Lets a program in. Its key is shown here once, and nowhere after "Done". */
export function AddAgent({ onClose }: { readonly onClose: () => void }) {
  const [name, setName] = useState("");
  const [may, setMay] = useState<Access>("read_and_record");
  const [isWaiting, setWaiting] = useState(false);
  const [key, setKey] = useState<string>();
  const [error, setError] = useState<string>();
  const run = useWrite();
  const { connected } = useConnection();
  const { status } = useFile();

  const add = async () => {
    // Only the server makes a key, so there is nothing to show while it is away.
    if (!connected) return setError("Circles does not answer. Try again in a moment.");
    setError(undefined);
    setWaiting(true);
    const { result, problem } = await run("add_agent", { name, may }, { quiet: true }).answer;
    setWaiting(false);
    if (problem) setError(problem.message);
    else if (result.key) setKey(result.key);
    else setError("The key was lost on its way. Remove this agent and add it again.");
  };

  if (key !== undefined) {
    return (
      <Dialog
        title={`${name.trim()} can come in`}
        submit="Done"
        isLast
        onClose={onClose}
        onSubmit={onClose}
      >
        <Copyable label="Its key" note="shown once" text={key} />
        {status && (
          <Copyable
            label="What it runs, with CIRCLES_KEY set to its key"
            text={`${status.program} mcp`}
          />
        )}
      </Dialog>
    );
  }
  return (
    <Dialog
      title="Add an agent"
      submit="Add"
      disabled={isWaiting || name.trim() === ""}
      {...(error !== undefined && { error })}
      onClose={onClose}
      onSubmit={add}
    >
      <TextField label="Name" value={name} onChange={setName} />
      <ToggleField label="What it may do" options={MAY} value={may} onChange={setMay} />
    </Dialog>
  );
}
