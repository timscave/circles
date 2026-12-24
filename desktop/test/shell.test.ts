import type { MenuItemConstructorOptions } from "electron";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isOutside } from "../src/links.ts";
import { menu } from "../src/menu.ts";
import { CLOSE, PAPER, RETRY, STAY, statusPage } from "../src/status-page.ts";

describe("the menu", () => {
  const items = (development: boolean) =>
    menu(development).flatMap(({ submenu }) => submenu as MenuItemConstructorOptions[]);

  it("leaves Ctrl Z and Ctrl Shift Z to the page", () => {
    for (const { role, accelerator } of items(true)) {
      expect(role).not.toMatch(/undo|redo|editMenu/i);
      expect(accelerator ?? "").not.toMatch(/z$/i);
    }
  });

  it("reloads in development only", () => {
    const roles = (development: boolean) => items(development).map(({ role }) => role);
    expect(roles(true)).toContain("reload");
    expect(roles(false)).not.toContain("reload");
    expect(roles(false)).not.toContain("toggleDevTools");
    expect(roles(false)).toContain("zoomIn");
  });
});

describe("the status page", () => {
  const html = (url: string) => decodeURIComponent(url.slice(url.indexOf(",") + 1));

  it("has one sentence on paper and offers what he can do", () => {
    const page = html(statusPage("There is no server.", [RETRY]));
    expect(page).toContain("<p>There is no server.</p>");
    expect(page).toContain(`<a href="${RETRY.url}">Try again</a>`);
    expect(page).toContain(`background: ${PAPER}`);
    const links = html(statusPage("Not saved.", [STAY, CLOSE])).match(/href="[^"]*"/g);
    expect(links).toEqual([`href="${STAY.url}"`, `href="${CLOSE.url}"`]);
  });

  it("shows words as words", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme" }), (said) => {
        const page = html(statusPage(`<img>${said}`, [RETRY]));
        expect(page).not.toContain("<img>");
        expect(page.match(/<\/p>/g)).toHaveLength(1);
      }),
    );
  });
});

describe("a link to another place", () => {
  it("is one for the browser, the mail program or the phone", () => {
    for (const url of ["https://example.com/lea", "mailto:lea@example.com", "tel:+33100000000"]) {
      expect(isOutside(url), url).toBe(true);
    }
  });

  it("is never a file, a script, the app's own or another program's", () => {
    for (const url of [
      "http://example.com/",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "data:text/html,x",
      "circles://app/",
      "smb://example.com/",
      "nonsense",
      "",
    ]) {
      expect(isOutside(url), url).toBe(false);
    }
  });
});
