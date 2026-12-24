# The desktop shell

`desktop/`: an Electron window onto the server (D1, D2, D4). It starts `circles serve`, shows the page
and knows nothing about people.

## Starting

The main process looks for the server and opens the window at the same time. The page's files come
from the shell, so the page draws before the server is ready, and its first requests wait for it.
There is no sign-in: the window opens on the page.

1. `server.json` in the data directory names a server. If its process is there and `/v1/health`
   answers for that process, that server is used.
2. Otherwise the shell runs `circles serve --data-dir <directory>` and looks for its `server.json`
   every 15 ms.
3. Exit code 3 means that another server holds the directory: back to 1.

After 30 seconds it gives up and says so.

**A server from before an update.** An agent may have left a server of the old version running when
the app was updated. The shell compares the version in `server.json` with what its own binary answers
to `--version`. An older server is stopped, whoever started it, and one of this version takes its
place. This happens once in a launch, so that the shell never fights with something that starts the
old one again. A newer server is used as it is: an old binary may not read its file.

A server the shell started is stopped when the app quits: SIGTERM, then SIGKILL after 5 seconds. One
that was already running is left alone. When the app itself was killed, its server stays. The hash of
that server's token is in `server-record`, so the next launch knows it as its own and stops it on
quitting.

**Where the time goes.** The budget is 1.5 s from the launch to Today drawn. From the source tree with a
release build, on a computer with 8 cores and other work to do (load 8), medians of five starts:

| Part | An empty address book | Ten years |
|---|---|---|
| Electron starts, before any code of ours | 402 ms | 361 ms |
| The server starts, reads the file and answers | 193 ms, at the same time as the page | 447 ms |
| The page's files and the rules | 579 ms | at the same time as the server |
| The snapshot, 7.9 MB for ten years | in the line above | 387 ms |
| The rules read it and put it in order | 19 ms | 484 ms |
| React draws Today | 50 ms | 207 ms |
| **Today is drawn** | **1050 ms** | **1887 ms** |

These starts were watched from inside, which costs time too. Unwatched, the packages below are faster.
The same start takes twice as long from one minute to the next when the computer gets busy, so compare
two versions only by starting them in turn.

What was tried and gave nothing: passing the snapshot on in one piece, compressing it, and asking for it
and for the rules from the page's head. What is left to gain on ten years is in the server: it could
answer the first snapshot from the rows of the file, before it has read them.

**The AppImage** holds its files as they are, and takes 303 MB instead of 123 MB for it. electron-builder
always compresses them, so `scripts/package.mjs` writes the image again. Until Today is drawn, medians of
four and five starts in turn, load 8 to 16:

| | An empty address book | Ten years |
|---|---|---|
| The app of the .deb | 618 ms | 1135 ms |
| The AppImage | 1039 ms | 1713 ms |
| The AppImage, compressed | 1783 ms | 2238 ms |

On the runners of CI, which do nothing else, both are well inside the budget. In two runs ten years took
416 and 737 ms with the .deb, and 526 and 942 ms with the AppImage.

It is still slower than the .deb, since a program of its own hands it each piece of its files. Smaller
compressed pieces and a weaker compression were no better than what electron-builder does.

## What the shell asks of the server

| What | How |
|---|---|
| Starting | `circles serve --data-dir <directory>`, in the foreground, as the process that was started. It makes the directory when there is none, takes any free port on `127.0.0.1` and asks nothing. |
| The data directory | `--data-dir`, or `CIRCLES_DATA_DIR`, or `$XDG_DATA_HOME/circles` when that is an absolute path, or `~/.local/share/circles`. An empty variable counts as not set. |
| `server.json` | In the data directory, mode 0600, written whole (under another name, then renamed) once the server takes requests, and removed when it stops: `{"pid": 4242, "port": 41873, "url": "http://127.0.0.1:41873", "token": "…", "version": "0.1.0"}`. The shell reads all of them but `port`. `url` has no `/` at its end. The token is new at each launch. |
| `GET /v1/health` | 200 and `{"app": "circles", "version": "0.1.0", "pid": 4242}`, without a token and within 2 seconds. `pid` is the one in `server.json`. The only route under `/v1` that needs no token. |
| Every other route under `/v1` | `Authorization: Bearer <token>`, and 401 without it. |
| Stopping | On SIGTERM it ends the event streams, finishes the requests it has and exits within 5 seconds. |
| Exit codes | 3 when another process has the data directory. Any other one means that it did not start. |
| Words | A failure is explained on stderr, which the shell keeps in `serve.log`. The token is never written there. |
| `circles --version` | `circles 0.1.0` and nothing else, with exit code 0. |

