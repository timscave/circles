import axe from "axe-core";

/** A name that says what is done and not to what. In a dialog or a form that has a name it is enough. */
const BARE = /^(add|edit|change|remove|delete|open|pause|resume|show|more)$/i;

/** What someone presses, and where it leads when it leads somewhere. */
const CONTROLS = "a[href], button";

const wordsOf = (element: Element): string => axe.commons.text.accessibleText(element).trim();

/** Two controls with one name that do two things, and names that do not say to what. */
function namesIn(root: ParentNode): string[] {
  const found: string[] = [];
  const seen = new Map<string, Element>();
  for (const control of root.querySelectorAll<HTMLElement>(CONTROLS)) {
    if (control.closest("dialog, form[aria-label]")) continue;
    const name = wordsOf(control);
    // Behind a dialog, or not to be reached. One with no name is found by axe.
    if (!name) continue;
    if (BARE.test(name)) found.push(`name: “${name}” does not say to what`);
    const other = seen.get(name);
    const isSame =
      other?.getAttribute("href") && other.getAttribute("href") === control.getAttribute("href");
    if (other && !isSame) found.push(`name: two controls are “${name}”`);
    seen.set(name, control);
  }
  return found;
}

/** Only a browser has our `index.html`, and knows the colours and the sizes. */
const ONLY_DRAWN = ["document-title", "html-has-lang", "color-contrast"];

/** What stands in the way of a keyboard or a screen reader in the page as it is now. */
export async function findings({ drawn = false } = {}): Promise<string[]> {
  axe.setup(document);
  const names = namesIn(document);
  axe.teardown();
  const { violations } = await axe.run(document, {
    resultTypes: ["violations"],
    rules: Object.fromEntries(ONLY_DRAWN.map((rule) => [rule, { enabled: drawn }])),
  });
  const broken = violations.flatMap(({ id, help, nodes }) =>
    nodes.map(({ target, html }) => `${id}: ${help}. ${target.join(" ")} ${html.slice(0, 160)}`),
  );
  return [...new Set([...broken, ...names])];
}
