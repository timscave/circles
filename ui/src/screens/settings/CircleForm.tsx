import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { daysOf, EveryField, everyText } from "../../fields/EveryField";
import { Button } from "../../parts/Button";
import { ColourField } from "../../parts/ColourField";
import type { CircleColour } from "../../parts/colours";
import { Dialog, sendWithKeys } from "../../parts/Form";
import { TextField } from "../../parts/TextField";
import { useOpened, useWrite } from "../../store";

interface CircleFormProps {
  /** The circle as it is. Without a number it is a new one. */
  readonly start: {
    readonly id?: number;
    readonly name: string;
    readonly colour: CircleColour;
    readonly every: number | null;
    /** How many are in it. */
    readonly people: number;
  };
  readonly onClose: () => void;
}

/** One circle, in the place of its line. Enter or Ctrl Enter saves and Esc closes. */
export function CircleForm({ start, onClose }: CircleFormProps) {
  const { id } = start;
  const [name, setName] = useState(start.name);
  const [colour, setColour] = useState(start.colour);
  const [rhythm, setRhythm] = useState(() => everyText(start.every));
  const [error, setError] = useState<string>();
  const [isDeleting, setDeleting] = useState(false);
  const run = useWrite();
  const basedOn = useOpened();
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const field = form.current?.querySelector("input");
    field?.focus();
    form.current?.scrollIntoView?.({ block: "nearest" });
  }, []);

  const save = () => {
    const every = daysOf(rhythm);
    if (every === undefined || every === 0) {
      setError("Say how many days, or choose no rhythm.");
      return;
    }
    if (name.trim() === start.name && colour === start.colour && every === start.every) {
      return onClose();
    }
    const { problem } =
      id === undefined
        ? run("add_circle", { name, colour, every }, { quiet: true })
        : run("edit_circle", { circle: id, name, colour, every }, { basedOn, quiet: true });
    if (problem) setError(problem.message);
    else onClose();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    sendWithKeys(event, save, { short: true });
    if (event.key !== "Escape") return;
    event.preventDefault();
    onClose();
  };

  return (
    <>
      <form
        ref={form}
        className="circle-form"
        aria-label={id === undefined ? "Add a circle" : `Edit ${start.name}`}
        noValidate
        onKeyDown={onKeyDown}
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <TextField label="Name" value={name} onChange={setName} />
        <ColourField label="Colour" value={colour} onChange={setColour} />
        <EveryField value={rhythm} onChange={setRhythm} />
        {error !== undefined && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <footer>
          {id !== undefined && (
            <Button look="delete" onClick={() => setDeleting(true)}>
              Delete the circle
            </Button>
          )}
          <span />
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" look="main">
            {id === undefined ? "Add" : "Save"}
          </Button>
        </footer>
      </form>
      {isDeleting && id !== undefined && (
        <Dialog
          title={`Delete ${start.name}?`}
          submit="Delete"
          danger
          onClose={() => setDeleting(false)}
          onSubmit={() => {
            run("delete_circle", { circle: id });
            onClose();
          }}
        >
          <p>Its rhythm goes with it.</p>
          {start.people > 0 && <p>Its people stay, with their conversations and promises.</p>}
        </Dialog>
      )}
    </>
  );
}
