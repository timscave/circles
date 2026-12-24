/** What covers the window when there is no server. It needs neither the page's files nor the server. */

/** The button's link. The main process catches it. */
export const RETRY_URL = "circles://retry/";

/** The paper of the design: what the window shows before anything is drawn on it. */
export const PAPER = "#FBF8F3";

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) => escapes[char] ?? char);

/** One sentence and a way to try again. */
export function statusPage(sentence: string): string {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Circles</title><style>
body { margin: 0; min-height: 100vh; display: grid; place-content: center; justify-items: start;
  gap: 16px; padding: 24px; box-sizing: border-box; background: ${PAPER}; color: #1E2430;
  font: 16px/1.5 "IBM Plex Sans", system-ui, sans-serif; }
p { margin: 0; max-width: 60ch; overflow-wrap: anywhere; }
a { padding: 7px 16px; border-radius: 6px; background: #1E2430; color: #fff; text-decoration: none; }
a:focus-visible { outline: 2px solid #2F6BF0; outline-offset: 2px; }
</style></head><body role="alert">
<p>${escapeHtml(sentence)}</p>
<a href="${RETRY_URL}">Try again</a>
</body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
