/*
 * `npm run package`: builds the page, the release binary and the shell, then the AppImage and the
 * .deb in out/. The packages run where the binary does, so build them on the oldest distribution
 * they are for. Arguments go to electron-builder.
 *
 * CIRCLES_PACKAGE_BIN and CIRCLES_PACKAGE_UI name a binary and a built page to take as they are.
 */
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  closeSync,
  existsSync,
  globSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  writeSync,
} from "node:fs";
import { join, relative, resolve } from "node:path";
import { cargoTarget, desktop, install, root, run } from "./run.mjs";

let { CIRCLES_PACKAGE_BIN: binary, CIRCLES_PACKAGE_UI: page } = process.env;
if (!page) {
  install(join(root, "ui"));
  run("npm", ["run", "build"], { cwd: join(root, "ui") });
  page = join(root, "ui/dist");
}
if (!binary) {
  // After the page, which the server has built in.
  run("cargo", ["build", "--release", "--locked", "-p", "circles"]);
  binary = join(cargoTarget, "release/circles");
}

// Nothing left of an earlier build gets into this one.
for (const dir of ["dist", "out"]) rmSync(join(desktop, dir), { recursive: true, force: true });
install(desktop);
run("npm", ["run", "build"], { cwd: desktop });

// electron-builder reads both from desktop/, even when they start with `/`.
const local = (path) => relative(desktop, resolve(path));
run("npx", ["electron-builder", "--linux", "--publish", "never", ...process.argv.slice(2)], {
  cwd: desktop,
  env: { CIRCLES_PACKAGE_BIN: local(binary), CIRCLES_PACKAGE_UI: local(page) },
});

// A source that electron-builder cannot find is only a warning to it.
const resources = join(desktop, "out/linux-unpacked/resources");
const missing = ["bin/circles", "ui/index.html", "icon.png"].filter(
  (part) => !existsSync(join(resources, part)),
);
if (missing.length > 0) {
  console.error(`package: the packages have no ${missing.join(", ")}`);
  process.exit(1);
}

for (const image of globSync(join(desktop, "out/*.AppImage"))) await uncompress(image);

/**
 * Writes an AppImage again with its files as they are. electron-builder has no setting for that, and
 * undoing its compression is most of what the start of an AppImage takes longer than that of the .deb
 * (docs/architecture/desktop.md).
 */
async function uncompress(image) {
  // Not at the top of this file: the packages of npm may only be there since `install`.
  const { Arch } = await import("electron-builder");
  const { getAppImageTools } = await import("app-builder-lib/out/toolsets/linux.js");
  // The version is the one in electron-builder.yml.
  const { mksquashfs } = await getAppImageTools("1.0.3", Arch.x64);
  // The program that mounts the files is at the head of the image, before them.
  const offset = Number(execFileSync(image, ["--appimage-offset"]));
  const head = readFileSync(image).subarray(0, offset);
  const work = mkdtempSync(join(desktop, "out/appimage-"));
  run(image, ["--appimage-extract"], { cwd: work, stdio: "ignore" });

  rmSync(image);
  run(mksquashfs, [
    join(work, "squashfs-root"),
    image,
    ...["-offset", `${offset}`],
    ...["-comp", "zstd", "-noI", "-noD", "-no-fragments"],
    ...["-no-xattrs", "-all-root", "-quiet", "-no-progress"],
  ]);
  const written = openSync(image, "r+");
  writeSync(written, head);
  closeSync(written);
  chmodSync(image, 0o755);
  rmSync(work, { recursive: true });
}
