# Circles

A personal CRM for one person. It keeps him close to the people who matter to his work and his life:
who to contact, what was last said, what he and each person owe each other. A Rust server holds the
address book; a React page in an Electron window, an MCP server and a command line are its clients.
The design is in [`docs/plan.md`](docs/plan.md) and the workflow in [`AGENTS.md`](AGENTS.md). **Read
both before your first change.**

## The layers, and what each may not know

| Layer | Owns | Must not know |
|---|---|---|
| `crates/circles-core` | the rules: dates, rhythm, promises, events, Today, organizations, the calendar, the formatter, the address book in memory | files, the clock, SQL, HTTP |
| `crates/circles-ops` | what each operation asks for, checks, changes, answers and says, from the address book in memory | files, the clock, SQL, HTTP |
| `crates/circles-store` | the SQLite file, migrations, the list of changes, the agents' keys | HTTP, the words shown to a person |
| `crates/circles-commands` | the registry: every operation once, who may call it, dry runs, retries | HTTP, MCP |
| `crates/circles-wasm` | the rules in the page: the confirmed address book, the writes that wait, the shown one | files, the clock, HTTP |
| `crates/circles-api` | routes made from the registry, the event stream, the tokens, OpenAPI, the embedded page | what an operation means |
| `crates/circles-mcp` | MCP tools made from the registry, calling the routes | the store |
| `crates/circles` | the binary: `serve`, `mcp`, the admin commands | the rules |
| `ui/` | the React page and its store | the disk, Electron, whether the server is on this machine |
| `desktop/` | Electron: start the server, the `circles://` protocol, the window | anything about people |

## Rules that matter most

- **Every date, delay and ring comes from `circles-core`.** No other layer works one out.
- **The HTTP API is the only way to the data.** Only the admin commands that must work with no server
  open the file, under the server's lock.
- **Everything belongs to a person.** A conversation, a promise, a thread and an event each have at
  least one.
- **What an agent does carries its name**, and shows on Today until it is checked.
- **Parity:** one definition of an operation makes its route and its MCP tool.
- **Fast is tested.** The time budgets in `docs/plan.md` are held by tests in CI.
- **Offline:** nothing at run time needs the network.

## Commands

| Command | What it does |
|---|---|
| `scripts/checks.sh` | The fast tier: the pre-push check and CI's `CI passed` |
| `scripts/install-hooks.sh` | Installs the pre-push hook that runs it |
| `scripts/secrets.sh` | gitleaks over the history (needs `gitleaks`) |
| `cargo test --workspace` | The Rust tests; the toolchain is pinned in `rust-toolchain.toml` |
| `CIRCLES_WRITE=1 cargo test -p circles-commands --test parity` | Writes `docs/parity.json` after an operation is added or changed |
| `CIRCLES_WRITE=1 cargo test -p circles-api --test api` | Writes `docs/openapi.json` after the same |
| `circles serve` | The server on `~/.local/share/circles`, or on `--data-dir` |
| `circles --help` | Looking after the file: init, status, check, agents, backup, restore, export, log, seed ([`command-line.md`](docs/architecture/command-line.md)) |
| `CIRCLES_KEY=… circles mcp` | What an agent runs ([`mcp.md`](docs/architecture/mcp.md)) |
| `CIRCLES_REQUIRE_TIME_BUDGETS=1 cargo test --release --test timing -- --nocapture` | The time budgets, held strictly, with what was measured |
| `npm run dev` in `ui/` | The page while you work on it, on the `circles serve` that runs, and the gallery of its parts at `#/gallery` |
| `npm run dev:mock` in `ui/` | The page with no server, on a made up address book; `/?large` for ten years of it, `/?new` for an empty one, `/?known` for the one of the tests |
| `npm run test:browser` in `ui/` | Every screen, tab and panel in Chromium without a window: contrast, names, keys and focus. CI runs it |
| `npm run types` in `ui/` | Writes `src/api/generated.ts` from `docs/openapi.json`, after an operation is added or changed |
| `npm run dev --prefix desktop` | The app from the source tree, its data in `.dev-home/`; `-- --fake` for stand-ins of the server and the page |
| `npm run smoke --prefix desktop` | Opens the app without a screen and checks it (CI's `e2e`); `-- --fake` with the stand-ins |
| `npm run package --prefix desktop` | The AppImage and the .deb, in `desktop/out/` ([`desktop.md`](docs/architecture/desktop.md)) |
| `npm run pictures --prefix desktop` | The pictures of the README again, in `docs/pictures/` |
| `scripts/cut-release.sh X.Y.Z prepare` | The first step of a release, then `branch` and `tag` ([`RELEASING.md`](docs/RELEASING.md)) |
| `scripts/set-version.sh X.Y.Z` | Writes the version everywhere it is written |

A new crate under `crates/` is picked up with no change to the scripts. New commands are listed here
by the issues that create them.
