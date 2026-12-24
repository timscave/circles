import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dataDir, lastingBinary, pageDir, serverBinary, windowIcon } from "../src/paths.ts";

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

describe("the binary of an AppImage", () => {
  const env = { APPIMAGE: "/home/lea/Circles.AppImage" };
  let root: string;
  let mounted: string;
  let copy: string;
  const image = () => ({ ...installed, resources: join(root, "mounted") });
  const holds = (text: string, at: Date) => {
    writeFileSync(mounted, text, { mode: 0o755 });
    utimesSync(mounted, at, at);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "circles-binary-"));
    mounted = join(root, "mounted/bin/circles");
    copy = join(root, "profile/bin/circles");
    mkdirSync(join(root, "mounted/bin"), { recursive: true });
    holds("one", new Date("2026-12-01T10:00:00Z"));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("runs from a copy that stays when the image goes", () => {
    expect(lastingBinary(env, image(), copy)).toBe(copy);
    expect(readFileSync(copy, "utf8")).toBe("one");
    expect(statSync(copy).mode & 0o111).toBe(0o111);
    expect(readdirSync(join(root, "profile/bin"))).toEqual(["circles"]);
  });

  it("is copied again only when the image has another one", () => {
    lastingBinary(env, image(), copy);
    const first = statSync(copy).ino;
    lastingBinary(env, image(), copy);
    expect(statSync(copy).ino).toBe(first);

    holds("two", new Date("2026-12-02T10:00:00Z"));
    lastingBinary(env, image(), copy);
    expect(readFileSync(copy, "utf8")).toBe("two");
  });

  it("runs from the image when no copy can be made", () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    writeFileSync(join(root, "profile"), "in the way");
    expect(lastingBinary(env, image(), copy)).toBe(mounted);
    expect(said).toHaveBeenCalledOnce();
  });

  it("is the installed one in a .deb and in development", () => {
    expect(lastingBinary({}, image(), copy)).toBe(mounted);
    expect(lastingBinary({ ...env, CIRCLES_BINARY: "/b" }, checkout, copy)).toBe("/b");
    expect(existsSync(copy)).toBe(false);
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
