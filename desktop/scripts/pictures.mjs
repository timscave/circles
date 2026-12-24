/*
 * `npm run pictures`: takes the pictures of the README again, in docs/pictures/. They are of the page
 * in its mock mode on the invented address book of ui/src/mock/known.ts, in the app's window, without
 * drawing on a screen.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { desktop, install, root, run } from "./run.mjs";

const SCALE = 1.5;
const [WIDTH, HEIGHT] = [1280, 800];

const temporary = mkdtempSync(join(tmpdir(), "circles-pictures-"));
const page = join(temporary, "page");
install(join(root, "ui"));
run("npx", ["vite", "build", "--mode", "mock", "--outDir", page], { cwd: join(root, "ui") });
install(desktop);
run("npm", ["run", "build"], { cwd: desktop });
// Not at the top of this file: the packages of npm may only be there since `install`.
const { _electron } = await import("playwright-core");

const app = await _electron.launch({
  executablePath: createRequire(import.meta.url)("electron"),
  args: [
    desktop,
    `--user-data-dir=${join(temporary, "profile")}`,
    "--ozone-platform=headless",
    `--ozone-override-screen-size=${2 * WIDTH},${2 * HEIGHT}`,
    `--force-device-scale-factor=${SCALE}`,
  ],
  env: {
    ...process.env,
    CIRCLES_UI: page,
    // The page asks it nothing in this mode.
    CIRCLES_BINARY: join(desktop, "fake/circles.mjs"),
    CIRCLES_DATA_DIR: join(temporary, "data"),
  },
});
try {
  const window = await app.firstWindow();
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0].setContentSize(...size);
    },
    [WIDTH, HEIGHT],
  );
  await window.goto("circles://app/?known");
  const camera = await window.context().newCDPSession(window);
  const picture = async (name) => {
    // Nothing is lit by the mouse, or half drawn.
    await window.mouse.move(0, 0);
    await window.waitForTimeout(500);
    const { data } = await camera.send("Page.captureScreenshot", { format: "webp", quality: 85 });
    writeFileSync(join(root, "docs/pictures", `${name}.webp`), data, "base64");
  };

  await window.getByRole("heading", { level: 1, name: "Today" }).waitFor();
  await picture("today");
  await window.getByRole("link", { name: "People" }).click();
  await window.getByRole("link", { name: "Lea Petit" }).click();
  await window.getByRole("region", { name: /^Conversations/ }).waitFor();
  await picture("person");
  await window.getByRole("link", { name: "Calendar" }).click();
  await window.getByRole("link", { name: /Rehearsal/ }).waitFor();
  await picture("calendar");
} finally {
  await app.close();
  rmSync(temporary, { recursive: true, force: true });
}
