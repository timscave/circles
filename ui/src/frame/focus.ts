import { useEffect } from "react";

/** What stands over the page and has the focus for a while. */
const OVER = "dialog, .notice";
const CONTROLS = "a[href], button, input, textarea, select";

interface Stop {
  readonly element: HTMLElement;
  /** Where it stands. The browser keeps this right when it goes away, or what it stands in. */
  readonly place: Range;
}

const canTake = (element: HTMLElement): boolean =>
  element.isConnected &&
  element.matches(":enabled, a") &&
  element.tabIndex >= 0 &&
  // Not known to jsdom.
  (element.checkVisibility?.({ visibilityProperty: true }) ?? true);

/** What took the place of something that went away, else what stands before it, in its part of the page. */
function nearest(place: Range): HTMLElement | undefined {
  const start = place.startContainer;
  const main = document.querySelector("main");
  let around = start instanceof Element ? start : start.parentElement;
  for (; around && !around.contains(main); around = around.parentElement) {
    const controls = [...around.querySelectorAll<HTMLElement>(CONTROLS)].filter(canTake);
    const next = controls.find((control) => place.comparePoint(control, 0) > 0);
    const to = next ?? controls.at(-1);
    if (to) return to;
    if (around.matches("dialog")) return undefined;
  }
  return undefined;
}

/** The title of the screen, from which Tab goes on into it. */
function toTitle() {
  const title = document.querySelector<HTMLElement>("main h1");
  if (title) title.tabIndex = -1;
  title?.focus({ preventScroll: true });
}

/**
 * The focus is never lost. What has it may go away: a line that is done, a form that closes, a button
 * that has nothing left to do, a whole screen. Then what took its place has the focus, else what is
 * near it, else the title of the screen.
 */
export function useFocusKept() {
  useEffect(() => {
    /** What had the focus last, in the page and in each that stands over it. */
    const stops = new WeakMap<Element, Stop>();
    let last: Element | undefined;

    const onFocus = ({ target }: FocusEvent) => {
      if (!(target instanceof HTMLElement)) return;
      const place = document.createRange();
      place.setStartBefore(target);
      place.collapse(true);
      stops.set(target.closest(OVER) ?? document.body, { element: target, place });
      last = target;
    };
    // Pressing beside everything takes the focus away, and that is meant.
    const onPointer = ({ target }: PointerEvent) => {
      if (!last?.contains(target as Node)) last = undefined;
    };
    const isLost = () => last !== undefined && document.activeElement === document.body;
    const keep = () => {
      if (!isLost()) return;
      const dialogs = document.querySelectorAll("dialog[open]");
      const stop = stops.get([...dialogs].at(-1) ?? document.body);
      if (stop && canTake(stop.element)) {
        // It is still there, so the focus may be on its way to the next one: a field closes its
        // suggestions as Tab leaves it.
        setTimeout(() => {
          if (isLost() && canTake(stop.element)) stop.element.focus();
        });
        return;
      }
      const to = stop && nearest(stop.place);
      if (to) to.focus();
      else toTitle();
    };

    document.addEventListener("focusin", onFocus);
    document.addEventListener("pointerdown", onPointer);
    const watch = new MutationObserver(keep);
    watch.observe(document.body, { childList: true, subtree: true, attributeFilter: ["disabled"] });
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("pointerdown", onPointer);
      watch.disconnect();
    };
  }, []);
}
