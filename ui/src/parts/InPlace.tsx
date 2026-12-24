import {
  type KeyboardEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "./Button";
import { Card } from "./Card";
import { sendWithKeys } from "./Form";
import "./InPlace.css";

/**
 * For something that becomes a form where it stands. `opener` goes to the button that opens it, which
 * has the focus again once the form is closed.
 *
 *     const { isOpen, opener, close } = useInPlace();
 *     return isOpen ? <NoteForm onClose={close} /> : <Button {...opener}>Add</Button>;
 */
export function useInPlace() {
  const id = useId();
  const [isOpen, setOpen] = useState(false);
  const [closed, setClosed] = useState(0);
  useLayoutEffect(() => {
    if (closed > 0) document.getElementById(id)?.focus();
  }, [closed, id]);
  return {
    isOpen,
    opener: { id, onClick: () => setOpen(true) },
    close: () => {
      setOpen(false);
      setClosed((count) => count + 1);
    },
  };
}

interface InPlaceFormProps {
  /** Its name for a screen reader. */
  readonly label: string;
  /** Called by Cancel and by Esc. */
  readonly onClose: () => void;
  /** Called by Save and by Ctrl Enter. */
  readonly onSubmit: () => void;
  /** While something is missing. */
  readonly disabled?: boolean;
  /** Under the fields: what saving does. */
  readonly note?: ReactNode;
  /** What went wrong, with what to do next. */
  readonly error?: string;
  /** Left of the buttons: Remove or Delete. */
  readonly remove?: ReactNode;
  readonly children: ReactNode;
}

/** A small form in the page. The focus starts in the field with `autoFocus`, else in the first one. */
export function InPlaceForm(props: InPlaceFormProps) {
  const { label, onClose, onSubmit, disabled, note, error, remove, children } = props;
  const form = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    const start =
      form.current?.querySelector<HTMLElement>("[data-autofocus]") ??
      form.current?.querySelector<HTMLElement>("input, textarea, select");
    start?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    sendWithKeys(event, onSubmit, disabled);
    // In an open list Esc closes the list.
    const isInList = (event.target as Element).matches("option");
    if (event.key === "Escape" && !event.defaultPrevented && !isInList) onClose();
  };

  return (
    <form
      ref={form}
      className="in-place"
      aria-label={label}
      noValidate
      onKeyDown={onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
      {note && <p className="form-note mono">{note}</p>}
      {error !== undefined && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <footer>
        <span>{remove}</span>
        <Button small onClick={onClose}>
          Cancel
        </Button>
        <Button small type="submit" look="main" disabled={disabled}>
          Save
        </Button>
      </footer>
    </form>
  );
}

/** The card while it is edited, in the place of the card. */
export function CardForm(props: InPlaceFormProps) {
  const { label, children, ...form } = props;
  return (
    <Card label={label}>
      <InPlaceForm label={label} {...form}>
        <h2>{label}</h2>
        {children}
      </InPlaceForm>
    </Card>
  );
}
