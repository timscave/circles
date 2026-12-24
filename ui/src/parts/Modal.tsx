import { type ReactNode, useLayoutEffect, useRef } from "react";
import "./Modal.css";

interface ModalProps {
  readonly look: "panel" | "dialog" | "box";
  /** Its name for a screen reader. */
  readonly label: string;
  /** Called by Esc. */
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export const FIRST_FIELD = "input:not([type=checkbox]), textarea, select";

/**
 * Over the page, which cannot be used until it closes. Tab stays inside and the focus goes back to
 * where it was: the browser's own dialog does both. The focus starts in the field that asks for it
 * with `autoFocus`, else in the first one, else on Cancel, so that Enter alone never deletes.
 */
export function Modal({ look, label, onClose, children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const open = dialog.current;
    if (!open) return;
    open.showModal();
    const places = ["[data-autofocus]", FIRST_FIELD, "footer button"];
    const start = places.map((place) => open.querySelector<HTMLElement>(place)).find(Boolean);
    start?.focus();
    return () => open.close();
  }, []);
  const isLeaving = useRef(false);
  /** Once: in a field for a day, Chromium says one Esc three times, and each would go back a page. */
  const leave = () => {
    if (!isLeaving.current) onClose();
    isLeaving.current = true;
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Esc does the same
    <dialog
      ref={dialog}
      className={`modal modal-${look}`}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        leave();
      }}
      // The browser closes it by itself on a second Esc.
      onClose={() => dialog.current?.open === false && leave()}
      // Beside the search, which holds nothing that could be lost. A form closes by its own buttons.
      onClick={(event) => look === "box" && event.target === event.currentTarget && leave()}
    >
      {children}
    </dialog>
  );
}
