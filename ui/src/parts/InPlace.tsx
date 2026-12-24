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
  const { open, opener, close } = useOneInPlace();
  return { isOpen: open !== undefined, opener: opener("add"), close };
}

/** What is open among the lines of a section: an entry by its number, or a new one. */
export type OpenPlace = ReturnType<typeof useOneInPlace>;

/** The same for the entries of a section. One is open at a time. */
export function useOneInPlace() {
  const id = useId();
  const [open, setOpen] = useState<number | "add">();
  const [closed, setClosed] = useState<{ readonly key: typeof open }>();
  useLayoutEffect(() => {
    if (closed) document.getElementById(`${id}-${closed.key}`)?.focus();
  }, [closed, id]);
  return {
    open,
    opener: (key: number | "add") => ({ id: `${id}-${key}`, onClick: () => setOpen(key) }),
    close: () => {
      setOpen(undefined);
      setClosed({ key: open });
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
    sendWithKeys(event, onSubmit, { disabled });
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

/** The card of a page while it is edited, in the place of the card and with the title of the page. */
export function CardForm(props: InPlaceFormProps) {
  const { label, children, ...form } = props;
  return (
    <Card label={label}>
      <InPlaceForm label={label} {...form}>
        <h1>{label}</h1>
        {children}
      </InPlaceForm>
    </Card>
  );
}