**A server nobody uses.** `circles mcp` starts one in the background when there is none, with
`circles serve --quit-when-unused`. That server stops by itself after ten minutes in which nobody
asked it anything and nobody followed its events. The shell never passes the flag, and never stops a
server that has it unless it is older. While the window is open the page follows the events, which
keeps the server there. A call to `/v1/health` does not count as use. A client whose server went away
or was replaced reads `server.json` again.

## Losing the server

The shell notices at once when a server it started ends, and within 2 seconds when it did not start
it. It tries again after 250 ms and after 1 s. If the server is lost once more, a plain page over the
window says so in one sentence, with a Try again button. The reason and the server's last words are in
`serve.log`, which the sentence names. The app's page stays under it with what was typed. A server
that ran for a minute gets both attempts again.

Requests made in the meantime wait. One that was under way fails with the code `server_unreachable`.

## Closing

The page holds its window back (`beforeunload`) while something he did is not saved. The shell asks
the window to close again every 50 ms, without a word, until the page lets it go: a write takes
milliseconds. After 1.5 s it lays a page over the window that says so in one sentence, with Stay and
Close without saving. It goes on trying behind the question, so a server that comes back saves
everything and the window closes. Quitting from the menu and the SIGTERM of the system close the
window first, and go the same way.

A reload is held back too, and is not tried again. Only the menu of development has one.

## `circles://app`

| Address | Answer |
|---|---|
| `/v1/…` | The server's answer. The token is added in the main process. |
| a file of the page | The file, with the content policy |
| any other path without an extension | `index.html`: it is one of the page's routes |

- **The token.** The page's own `Authorization` header is dropped. Should an answer hold the token, in
  a header or in the body, it is overwritten with stars.
- **Streams** pass through as they arrive. When the page goes away, its event stream is closed on the
  server.
- **The content policy** is the app's own origin and `wasm-unsafe-eval`. There are no inline scripts or
  styles and no `data:` addresses.
- **Links to other places** (`https:`, `mailto:` and `tel:`) open in the system's own program, from an
  ordinary link and from `window.open`. The window stays where it is.
- **Everything else is refused**: requests to other addresses, new windows, leaving `circles://app`,
  and every permission but writing to the clipboard.

The shell itself asks nothing of the network. The page has no Node, no preload and no Electron. To
save an export it makes a link with `download` to an address under `/v1` or to a blob, and Electron
asks where to keep the file.

## The window

One instance: a second launch brings the first window forward. The window is 1280 by 800 the first
time. Size, place and whether it was maximised are in `window.json`. A place that no screen shows any
more is forgotten. The menu is not drawn and has no Edit menu, so Ctrl Z and Ctrl Shift Z reach the
page.

It is shown once the page has drawn, or after 3 seconds, and it has the colour of the paper,
`#FBF8F3`, before that. The page should give its `html` the same colour.

`window.json`, `server-record` and `serve.log` are in Electron's profile, `~/.config/Circles`.

## The packages

`npm run package` makes an AppImage and a .deb for x64. Both hold the binary in
`resources/bin/circles` and the page in `resources/ui`. `package.yml` builds both on the oldest Ubuntu
that GitHub has, since the binary needs the glibc of the machine that built it, and opens them on a
clean Ubuntu 24.04 without a network. It runs when `desktop/`, `crates/circles` or the workflow itself
changes, and on a release tag, where it then makes the release ([`RELEASING.md`](../RELEASING.md)).

