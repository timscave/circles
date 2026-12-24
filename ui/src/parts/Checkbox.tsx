import { classes } from "./classes";
import "./Checkbox.css";

interface PromiseBoxProps {
  /** What was promised: its name for a screen reader. */
  readonly label: string;
  readonly state: "open" | "kept" | "let go";
  /** Keeps it, or opens it again. Without it the box only shows the state. */
  readonly onChange?: (kept: boolean) => void;
}

/** The box before a promise. Ticking it keeps the promise. */
export function PromiseBox({ label, state, onChange }: PromiseBoxProps) {
  return (
    <input
      type="checkbox"
      className={classes("box", state === "let go" && "let-go")}
      aria-label={state === "let go" ? `${label}, let go` : label}
      checked={state === "kept"}
      disabled={!onChange}
      onChange={(event) => onChange?.(event.target.checked)}
    />
  );
}

interface CheckboxProps {
  readonly label: string;
  /** A few words on the right: "you · by 24 Dec". The line then has the width of the form. */
  readonly detail?: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

/** Yes or no in a form, with its words beside it. */
export function Checkbox({ label, detail, checked, onChange }: CheckboxProps) {
  return (
    <label className={classes("checkbox", detail !== undefined && "wide")}>
      <input
        type="checkbox"
        className="box"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="checkbox-label">{label}</span>
      {detail !== undefined && <span className="checkbox-detail mono">{detail}</span>}
    </label>
  );
}
