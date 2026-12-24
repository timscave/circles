/*
 * Opens the app and looks at it from outside: exits with 0, or says what went wrong. dev.mjs runs it
 * on the source tree, package-smoke.sh on a package.
 *
 *   CIRCLES_APP            the executable of a package, instead of the source tree
 *   CIRCLES_BINARY         the server; without it, the copy that an AppImage makes
 *   CIRCLES_SMOKE_DISPLAY  set to use the display there is; without it nothing is drawn on a screen
 *   CIRCLES_REQUIRE_TIME_BUDGETS=1  holds the start to its budget strictly, for a release build on a
 *                          machine that does nothing else
 *   --fake                 the app has the stand-ins of fake/, which show what reaches the server
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { _electron, chromium } from "playwright-core";
import { week } from "./week.mjs";

const desktop = resolve(import.meta.dirname, "..");
const fake = process.argv.includes("--fake");
const packaged = process.env.CIRCLES_APP;
const executablePath = packaged ?? createRequire(import.meta.url)("electron");

const temporary = mkdtempSync(join(tmpdir(), "circles-smoke-"));
const data = join(temporary, "data");
const lock = join(data, "circles.lock");
const profile = join(temporary, "profile");
const env = { ...process.env, CIRCLES_DATA_DIR: data };
const args = [
  ...(packaged ? [] : [desktop]),
  `--user-data-dir=${profile}`,
  ...(process.env.CIRCLES_SMOKE_DISPLAY
    ? []
    : ["--ozone-platform=headless", "--ozone-override-screen-size=1600,1000"]),
];

const binary = () => process.env.CIRCLES_BINARY ?? join(profile, "bin/circles");
const serverInfo = () => JSON.parse(readFileSync(join(data, "server.json"), "utf8"));

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function until(what, check) {
  const deadline = Date.now() + 15_000;
  for (;;) {
    const value = await check();
    if (value) return value;
    assert(Date.now() < deadline, `gave up waiting for ${what}`);
    await sleep(25);
  }
}

/** The app, once its page has drawn something, and what the page complained about. */
async function open(book = data) {
  const started = performance.now();
  const app = await _electron.launch({
    executablePath,
    args,
    env: { ...env, CIRCLES_DATA_DIR: book },
  });
  const page = await app.firstWindow();
  const complaints = [];
  page.on("pageerror", (error) => complaints.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") complaints.push(message.text());
  });
  await page.waitForFunction(() => document.getElementById("root")?.childNodes.length > 0);
  return { app, page, complaints, took: Math.round(performance.now() - started) };
}

async function quit(app) {
  const closed = app.waitForEvent("close");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await closed;
}

const size = (app) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getSize());

const status = (page, path) =>
  page.evaluate((address) => fetch(address).then((response) => response.status), path);

async function opens() {
  const { app, page, complaints, took } = await open();
  assert.equal(page.url().startsWith("circles://app/"), true, `the window is on ${page.url()}`);
  assert.equal(
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle()),
    "Circles",
  );
  assert.equal(await status(page, "/v1/snapshot"), 200);
  assert.deepEqual(complaints, []);

  const seen = await page.evaluate(() => ({
    node: [typeof require, typeof process],
    kept: JSON.stringify([
      { ...localStorage },
      document.cookie,
      document.documentElement.outerHTML,
    ]),
  }));
  assert.deepEqual(seen.node, ["undefined", "undefined"]);
  const { pid, token, url } = serverInfo();
  assert.equal(seen.kept.includes(token), false, "the page has the token");
  for (const path of ["/v1/snapshot", "/v1/health", "/v1/openapi.json", "/v1/nowhere"]) {
    const answer = await page.evaluate(async (address) => {
      const response = await fetch(address);
      return JSON.stringify([...response.headers]) + (await response.text());
    }, path);
    assert.equal(answer.includes(token), false, `${path} gives the page the token`);
  }

  const outside = await page.evaluate(
    (address) =>
      fetch(`${address}/v1/health`, { mode: "no-cors" }).then(
        () => "answered",
        () => "refused",
      ),
    url,
  );
  assert.equal(outside, "refused", "the page can reach another address");

  await quit(app);
  assert.equal(alive(pid), false, "the server is still running");
  assert(existsSync(join(profile, "window.json")), "the window's place was not kept");
  console.log(`smoke: opened, drew its page in ${took} ms and closed`);
}

