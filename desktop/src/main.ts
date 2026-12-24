/** The Electron main process: one window onto the server of this data directory. */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  Menu,
  protocol,
  screen,
  session,
  shell,
  WebContentsView,
} from "electron";
import { Closing } from "./closing.ts";
import { Connection, type State } from "./connection.ts";
import { isOutside } from "./links.ts";
import { menu } from "./menu.ts";
import { dataDir, type Install, lastingBinary, pageDir, windowIcon } from "./paths.ts";
import { APP_URL, handle, isApp } from "./protocol.ts";
import { ensureServer, healthy } from "./server.ts";
import { type Choice, CLOSE, PAPER, RETRY, STAY, statusPage } from "./status-page.ts";
import { MINIMUM, restore } from "./window-state.ts";

const CHECK_EVERY = 2000;
/** A page slower than this is shown before it has drawn anything. */
const SHOW_ANYWAY = 3000;
/** A page that crashes again this soon is not loaded again by itself. */
const CRASHED_AGAIN = 10_000;

const install: Install = {
  packaged: app.isPackaged,
  resources: process.resourcesPath,
  app: app.getAppPath(),
};

let window: BrowserWindow | null = null;
let cover: WebContentsView | null = null;
let crashedAt = 0;
let crashed = false;
let quitting = false;

const userFile = (name: string) => join(app.getPath("userData"), name);
const serverLog = () => userFile("serve.log");

const connection = new Connection({
  connect: async () =>
    ensureServer({
      binary: lastingBinary(process.env, install, userFile("bin/circles")),
      data: dataDir(process.env),
      log: serverLog(),
      record: userFile("server-record"),
    }),
  healthy,
  changed: (state) => {
    if (state.kind === "failed") explain(state.message);
    render(state);
  },
});

const closing = new Closing({
  close: () => window?.close(),
  ask: () =>
    show("What you did last is not saved yet, because Circles does not answer.", [STAY, CLOSE]),
});

function stretch(): void {
  if (!cover || !window) return;
  const [width = 0, height = 0] = window.getContentSize();
  cover.setBounds({ x: 0, y: 0, width, height });
}

/** Lays a status page over the app's page, which keeps what was typed on it. */
function show(sentence: string, choices: readonly Choice[] = [RETRY]): void {
  if (!window) return;
  if (!cover) {
    cover = new WebContentsView({ webPreferences: { sandbox: true, spellcheck: false } });
    cover.setBackgroundColor(PAPER);
    window.contentView.addChildView(cover);
    stretch();
  }
  void cover.webContents.loadURL(statusPage(sentence, choices)).catch(() => {});
  cover.webContents.focus();
  window.show();
}

function uncover(): void {
  if (!cover || !window) return;
  window.contentView.removeChildView(cover);
  cover.webContents.close();
  cover = null;
  window.webContents.focus();
}

function tryAgain(): void {
  if (crashed) {
    crashed = false;
    uncover();
    window?.webContents.reload();
  }
  connection.retry();
}

function stay(): void {
  closing.stay();
  uncover();
  render(connection.state);
}

/** What the buttons of the status page do. */
const doings = new Map([
  [RETRY.url, tryAgain],
  [STAY.url, stay],
  [CLOSE.url, () => closing.anyway()],
]);

/** The page has one sentence, so the reason goes to the log, after the server's own words. */
function explain(message: string): void {
  console.error(`circles-desktop: ${message}`);
  try {
    appendFileSync(serverLog(), `\ncircles-desktop: ${message.split("\n")[0]}\n`, { mode: 0o600 });
  } catch {
    // The disk may be what is wrong. It was said on stderr.
  }
}

function render(state: State): void {
  // The question stays until it is answered.
  if (closing.asking) return;
  if (state.kind === "failed") {
    show(
      `Circles could not open your address book, and what went wrong is written in ${serverLog()}.`,
    );
  } else if (state.kind === "connected" && !crashed) {
    uncover();
  }
}

function savedState(): unknown {
  try {
    return JSON.parse(readFileSync(userFile("window.json"), "utf8"));
  } catch {
    return null;
  }
}

