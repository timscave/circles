import {
  Children,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from "react";
import { isPlain, keepOneTabStop, lineOf, linksIn, moveBy } from "./roving";

interface ListProps {
  /** Its name for a screen reader. */
  readonly label: string;
  /** Lines. */
  readonly children: ReactNode;
}

/**
 * Lines that are walked with Up, Down, Home and End. Enter opens one, and Tab goes to the buttons of
 * the one with the focus. For a list that can be long, `VirtualList`.
 */
export function List({ label, children }: ListProps) {
  const list = useRef<HTMLUListElement>(null);
  /** The line last used, and its place. */
  const last = useRef<{ link: HTMLElement; at: number }>(undefined);
  const hasFocus = useRef(false);

  // After every drawing: the lines may have changed. The stop is the line last used, or the one that
  // took its place, and it has the focus again when what had it went away.
  useLayoutEffect(() => {
    if (!list.current) return;
    const links = linksIn(list.current);
    const { link, at = 0 } = last.current ?? {};
    const stop = links.find((one) => one === link) ?? links[Math.min(at, links.length - 1)];
    keepOneTabStop(links, stop);
    if (hasFocus.current && document.activeElement === document.body) stop?.focus();
  });

  const indexOf = (links: readonly HTMLElement[], target: EventTarget) =>
    links.findIndex((link) => lineOf(link)?.contains(target as Element));

  const onFocus = (event: FocusEvent) => {
    if (!list.current) return;
    const links = linksIn(list.current);
    const at = indexOf(links, event.target);
    const link = links[at];
    if (!link) return;
    last.current = { link, at };
    hasFocus.current = true;
    keepOneTabStop(links, link);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!list.current || !isPlain(event)) return;
    const links = linksIn(list.current);
    const at = indexOf(links, event.target);
    const to = at < 0 ? undefined : moveBy(event.key, at, links.length);
    if (to === undefined) return;
    event.preventDefault();
    links[to]?.focus();
  };

  return (
    <ul
      ref={list}
      aria-label={label}
      onFocus={onFocus}
      onBlur={() => {
        hasFocus.current = false;
      }}
      onKeyDown={onKeyDown}
    >
      {Children.map(children, (line) => (
        <li>{line}</li>
      ))}
    </ul>
  );
}
