# Circles

A personal CRM for one person. It keeps you close to the people who matter to your work and your
life: who to contact today, what was last said, and what you and each person owe each other.

It is a desktop app for Linux. It has no login, works without a network, and keeps the address book on
your computer. Your own agents can read it and record in it.

![Today: who you meet, who to contact, the promises that are due and what an agent recorded](docs/pictures/today.webp)

| A person | The calendar |
|---|---|
| ![A person: when you last talked, when to talk next, what to keep in mind and the promises](docs/pictures/person.webp) | ![Two weeks of the calendar, with events, promises and a birthday](docs/pictures/calendar.webp) |

The people in the pictures are invented.

## Install

Take one of the two packages from the [releases](https://github.com/timscave/circles/releases), for
x86_64. The .deb is smaller and starts faster. The AppImage needs no install.

Take `SHA256SUMS` too, and check what you downloaded in its folder:

```sh
sha256sum --check --ignore-missing SHA256SUMS
```

**Ubuntu 24.04 and other systems with `apt`:**

```sh
sudo apt install ./Circles-*-amd64.deb
```

Then open Circles from the menu. `sudo apt remove circles-desktop` takes it away again and leaves your
address book.

**Any other Linux:**

```sh
chmod +x Circles-*-x86_64.AppImage
./Circles-*-x86_64.AppImage
```

If it says that it cannot mount the AppImage, install `fuse3`, or add `--appimage-extract-and-run`.

## The first minutes

1. **Add a person.** A name and a circle are enough. The circle says how often you want to be in touch.
   Change the circles and their rhythm in Settings.
2. **Log a conversation** with N, on any screen: with whom, and a line about what was said. Add a
   promise if one of you made one.
3. **Open Today** the next day. It says who to contact and what is due.

Ctrl K finds a person, a thread or a word that was said.

## Let an agent in

An agent is a program of yours that speaks MCP, such as an AI assistant on this computer.

1. In Settings, Agents, add it and copy its key. The key is shown once.
2. Tell the agent to run `circles mcp` with that key. Most of them take this:

```json
{
  "mcpServers": {
    "circles": { "command": "circles", "args": ["mcp"], "env": { "CIRCLES_KEY": "circles_…" } }
  }
}
```

With the AppImage the command is `.config/Circles/bin/circles` in your home folder, written out in
full. It is there once the app was opened.

What an agent records has its name on it, and stays on Today until you have checked it. In Settings
you can let it read only, pause it or remove it. More is in
[`docs/architecture/mcp.md`](docs/architecture/mcp.md).

## Your data

The address book is one file, `~/.local/share/circles/circles.db`. A copy is made every night while
Circles runs, in `backups` beside it, and the last 30 stay. They are on the same disk, so keep a copy
somewhere else too.

Settings, Your data has a button for a copy now and one for an export. The command line does the same:

```sh
circles status                         # where the file is, and its copies
circles backup                         # a copy now
circles export --to circles.json       # everything in one JSON file
circles restore circles-….db           # puts a copy back, by its name in backups; close the app first
```

With the AppImage, write the path from above in place of `circles`. All the commands are in
[`docs/architecture/command-line.md`](docs/architecture/command-line.md).

## Build it from source

You need [rustup](https://rustup.rs) and the version of Node in [`.nvmrc`](.nvmrc).

```sh
git clone https://github.com/timscave/circles.git
cd circles
npm run dev --prefix desktop           # builds everything and opens the app, with its data in .dev-home/
npm run package --prefix desktop       # both packages, in desktop/out/
```

[`CONTRIBUTING.md`](CONTRIBUTING.md) says how the work is done, and
[`docs/architecture/`](docs/architecture/) how it is built.

## Licence

[AGPL-3.0-only](LICENSE). Copyright (c) 2026 Mouhcine Toumi.