/** The window, and what the page may not do. */
async function shell() {
  const { app, page } = await open();
  const address = page.url();

  const window = await app.evaluate(({ BrowserWindow, screen }) => {
    const [only, ...more] = BrowserWindow.getAllWindows();
    const { width, height } = screen.getPrimaryDisplay().workArea;
    return {
      wanted: [Math.max(1100, Math.min(1280, width)), Math.max(640, Math.min(800, height))],
      more: more.length,
      minimum: only.getMinimumSize(),
      size: only.getSize(),
      menu: only.isMenuBarVisible(),
      paper: only.getBackgroundColor(),
    };
  });
  const { wanted, ...found } = window;
  assert.deepEqual(found, {
    more: 0,
    minimum: [1100, 640],
    size: wanted,
    menu: false,
    paper: "#FBF8F3",
  });

  await page.evaluate(() => {
    window.keys = [];
    window.addEventListener("keydown", (event) => window.keys.push(event.key));
  });
  await app.evaluate(({ BrowserWindow }) => {
    const { webContents } = BrowserWindow.getAllWindows()[0];
    for (const modifiers of [["control"], ["control", "shift"]]) {
      webContents.sendInputEvent({ type: "keyDown", keyCode: "Z", modifiers });
      webContents.sendInputEvent({ type: "keyUp", keyCode: "Z", modifiers });
    }
  });
  await page.waitForFunction(() => window.keys.length === 2);

  // Nothing is opened for real: this may run on somebody's computer.
  await app.evaluate(({ shell }) => {
    globalThis.opened = [];
    shell.openExternal = async (url) => void globalThis.opened.push(url);
  });
  const outside = [
    "https://example.com/window",
    "https://example.com/link",
    "mailto:lea@example.com",
    "tel:+33100000000",
  ];
  await page.evaluate(() => {
    window.open("https://example.com/window");
    window.open("file:///etc/passwd");
  });
  for (const href of outside.slice(1)) {
    await page.evaluate((to) => {
      Object.assign(document.createElement("a"), { href: to }).click();
    }, href);
    await until(`${href} to be handed on`, () =>
      app.evaluate((_electron, url) => globalThis.opened.includes(url), href),
    );
  }
  assert.deepEqual(await app.evaluate(() => globalThis.opened), outside);
  assert.equal(page.url(), address);
  assert.equal(
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length),
    1,
    "a window was opened",
  );

  // A second launch ends at once and brings the first window back.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide());
  const second = spawnSync(executablePath, args, { env, timeout: 15_000 });
  assert.equal(second.status, 0, `the second launch ended with ${second.status ?? second.signal}`);
  await until("the first window to show", () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()),
  );
  // Its place is kept for the next launch.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1150, 700));
  await until("the window to be resized", async () => (await size(app)).join() === "1150,700");
  await quit(app);
  const again = await open();
  assert.deepEqual(await size(again.app), [1150, 700]);
  await quit(again.app);
  console.log("smoke: the page is confined, links open elsewhere, one instance runs");
}

