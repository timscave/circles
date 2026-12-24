# The command line

`crates/circles` is the one binary. `serve` is in [`api.md`](api.md) and `mcp` in [`mcp.md`](mcp.md). The
others look after the address book as a file. Daily use is the app's, so the operations have no command.

| Command | What it does |
|---|---|
| `init` | Makes the data directory, an address book with the first circles, and `circles.toml` |
| `status` | The file, what is in it, the server and the copies |
| `migrate` | Brings the file to this version. `serve` does it too. A copy of it as it was stays beside it |
| `check` | Reads everything again: the file, each record against its changes, the records against each other. Exits with 4 when something is wrong |
| `agents`, `agents add <name> [--read-only]`, `pause`, `resume`, `remove <number>` | As in Settings. The key is shown once |
| `backup` | A copy now |
| `restore <copy>` | Puts a copy back, once it was checked. What it replaces goes to `backups/replaced-…`. No server may run |
| `export [--to <file>]` | Every record in one JSON file, without any key. Never over a file that is there |
| `log [--limit <n>]` | The last changes, who made them and when |
| `seed [--large]` | An invented address book in a new data directory. `--large` is the one of the time budgets |

`--data-dir` and `--json` go with all of them.

**With a server and without.** A command asks the server that has the address book. When none runs it
takes the lock and opens the file itself, and runs the same code. `init`, `migrate`, `restore` and `seed`
need the lock.

**Exit codes:** 0 done, 1 refused or failed, 2 not understood, 3 another process has the data directory,
4 the check found something.

## The data directory

`--data-dir`, or `CIRCLES_DATA_DIR`, or `$XDG_DATA_HOME/circles`, or `~/.local/share/circles`.

| File | What |
|---|---|
| `circles.db` | The address book |
| `backups/` | The copies |
| `circles.toml` | The settings, when there are any: the port, the hour of the copies and how many stay |
| `circles.lock` | Held by the process that has the address book |
| `server.json` | Where the server is, while one runs |