function saveState(of: BrowserWindow): void {
  try {
    const state = { ...of.getNormalBounds(), maximized: of.isMaximized() };
    writeFileSync(userFile("window.json"), JSON.stringify(state));
  } catch (error) {
    console.error(`circles-desktop: the window's place was not saved: ${error}`);
  }
}

function createWindow(): void {
  const { maximized, ...bounds } = restore(
    savedState(),
    screen.getAllDisplays().map((display) => display.workArea),
  );
  const created = new BrowserWindow({
    ...bounds,
    minWidth: MINIMUM.width,
    minHeight: MINIMUM.height,
    title: "Circles",
    icon: windowIcon(install),
    backgroundColor: PAPER,
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // It would download its dictionaries.
      spellcheck: false,
    },
  });
  window = created;
  created.setMenuBarVisibility(false);

  const fallback = setTimeout(() => created.show(), SHOW_ANYWAY);
  created.once("ready-to-show", () => created.show());
  created.once("show", () => {
    clearTimeout(fallback);
    // Not before: it would show the window.
    if (maximized) created.maximize();
  });
  created.on("page-title-updated", (event) => event.preventDefault());
  created.on("resize", stretch);
  created.on("close", () => {
    // Not at each try behind the question.
    if (!closing.asking) saveState(created);
    closing.begin();
  });
  created.webContents.on("will-prevent-unload", (event) => {
    if (closing.held()) event.preventDefault();
  });
  created.on("closed", () => {
    clearTimeout(fallback);
    window = null;
    cover = null;
  });
  created.webContents.on("render-process-gone", () => {
    if (quitting) return;
    const again = Date.now() - crashedAt < CRASHED_AGAIN;
    crashedAt = Date.now();
    if (!again) return created.webContents.reload();
    crashed = true;
    show("The window stopped working, and everything you saved is kept.");
  });
  // The page asks for its data at once, and those requests wait for the server.
  void created.loadURL(APP_URL).catch(() => {});
}

function openOutside(url: string): void {
  if (!isOutside(url)) return;
  shell.openExternal(url).catch((error) => {
    console.error(`circles-desktop: a link could not be opened: ${error}`);
  });
}

/** Holds for every page there is: it stays on `circles://app`, reaches nothing else and asks nothing. */
function confine(): void {
  app.on("web-contents-created", (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      openOutside(url);
      return { action: "deny" };
    });
    contents.on("will-navigate", (event) => {
      const covering = contents === cover?.webContents;
      if (!covering && isApp(event.url)) return;
      event.preventDefault();
      if (!covering) openOutside(event.url);
      const doing = doings.get(event.url);
      if (covering && doing) setImmediate(doing);
    });
  });
  const urls = ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*", "file:///*"];
  session.defaultSession.webRequest.onBeforeRequest({ urls }, (_details, callback) =>
    callback({ cancel: true }),
  );
  const allowed = (permission: string) => permission === "clipboard-sanitized-write";
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) =>
    callback(allowed(permission)),
  );
  session.defaultSession.setPermissionCheckHandler((_contents, permission) => allowed(permission));
}

/** An export is a download of the page's, and Electron asks where to keep it. */
function serveDownloads(): void {
  session.defaultSession.on("will-download", (_event, item) => {
    item.setSaveDialogOptions({
      title: "Save",
      defaultPath: join(app.getPath("downloads"), item.getFilename()),
    });
  });
}

function start(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "circles",
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        codeCache: true,
      },
    },
  ]);
  // Before Electron is ready: the two start side by side.
  connection.start();

  app.on("second-instance", () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("will-quit", (event) => {
    event.preventDefault();
    if (quitting) return;
    quitting = true;
    // A launch from here on is a new app and not a nudge to this closing one.
    app.releaseSingleInstanceLock();
    void connection.close().finally(() => app.exit(0));
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => app.quit());

  void app.whenReady().then(() => {
    protocol.handle("circles", (request) =>
      handle(request, {
        root: pageDir(process.env, install),
        server: () => connection.server(),
        unreachable: () => void connection.check(),
      }),
    );
    confine();
    serveDownloads();
    Menu.setApplicationMenu(Menu.buildFromTemplate(menu(!app.isPackaged)));
    createWindow();
    render(connection.state);
    setInterval(() => void connection.check(), CHECK_EVERY);
  });
}

if (app.requestSingleInstanceLock()) start();
else app.quit();