/** What comes through from the server, as only a stand-in can show it. */
async function passes() {
  const { app, page } = await open();
  const echoed = await page.evaluate(async () => {
    const response = await fetch("/v1/echo");
    return JSON.stringify([...response.headers]) + (await response.text());
  });
  assert.match(echoed, /Bearer \*+/);
  assert.equal(echoed.includes(serverInfo().token), false, "the page can read the token");

  // Events come one by one, not in a lump.
  await page.waitForFunction(() => window.arrivals.length >= 5);
  const spread = await page.evaluate(() => window.arrivals.at(-1) - window.arrivals[0]);
  assert(spread > 250, `five events came within ${spread} ms`);

  // A page that goes away closes its stream.
  await page.reload();
  await page.waitForFunction(() => window.arrivals?.length > 0);
  await until("the old stream to close", async () => {
    const { streams } = await page.evaluate(() => fetch("/v1/streams").then((r) => r.json()));
    return streams === 1;
  });

  // An export: a link to the server's answer, and a file the page made.
  const saved = join(temporary, "saved");
  await app.evaluate(({ session }, path) => {
    session.defaultSession.on("will-download", (_event, item) => {
      item.setSavePath(`${path}-${item.getFilename()}`);
    });
  }, saved);
  await page.evaluate(() => {
    const save = (href, name) =>
      Object.assign(document.createElement("a"), { href, download: name });
    save("/v1/admin/export", "").click();
    save(URL.createObjectURL(new Blob(["made here"])), "made.txt").click();
  });
  const file = (name) => () =>
    existsSync(`${saved}-${name}`) && readFileSync(`${saved}-${name}`, "utf8");
  assert.equal(await until("the export", file("circles.json")), '{"exported":true}');
  assert.equal(await until("the page's file", file("made.txt")), "made here");

  await quit(app);
  console.log("smoke: the token stays out of the answers, events stream, exports are saved");
}

/** The changes of the real server, and what a page that follows them hears when it is another one. */
async function follows() {
  const { app, page } = await open();
  await page.evaluate(async () => {
    const { at } = await (await fetch("/v1/snapshot")).json();
    window.heard = [];
    const events = new EventSource(`/v1/stream?after=${at}`);
    for (const name of ["change", "restart"]) {
      events.addEventListener(name, ({ data }) => window.heard.push(name + data));
    }
    await fetch("/v1/people", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Lea Petit" }),
    });
  });
  const heard = (what) => page.waitForFunction((it) => window.heard.at(-1)?.startsWith(it), what);
  await heard("change");
  assert.match(await page.evaluate(() => window.heard.join()), /Lea Petit/);
  process.kill(serverInfo().pid, "SIGKILL");
  await heard("restart");
  await quit(app);
  console.log("smoke: a page hears each change, and that the server is another one");
}

/** Closing while the server is held still, with something that waits to be saved. */
async function saves() {
  const { app, page } = await open();
  const still = () => process.kill(serverInfo().pid, "SIGSTOP");
  const goOn = () => process.kill(serverInfo().pid, "SIGCONT");
  // With real clicks: Chromium lets no page hold its window that nobody has touched.
  const add = async (page, name) => {
    await page.evaluate(() => {
      location.hash = "#/settings/circles";
    });
    await page.getByRole("button", { name: "Add a circle" }).click();
    await page.getByRole("textbox", { name: "Name" }).fill(name);
    still();
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByRole("button", { name: `Edit ${name}` }).waitFor();
  };
  const close = (app, how) =>
    app.evaluate(({ app, BrowserWindow }, how) => {
      if (how === "quit") app.quit();
      else BrowserWindow.getAllWindows()[0].close();
    }, how);
  const circles = (page) =>
    page.evaluate(async () => {
      const { circles } = await (await fetch("/v1/circles")).json();
      return circles.map(({ name }) => name);
    });

  // It waits without a word, and goes when everything is saved.
  await add(page, "Choir");
  await close(app, "close");
  await sleep(300);
  assert.equal(await covering(app), null);
  let closed = app.waitForEvent("close");
  goOn();
  await closed;

  // It asks, and stays.
  const second = await open();
  assert((await circles(second.page)).includes("Choir"), "what he did as he closed is lost");
  await add(second.page, "Garden");
  await close(second.app, "quit");
  const asked = () => until("the question", () => covering(second.app));
  assert.match(await asked(), /^What you did last is not saved yet, .*\.\s+Stay\s+Close without/);
  await press(second.app, "Stay");
  await until("the page to be uncovered", async () => (await covering(second.app)) === null);
  goOn();
  await until("it to be saved", async () => (await circles(second.page)).includes("Garden"));

  // It asks, and closes without.
  await add(second.page, "Lost");
  await close(second.app, "quit");
  await asked();
  closed = second.app.waitForEvent("close");
  await press(second.app, "Close without saving");
  await closed;
  const third = await open();
  assert.deepEqual((await circles(third.page)).slice(-2), ["Choir", "Garden"]);
  await quit(third.app);
  console.log("smoke: closing waits for what is not saved, and asks when it takes too long");
}

