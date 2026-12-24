/*
 * `npm run dev`: builds the server, the page and the shell, and opens the app with its data in
 * `.dev-home/`. Arguments go to Electron, but for:
 *
 *   --smoke   opens the app without a screen, checks it and exits (scripts/smoke.mjs)
 *   --fake    a stand-in for the server and the page (fake/): only the shell is built
 *   --release the server as the packages have it, for measuring
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { cargoTarget, desktop, install, root, run } from "./run.mjs";

const args = process.argv.slice(2);
const fake = args.includes("--fake");
const smoke = args.includes("--smoke");
const release = args.includes("--release");
const rest = args.filter((arg) => !["--fake", "--smoke", "--release"].includes(arg));

const env = fake
  ? { CIRCLES_BINARY: join(desktop, "fake/circles.mjs"), CIRCLES_UI: join(desktop, "fake/page") }
  : {
      CIRCLES_BINARY: join(cargoTarget, release ? "release/circles" : "debug/circles"),
      CIRCLES_UI: join(root, "ui/dist"),
    };

if (!fake) {
  // The page first: the server has it built in.
  install(join(root, "ui"));
  run("npm", ["run", "build"], { cwd: join(root, "ui") });
  run("cargo", ["build", "--locked", "-p", "circles", ...(release ? ["--release"] : [])]);
}
install(desktop);
run("npm", ["run", "build"], { cwd: desktop });

// Downloads Electron the first time.
const electron = createRequire(import.meta.url)("electron");
if (smoke) {
  run(process.execPath, [join(desktop, "scripts/smoke.mjs"), ...(fake ? ["--fake"] : [])], { env });
} else {
  const home = join(root, ".dev-home");
  // A profile of its own, so that it runs beside an installed Circles.
  run(electron, [desktop, `--user-data-dir=${join(home, "electron")}`, ...rest], {
    env: { ...env, CIRCLES_DATA_DIR: process.env.CIRCLES_DATA_DIR || join(home, "data") },
  });
}
