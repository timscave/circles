/** The links of the lines in a list, from the top. Each stands for its line. */
export const linksIn = (list: Element): HTMLElement[] => [
  ...list.querySelectorAll<HTMLElement>("[data-line-link]"),
];

/** The line something is in. */
export const lineOf = (element: Element): Element | null => element.closest("[data-line]");

/**
 * Leaves one line in the tab order, with its box and its buttons, so that Tab goes past the list and
 * not through it.
 */
export function keepOneTabStop(links: readonly HTMLElement[], stop: HTMLElement | undefined) {
  for (const link of links) {
    const own = lineOf(link)?.querySelectorAll<HTMLElement>("a, button, input") ?? [link];
    for (const control of own) control.tabIndex = link === stop ? 0 : -1;
  }
}

/**
 * Where a key moves among `count` lines, from `at`. In a grid of `columns` Up and Down keep the
 * column. Nothing when the key does not move.
 */
export function moveBy(key: string, at: number, count: number, columns = 1): number | undefined {
  if (count === 0) return undefined;
  const last = count - 1;
  const isLastRow = Math.floor(at / columns) === Math.floor(last / columns);
  switch (key) {
    case "ArrowDown":
      return isLastRow ? at : Math.min(at + columns, last);
    case "ArrowUp":
      return at < columns ? at : at - columns;
    case "ArrowRight":
      return columns === 1 ? undefined : Math.min(at + 1, last);
    case "ArrowLeft":
      return columns === 1 ? undefined : Math.max(at - 1, 0);
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return undefined;
  }
}

/** A key pressed with Ctrl, Alt or the system key is a shortcut and never moves in a list. */
export const isPlain = (event: {
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly metaKey: boolean;
}): boolean => !event.ctrlKey && !event.altKey && !event.metaKey;