/** The text of the page laid over the app's, or null, also while that page is only being drawn. */
const covering = (app) =>
  app.evaluate(({ BrowserWindow }) => {
    const [cover] = BrowserWindow.getAllWindows()[0].contentView.children;
    return cover
      ? cover.webContents.executeJavaScript("document.body.innerText").catch(() => null)
      : null;
  });

const press = (app, label) =>
  app.evaluate(({ BrowserWindow }, label) => {
    const [cover] = BrowserWindow.getAllWindows()[0].contentView.children;
    const links = "[...document.querySelectorAll('a')]";
    const one = `${links}.find((a) => a.innerText === ${JSON.stringify(label)})`;
    return cover.webContents.executeJavaScript(`${one}.click()`, true);
  }, label);
const tryAgain = (app) => press(app, "Try again");

async function survives() {
  const { app, page } = await open();
  await page.evaluate(() => {
    window.typed = "kept";
  });
  const first = serverInfo().pid;
  process.kill(first, "SIGKILL");
  await until("the server to come back", async () => (await status(page, "/v1/snapshot")) === 200);
  assert.notEqual(serverInfo().pid, first);
  assert.equal(await covering(app), null);

  // No server can start while the lock is a folder.
  rmSync(lock);
  mkdirSync(lock);
  process.kill(serverInfo().pid, "SIGKILL");
  const said = await until("the page that says so", () => covering(app));
  assert.match(said, /^Circles could not open your address book, .*serve\.log\.\s+Try again$/);
  const log = readFileSync(join(profile, "serve.log"), "utf8");
  assert.match(log, /circles\.lock/);
  assert.match(log, /circles-desktop: The server stopped/);

  rmSync(lock, { recursive: true });
  await tryAgain(app);
  await until("the page to be uncovered", async () => (await covering(app)) === null);
  assert.equal(await status(page, "/v1/snapshot"), 200);
  assert.equal(await page.evaluate(() => window.typed), "kept");

  // An app that is killed leaves its server. The next one uses it, and stops it.
  const { pid, url, token } = serverInfo();
  const image = await app.evaluate(() => process.env.APPIMAGE && process.env.APPDIR);
  const gone = app.waitForEvent("close");
  app.process().kill("SIGKILL");
  await gone;
  if (image) {
    await until("the AppImage to be unmounted", () => !existsSync(join(image, "AppRun")));
  }
  const headers = { authorization: `Bearer ${token}` };
  assert.equal((await fetch(`${url}/v1/snapshot`, { headers })).status, 200);
  const next = await open();
  assert.equal(serverInfo().pid, pid);
  await quit(next.app);
  assert.equal(alive(pid), false, "the server of the killed app is still running");
  console.log("smoke: a lost server comes back, and the window says when it does not");
}

