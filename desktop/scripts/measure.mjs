/*
 * How long the page takes in a real browser, with its layout and its paint: `npm run measure`.
 *
 * It builds the page for use with the mock mode in it, opens it on ten years in a headless Chromium,
 * and prints two medians of what is done there, and what the slow ones take. The work is what the
 * thread of the page computes until it rests: scripts, styles, layout and paint. The other is what he
 * waits, from the event of the key or the click until the page has painted: it has the refresh of the
 * screen 60 times in a second, and what other programs take. Measure when the machine does little
 * else: the load is printed.
 *
 *   CIRCLES_CHROMIUM  the browser, when it is not /usr/bin/chromium
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { loadavg, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const ui = resolve(import.meta.dirname, "../../ui");
const vite = join(ui, "node_modules/.bin/vite");
const { preview } = await import(createRequire(join(ui, "package.json")).resolve("vite"));

const temporary = mkdtempSync(join(tmpdir(), "circles-measure-"));
const outDir = join(temporary, "page");
execFileSync(vite, ["build", "--mode", "mock", "--logLevel", "error", "--outDir", outDir], {
  cwd: ui,
  env: { ...process.env, NODE_ENV: "production" },
  stdio: "inherit",
});
const server = await preview({
  root: ui,
  configFile: false,
  logLevel: "error",
  build: { outDir },
  preview: { port: 0, host: "127.0.0.1" },
});
const { port } = server.httpServer.address();
const browser = await chromium.launch({
  executablePath: process.env.CIRCLES_CHROMIUM ?? "/usr/bin/chromium",
});

/** Runs in the page. `timed(event, isDone)` is how long it takes from the event until it is painted. */
function prepare() {
  const painted = () =>
    new Promise((done) => {
      requestAnimationFrame(() => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => done(performance.now());
        port2.postMessage(undefined);
      });
    });
  window.timed = (type, title) => {
    window.took = new Promise((done) => {
      const begun = async ({ timeStamp }) => {
        let now = await painted();
        while (title && document.querySelector("main h1")?.textContent !== title) {
          now = await painted();
        }
        done(now - timeStamp);
      };
      window.addEventListener(type, begun, { capture: true, once: true });
    });
  };
  /** A frame draws the scroll, and the one after it the lines that came into view. */
  window.scrolled = async (by) => {
    const before = performance.now();
    window.scrollBy(0, by);
    await painted();
    return (await painted()) - before;
  };
}

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.addInitScript(prepare);
const devtools = await page.context().newCDPSession(page);
await devtools.send("Performance.enable");

/** How long the thread of the page has computed since it began, in ms. */
async function worked() {
  const { metrics } = await devtools.send("Performance.getMetrics");
  return metrics.find(({ name }) => name === "ThreadTime").value * 1000;
}

/** After this long the page has nothing left to do, in ms. */
const REST = 60;

/** `act` gives how long he waited for it. */
async function measured(act) {
  const before = await worked();
  const waited = await act();
  // What it draws after that is work too. Typed any faster than he does, the next letter would stop it.
  await page.waitForTimeout(REST);
  return { waited, work: (await worked()) - before };
}

/** `title` is the heading of the screen that is waited for. */
async function timed(type, act, title) {
  await page.evaluate(([type, title]) => window.timed(type, title), [type, title]);
  return measured(async () => {
    await act();
    return page.evaluate(() => window.took);
  });
}

/** What `part` of them are below. */
function below(part, all) {
  const sorted = all.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length * part)].toFixed(1);
}

/** The first ones warm the code up. */
function say(what, all) {
  const times = all.slice(5);
  const [work, waited] = [times.map((one) => one.work), times.map((one) => one.waited)];
  console.log(
    `${what}: ${below(0.5, work)} ms of work, painted after ${below(0.5, waited)} ms, ` +
      `one in ten over ${below(0.9, work)} ms of work`,
  );
}

/** Names of the address book. Each letter asks for something new: what was asked is in memory. */
const NAMES =
  "hanna stefan viktor birgit matteo janina oriane quentin gaspard kilian wanda ximena".split(" ");

/** Types them, a real key at a time. */
async function typed(what, field) {
  const times = [];
  for (const name of NAMES) {
    await field.fill("");
    // What clearing it draws is not the work of the next letter.
    await page.waitForTimeout(REST);
    for (const letter of name) times.push(await timed("keydown", () => page.keyboard.type(letter)));
  }
  say(what, times);
}

try {
  console.log(`The load: ${loadavg()[0].toFixed(1)}`);
  await page.goto(`http://127.0.0.1:${port}/?large`);
  await page.locator("main h1").waitFor();

  const keys = [];
  for (let at = 0; at < 40; at += 1) {
    keys.push(await timed("keydown", () => page.keyboard.press("Shift")));
  }
  say("A key that changes nothing", keys);

  await page.keyboard.press("Control+k");
  await typed("A letter in the search", page.getByRole("combobox", { name: "Search" }));
  await page.keyboard.press("Escape");

  const place = (name) => page.locator(".sidebar .places a", { hasText: name });
  const names = [
    "Calendar",
    "Promises",
    "Threads",
    "People",
    "Organizations",
    "Network",
    "Settings",
    "Today",
  ];
  const titles = [];
  for (const name of names) {
    await place(name).click();
    await page.waitForTimeout(300);
    titles.push(await page.locator("main h1").first().textContent());
  }
  const switches = names.map(() => []);
  for (let round = 0; round < 20; round += 1) {
    for (const [at, name] of names.entries()) {
      switches[at].push(await timed("click", () => place(name).click(), titles[at]));
    }
  }
  for (const [at, name] of names.entries()) say(`A switch to ${name}`, switches[at]);

  await place("People").click();
  const people = page.getByRole("list", { name: "People" });
  const opened = [];
  for (let at = 0; at < 20; at += 1) {
    const line = people.getByRole("link").nth(at);
    opened.push(await timed("click", () => line.click(), await line.textContent()));
    await place("People").click();
    await people.waitFor();
  }
  say("Opening a person", opened);

  const scrolls = [];
  for (let at = 0; at < 100; at += 1) {
    scrolls.push(await measured(() => page.evaluate(() => window.scrolled(240))));
  }
  say("240 pixels of scrolling through People", scrolls);
  await page.evaluate(() => window.scrollTo(0, 0));

  const filter = page.getByRole("searchbox", { name: "Filter by name or organization" });
  await typed("A letter in the filter of People", filter);

  console.log(`The load: ${loadavg()[0].toFixed(1)}`);
} finally {
  await browser.close();
  await server.close();
  rmSync(temporary, { recursive: true });
}
