import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { dataDir, pageDir, serverBinary, windowIcon } from "../src/paths.ts";

const checkout = { packaged: false, resources: "/r", app: "/src/desktop" };
const installed = { packaged: true, resources: "/opt/Circles/resources", app: "/a.asar" };

describe("the data directory", () => {
  it("follows the server's order", () => {
    const all = { CIRCLES_DATA_DIR: "/c", XDG_DATA_HOME: "/x", HOME: "/h" };
    expect(dataDir(all)).toBe("/c");
    expect(dataDir({ ...all, CIRCLES_DATA_DIR: "" })).toBe("/x/circles");
    expect(dataDir({ XDG_DATA_HOME: "relative", HOME: "/h" })).toBe("/h/.local/share/circles");
    expect(() => dataDir({})).toThrow("CIRCLES_DATA_DIR");
  });
});

describe("the binary and the page", () => {
  it("are the bundled ones in a package, whatever the environment says", () => {
    const env = { CIRCLES_BINARY: "/b", CIRCLES_UI: "/u" };
    expect(serverBinary(env, installed)).toBe("/opt/Circles/resources/bin/circles");
    expect(pageDir(env, installed)).toBe("/opt/Circles/resources/ui");
  });

  it("come from the environment or the source tree in development", () => {
    expect(serverBinary({ CIRCLES_BINARY: "/b" }, checkout)).toBe("/b");
    expect(serverBinary({}, checkout, () => true)).toBe("/src/target/release/circles");
    expect(serverBinary({}, checkout, () => false)).toBe("/src/target/debug/circles");
    expect(pageDir({ CIRCLES_UI: "/u" }, checkout)).toBe("/u");
    expect(pageDir({}, checkout)).toBe("/src/ui/dist");
  });
});

describe("the icon", () => {
  const app = resolve(import.meta.dirname, "..");

  it("has a PNG of every size Linux desktops use", () => {
    for (const size of [16, 32, 48, 64, 128, 256, 512]) {
      const bytes = readFileSync(join(app, `build/icons/${size}x${size}.png`));
      expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([size, size]);
    }
  });

  it("is the window's too", () => {
    expect(existsSync(windowIcon({ ...checkout, app }))).toBe(true);
    expect(windowIcon(installed)).toBe("/opt/Circles/resources/icon.png");
  });
});