/** A page that crashes is loaded again. When it crashes again, the window says so. */
async function crashes() {
  const { app } = await open();
  const crash = () =>
    app.evaluate(({ BrowserWindow }) => {
      const { webContents } = BrowserWindow.getAllWindows()[0];
      return new Promise((done) => {
        webContents.once("render-process-gone", () => done());
        webContents.forcefullyCrashRenderer();
      });
    });
  const back = () =>
    until("the page to come back", () =>
      app.evaluate(({ BrowserWindow }) => {
        const { webContents } = BrowserWindow.getAllWindows()[0];
        return !webContents.isCrashed() && !webContents.isLoading();
      }),
    );
  await crash();
  await back();
  assert.equal(await covering(app), null);
  await crash();
  assert.match(await until("the page that says so", () => covering(app)), /stopped working/);
  await tryAgain(app);
  await until("the page to be uncovered", async () => (await covering(app)) === null);
  await back();
  await quit(app);
  console.log("smoke: a page that crashes comes back");
}

async function shares() {
  // As `circles mcp` starts one.
  const serve = ["serve", "--quit-when-unused", "--data-dir", data];
  const other = spawn(binary(), serve, { stdio: "ignore" });
  await until("a server of its own", () => existsSync(join(data, "server.json")));
  const { app } = await open();
  assert.equal(serverInfo().pid, other.pid);
  await quit(app);
  assert.equal(alive(other.pid), true, "a server the app did not start was stopped");
  const ended = once(other, "exit");
  other.kill();
  await ended;
  console.log("smoke: a server that was there is used and left running");
}

/** Another process has the data directory, and no server answers yet. */
async function waits() {
  const holder = spawn("flock", ["--no-fork", lock, "sleep", "60"], { stdio: "ignore" });
  const { app, page } = await open();
  await until("the server to say who is in the way", () =>
    /has the address book/.test(readFileSync(join(profile, "serve.log"), "utf8")),
  );
  assert.equal(existsSync(join(data, "server.json")), false);
  const answered = status(page, "/v1/snapshot");
  holder.kill();
  assert.equal(await answered, 200);
  await quit(app);
  console.log("smoke: a data directory that is taken is waited for");
}

async function replaces() {
  // The stand-in keeps its lock in another way.
  rmSync(lock);
  const older = spawn(
    process.execPath,
    [join(desktop, "fake/circles.mjs"), "serve", "--data-dir", data],
    { stdio: "ignore", env: { ...process.env, CIRCLES_FAKE_VERSION: "0.0.0-0" } },
  );
  await until("the older server", () => existsSync(join(data, "server.json")));
  const { app, page } = await open();
  assert.equal(await status(page, "/v1/snapshot"), 200);
  assert.equal(older.exitCode, 0);
  const said = spawnSync(binary(), ["--version"], { encoding: "utf8" }).stdout;
  assert.equal(said, `circles ${serverInfo().version}\n`);
  await quit(app);
  console.log("smoke: a server from before an update is replaced");
}

/** The loose bound: enough to catch what grew by far, on a machine that also does other work. */
const LOOSE = 6;

/** Holds a time to what docs/plan.md allows as the other ones are: the best of three medians. */
async function holds(what, budget, measure) {
  const bound = process.env.CIRCLES_REQUIRE_TIME_BUDGETS === "1" ? budget : budget * LOOSE;
  let best = Number.POSITIVE_INFINITY;
  for (let tries = 0; tries < 3 && best > bound; tries += 1) {
    const times = [];
    while (times.length < 5) times.push(await measure());
    best = Math.min(best, times.sort((a, b) => a - b)[2]);
  }
  console.log(`smoke: ${what} takes ${Math.round(best)} ms, budget ${budget} ms`);
  assert(best <= bound, `${what} took ${best} ms, more than ${bound} ms`);
}

