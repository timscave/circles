import type { Page } from "playwright-core";

/** What Tab does not reach, reaches in another order, or reaches with nothing to be seen. */
export async function walk(page: Page): Promise<string[]> {
  const stops = await page.evaluate(() => {
    const root =
      [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.querySelector("main");
    const all = [
      ...(root?.querySelectorAll<HTMLElement>("a[href], button, input, textarea, select") ?? []),
    ].filter((one) => {
      const isSeen = one.checkVisibility({ visibilityProperty: true });
      // Of some radios Tab reaches the chosen one, and the arrows the others.
      const isOther = one.matches("[type=radio]:not(:checked)");
      return one.tabIndex >= 0 && one.matches(":enabled, a") && isSeen && !isOther;
    });
    const wordsOf = (one: Element) =>
      one.getAttribute("aria-label") ?? (one.textContent || one.id || one.tagName);
    const isDrawn = (one: Element | null, pseudo?: string) => {
      if (!one || one.matches("dialog")) return false;
      const { outlineStyle, outlineWidth, boxShadow } = getComputedStyle(one, pseudo);
      return (outlineStyle !== "none" && outlineWidth !== "0px") || boxShadow !== "none";
    };
    const reached: Element[] = [];
    const unseen: string[] = [];
    const onFocus = ({ target }: FocusEvent) => {
      const one = target as Element;
      reached.push(one);
      const around = [one, one.parentElement, one.parentElement?.parentElement ?? null];
      // In a text the caret shows it.
      const hasCaret = one.matches("input:not([type]), [type=text], [type=search], textarea");
      const isMarked =
        hasCaret ||
        around.some((it) => isDrawn(it)) ||
        isDrawn(one, "::before") ||
        isDrawn(one, "::after");
      if (!isMarked) unseen.push(`Tab: nothing shows that “${wordsOf(one)}” has the focus`);
    };
    document.addEventListener("focusin", onFocus);
    Object.assign(window, {
      walked: () => {
        document.removeEventListener("focusin", onFocus);
        const missed = all.filter((one) => !reached.includes(one));
        const places = all
          .filter((one) => reached.includes(one))
          .map((one) => reached.indexOf(one));
        const isInOrder = places.every((at, index) => index === 0 || at > (places[index - 1] ?? 0));
        return [
          ...unseen,
          ...missed.map((one) => `Tab does not reach “${wordsOf(one)}”`),
          ...(isInOrder ? [] : ["Tab goes in another order than the page"]),
        ];
      },
    });
    (document.activeElement as HTMLElement | null)?.blur();
    all[0]?.focus();
    return all.length;
  });
  // A field for a day has a stop for each part of it.
  for (let at = 1; at < stops + 12; at += 1) await page.keyboard.press("Tab");
  return page.evaluate<string[]>("window.walked()");
}
