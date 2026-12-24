import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { Button } from "../../parts/Button";
import { Checkbox } from "../../parts/Checkbox";
import { ColourField } from "../../parts/ColourField";
import type { CircleColour } from "../../parts/colours";
import { FieldBox, Labelled } from "../../parts/Field";
import { Dialog } from "../../parts/Form";
import { TextField } from "../../parts/TextField";
import { useOpened, useWrite } from "../../store";

interface CircleFormProps {
  /** The circle as it is. Without a number it is a new one. */
  readonly start: {
    readonly id?: number;
    readonly name: string;
    readonly colour: CircleColour;
    readonly every: number | null;
  };
  readonly onClose: () => void;
}

/** One circle, in the place of its line. Enter saves and Esc closes. */
export function CircleForm({ start, onClose }: CircleFormProps) {
  const { id } = start;
  const [name, setName] = useState(start.name);
  const [colour, setColour] = useState(start.colour);
  const [days, setDays] = useState(String(start.every ?? 30));
  const [hasRhythm, setRhythm] = useState(start.every !== null);
  const [error, setError] = useState<string>();
  const [isDeleting, setDeleting] = useState(false);
  const run = useWrite();
  const basedOn = useOpened();
  const daysId = useId();
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const field = form.current?.querySelector("input");
    field?.focus();
    form.current?.scrollIntoView?.({ block: "nearest" });
  }, []);

  const save = () => {
    const every = hasRhythm ? Number(days) : null;
    if (every !== null && (!/^\d+$/.test(days.trim()) || every === 0)) {
      setError("Say how many days, or choose no rhythm.");
      return;
    }
    const { problem } =
      id === undefined
        ? run("add_circle", { name, colour, every }, { quiet: true })
        : run("edit_circle", { circle: id, name, colour, every }, { basedOn, quiet: true });
    if (problem) setError(problem.message);
    else onClose();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || isDeleting) return;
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
        <Labelled label="Contact every" htmlFor={daysId}>
          <span className="circle-days">
            <FieldBox>
              <input
                id={daysId}
                inputMode="numeric"
                autoComplete="off"
                value={hasRhythm ? days : ""}
                disabled={!hasRhythm}
                onChange={(event) => setDays(event.target.value)}
              />
            </FieldBox>
            days
            <Checkbox
              label="No rhythm"
              checked={!hasRhythm}
              onChange={(checked) => setRhythm(!checked)}
            />
          </span>
        </Labelled>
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
          title={`Delete ${start.name}`}
          submit="Delete"
          danger
          onClose={() => setDeleting(false)}
          onSubmit={() => {
            run("delete_circle", { circle: id });
            onClose();
          }}
        >
          <p>Its people stay in the address book, without its rhythm.</p>
        </Dialog>
      )}
    </>
  );
}
