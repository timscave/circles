/** What covers the window when there is no server. It needs neither the page's files nor the server. */

/** A button of it: its words and its link, which the main process catches. */
export interface Choice {
  readonly label: string;
  readonly url: string;
}
export const RETRY: Choice = { label: "Try again", url: "circles://retry/" };
export const STAY: Choice = { label: "Stay", url: "circles://stay/" };
export const CLOSE: Choice = { label: "Close without saving", url: "circles://close/" };

/** The paper of the design: what the window shows before anything is drawn on it. */
export const PAPER = "#FBF8F3";

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) => escapes[char] ?? char);

/** One sentence and what he can do. The first is what he most likely wants. */
export function statusPage(sentence: string, choices: readonly Choice[]): string {
  const links = choices.map(({ label, url }) => `<a href="${url}">${escapeHtml(label)}</a>`);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Circles</title><style>
body { margin: 0; min-height: 100vh; display: grid; place-content: center; justify-items: start;
  gap: 16px; padding: 24px; box-sizing: border-box; background: ${PAPER}; color: #1E2430;
  font: 16px/1.5 "IBM Plex Sans", system-ui, sans-serif; }
p { margin: 0; max-width: 60ch; overflow-wrap: anywhere; }
nav { display: flex; gap: 8px; }
a { padding: 7px 16px; border-radius: 6px; color: #1E2430; text-decoration: none; }
a:first-child { background: #1E2430; color: #fff; }
a:focus-visible { outline: 2px solid #2F6BF0; outline-offset: 2px; }
</style></head><body role="alert">
<p>${escapeHtml(sentence)}</p>
<nav>${links.join("")}</nav>
</body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