/** One start as he makes it: the app runs by itself, and is looked at through its debugging port. */
async function start(book, drawn) {
  const launched = Date.now();
  const app = spawn(executablePath, [...args, "--remote-debugging-port=0"], {
    env: { ...env, CIRCLES_DATA_DIR: book },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let said = "";
  app.stderr.on("data", (text) => {
    said += text;
  });
  const port = await until("the debugging port", () => /^DevTools listening on (\S+)/m.exec(said));
  const browser = await chromium.connectOverCDP(port[1]);
  const page = await until("the page", () =>
    browser
      .contexts()[0]
      ?.pages()
      .find((one) => one.url().startsWith("circles:")),
  );
  const seen = await page.evaluate(
    (what) =>
      new Promise((done) => {
        const look = () => {
          if (!document.querySelector(what)) return;
          changes.disconnect();
          // In the frame after the next one it is on the screen.
          requestAnimationFrame(() => requestAnimationFrame(() => done(Date.now())));
        };
        const changes = new MutationObserver(look);
        changes.observe(document, { childList: true, subtree: true });
        look();
      }),
    drawn,
  );
  const { pid } = JSON.parse(readFileSync(join(book, "server.json"), "utf8"));
  await browser.close();
  const ended = once(app, "exit");
  app.kill();
  await ended;
  assert.equal(alive(pid), false, "the next start would find the server of this one");
  return seen - launched;
}

/** The generated address book of ten years. */
function tenYears() {
  const book = join(temporary, "large");
  const seed = ["seed", "--large", "--data-dir", book];
  const seeded = spawnSync(binary(), seed, { encoding: "utf8" });
  assert.equal(seeded.status, 0, seeded.stderr);
  return book;
}

async function starts(large) {
  const empty = join(temporary, "empty");
  await holds("the start, with nobody there yet,", 1500, () => start(empty, "main h1"));
  await holds("the start, with ten years,", 1500, () => start(large, "main [data-line-link]"));
}

/** From the key press that saves to the drawing after the server's answer, with it on the screen. */
const confirmed = (page, words) =>
  page.evaluate(
    (said) =>
      new Promise((done) => {
        let pressed;
        const press = ({ timeStamp }) => {
          pressed = timeStamp;
        };
        addEventListener("keydown", press, { capture: true });
        const { fetch } = window;
        window.fetch = async (...asked) => {
          const answer = await fetch(...asked);
          window.fetch = fetch;
          removeEventListener("keydown", press, { capture: true });
          // The page takes the answer in before the next frame, and the timer comes after its drawing.
          requestAnimationFrame(() =>
            setTimeout(() => {
              const isThere = document.querySelector("main").textContent.includes(said);
              done(isThere ? performance.now() - pressed : Number.POSITIVE_INFINITY);
            }),
          );
          return answer;
        };
      }),
    words,
  );

async function writes(large) {
  const { app, page } = await open(large);
  await page.getByRole("list", { name: "To contact" }).getByRole("link").first().click();
  await page.getByRole("region", { name: /^Conversations/ }).waitFor();
  let count = 0;
  await holds("saving a conversation, among ten years,", 100, async () => {
    count += 1;
    const said = `He told me of plan number ${count}.`;
    await page.keyboard.press("n");
    await page.getByRole("dialog").getByLabel("What was said").fill(said);
    const took = confirmed(page, said);
    await page.keyboard.press("Control+Enter");
    const time = await took;
    await page.getByRole("dialog").waitFor({ state: "detached" });
    return time;
  });
  await quit(app);
}

try {
  await opens();
  await shell();
  await survives();
  await crashes();
  await shares();
  if (fake) {
    await passes();
  } else {
    await follows();
    await saves();
    await waits();
    await replaces();
    const book = join(temporary, "week");
    await week({ open: () => open(book), quit, circles: binary(), book });
    const large = tenYears();
    await writes(large);
    await starts(large);
  }
} catch (error) {
  console.error(error);
  const log = join(profile, "serve.log");
  if (existsSync(log)) console.error(`serve.log:\n${readFileSync(log, "utf8")}`);
  process.exitCode = 1;
} finally {
  try {
    process.kill(serverInfo().pid, "SIGKILL");
  } catch {
    // It stopped, as it should.
  }
  rmSync(temporary, { recursive: true, force: true });
}
// A window left open by a failure would keep this process.
process.exit();