**The binary of an AppImage.** An AppImage mounts its files while the app runs and takes them away when
it ends. A server may stay after that: one whose app was killed, or one that `circles mcp` started. So
the AppImage copies its binary to `~/.config/Circles/bin/circles` and runs that one. The copy is made
again when the size or the date of the binary is another. Should it fail, the binary in the image runs.

**Where an agent finds `circles`:**

| Package | Path |
|---|---|
| .deb | `circles`, which is on the PATH: `/usr/bin/circles` leads to the binary in `/opt/Circles` |
| AppImage | `~/.config/Circles/bin/circles`, once the app was opened. It is the same path after an update. |

**One version.** `Cargo.toml`, `ui/package.json` and `desktop/package.json` have the same one, and a
test in `desktop/test` compares them. The last one names the packages.

**In the menu.** The .deb installs `circles-desktop.desktop`: the name Circles, the icon in every size,
and the categories Office and ContactManagement, which GNOME, KDE and the launchers of Hyprland read.
The window has the same identity, `circles-desktop`, so it gets the icon and the name of the entry. An
AppImage holds the same entry, but puts nothing in the menu by itself: a program such as Gear Lever
does.

The icon is `build/icon.svg`. `scripts/icon.sh` draws it in every size.

## In development

| Command, in `desktop/` | What |
|---|---|
| `npm run dev` | Builds the server, the page and the shell, and opens the app with its data in `.dev-home/` |
| `npm run dev -- --fake` | The same with the stand-ins of `fake/` for the server and the page |
| `npm run smoke` | Opens the app without drawing on a screen, looks at it from outside and closes it. `-- --fake` as above, `-- --release` with the server as the packages have it, for measuring |
| `npm run measure` | How long the page takes in a headless Chromium, on ten years ([`ui.md`](ui.md)) |
| `npm run package` | The AppImage and the .deb, in `out/` |
| `npm run pictures` | The pictures of the README again: the page in its mock mode, on the address book of the tests |
| `scripts/package-smoke.sh` | Opens both in a container, with the same checks. Needs docker |

| Variable | What |
|---|---|
| `CIRCLES_BINARY` | The server. Without it: `target/release/circles`, then `target/debug/circles`. |
| `CIRCLES_UI` | The built page. Without it: `ui/dist`. |
| `CIRCLES_DATA_DIR` | The data directory, as for the server |

A package reads only the last one.

## Tests

- `desktop/test` opens no window: the life of the connection as a state machine, closing, finding, starting,
  replacing and stopping real processes, the protocol, the token across any split of a stream, the
  links, the window's place.
- `npm run smoke` runs in CI on a virtual display (`e2e.yml`), with the real server and page and with the
  stand-ins, and `package.yml` runs it on both packages. It covers: the page is confined and has no
  token, links are handed on, the second launch, the window's place, the restart and the Try again
  page, a server left by an app that was killed, one that was running already, one of an older version,
  and a data directory that is taken. The stand-ins add what only they can show: the token hidden in an
  answer, and events passed on one by one. The real server adds its own stream, and closing the window
  while it is held still.
- With the real server it goes on with a week of his life (`scripts/week.mjs`): people, conversations,
  a promise that is kept, an organization, a thread from its start to its end, an event, the search, an
  agent that records through `circles mcp`, and the app closed and opened again. It is written with the
  names that he sees, so a step reads as what he does.
- Then it holds two times to their budgets, each the best of three medians of five: the start, on an
  empty address book and on ten years, and saving a conversation among ten years. For the start it runs
  the app by itself, as he does, and counts from there until Today is drawn. A save counts from the key
  press until the server has answered and the page is drawn again. `CIRCLES_REQUIRE_TIME_BUDGETS=1` asks
  for the strict budgets, which CI does for a release build and for both packages.
