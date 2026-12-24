import { useEffect, useRef } from "react";

/**
 * What each key does, by its name: "N", "Ctrl K", "Alt 1". An answer that had nothing to do says so
 * with `false`, and the browser does what it would.
 */
export type Keys = Readonly<Record<string, () => unknown>>;

/** What was pressed, by its name. The digits go by their place: some keyboards need Shift for them. */
function nameOf(event: KeyboardEvent): string {
  const digit = /^Digit(\d)$/.exec(event.code)?.[1];
  const key = digit ?? (event.key.length === 1 ? event.key.toUpperCase() : event.key);
  const { ctrlKey, altKey, shiftKey, metaKey } = event;
  const held = [ctrlKey && "Ctrl", altKey && "Alt", shiftKey && "Shift", metaKey && "Meta"];
  return [...held.filter(Boolean), key].join(" ");
}

const isField = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && target.matches("input:not([type=checkbox]), textarea, select");

/** Answers to keys pressed anywhere in the page. */
export function useKeys(keys: Keys) {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // What has the focus was asked first, and a panel or a dialog is over all of this.
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      if (document.querySelector("dialog[open]")) return;
      // A key alone is typed in a field.
      if (isField(event.target) && !event.ctrlKey && !event.altKey) return;
      const answer = latest.current[nameOf(event)];
      if (answer && answer() !== false) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
