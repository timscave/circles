import type { KeyboardEvent, ReactNode } from "react";
import { Button, IconButton } from "./Button";
import { classes } from "./classes";
import { FIRST_FIELD, Modal } from "./Modal";
import "./Form.css";

/**
 * Ctrl Enter sends a form. Enter in a field does not: the form may be half filled in. Only a form of a
 * line or two is `short`, and Enter sends it too.
 */
export function sendWithKeys(
  event: KeyboardEvent,
  onSubmit: () => void,
  { disabled = false, short = false } = {},
) {
  if (event.key !== "Enter" || event.defaultPrevented) return;
  if (event.ctrlKey) {
    event.preventDefault();
    if (!disabled) onSubmit();
  } else if (!short && (event.target as Element).matches("input")) event.preventDefault();
}

interface FormProps {
  readonly title: string;
  /** Called by the cross, by Cancel and by Esc. */
  readonly onClose: () => void;
  /** Called by the button and by Ctrl Enter. */
  readonly onSubmit: () => void;
  /** The word on the button: "Save", "Add", "Start". */
  readonly submit: string;
  /** While something is missing. */
  readonly disabled?: boolean;
  /** The button deletes something. */
  readonly danger?: boolean;
  /** There is nothing left to cancel: only the button that closes it. */
  readonly isLast?: boolean;
  /** Left of the buttons: what saving does, such as where the next contact lands. */
  readonly note?: ReactNode;
  /** What went wrong, with what to do next. */
  readonly error?: string;
  readonly children?: ReactNode;
}

function Form(props: FormProps) {
  const { title, onClose, onSubmit, submit, disabled, danger, isLast } = props;
  const { note, error, children } = props;

  return (
    <form
      className="form"
      noValidate
      onKeyDown={(event) => sendWithKeys(event, onSubmit, { disabled })}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <header>
        <h2>{title}</h2>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </header>
      <div className="form-body">{children}</div>
      {error !== undefined && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <footer>
        <div className="form-note mono">{note}</div>
        {!isLast && <Button onClick={onClose}>Cancel</Button>}
        <Button type="submit" look={danger ? "danger" : "main"} disabled={disabled}>
          {submit}
        </Button>
      </footer>
    </form>
  );
}

interface SidePanelProps extends FormProps {
  /** Lower fields, for a form with many. */
  readonly compact?: boolean;
}

/** A form on the right edge, over the screen it was opened from. */
export function SidePanel({ compact, ...form }: SidePanelProps) {
  return (
    <Modal look="panel" label={form.title} onClose={form.onClose}>
      <div className={classes("side-panel", compact && "compact")}>
        <Form {...form} />
      </div>
    </Modal>
  );
}

/** A question in the middle: closing a thread, or deleting. */
export function Dialog(form: FormProps) {
  return (
    <Modal look="dialog" label={form.title} onClose={form.onClose}>
      <Form {...form} />
    </Modal>
  );
}

interface FormPartProps {
  readonly title: string;
  readonly onRemove: () => void;
  readonly children: ReactNode;
}

/** The button that opened the part may be gone. In a form that opens with it, the form decides. */
const startInField = (part: HTMLElement | null) =>
  (
    part?.querySelector<HTMLElement>("[data-autofocus]") ??
    part?.querySelector<HTMLElement>(FIRST_FIELD)
  )?.focus();

/** A further part of a form, opened by a button that adds it. The focus starts in it as in a `Modal`. */
export function FormPart({ title, onRemove, children }: FormPartProps) {
  return (
    <section ref={startInField} className="form-part" aria-label={title}>
      <header>
        {title}
        <Button look="quiet" aria-label={`Remove: ${title}`} onClick={onRemove}>
          Remove
        </Button>
      </header>
      {children}
    </section>
  );
}

/** Fields beside each other. */
export function FieldRow({ children }: { readonly children: ReactNode }) {
  return <div className="field-row">{children}</div>;
}
