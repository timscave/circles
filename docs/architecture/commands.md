# The registry and the service

`crates/circles-commands` has every operation once, in `ALL`, and `Commands`, which runs them on one
address book.

## One list, every door

The routes, the MCP tools and the OpenAPI document are made from `ALL`. `docs/parity.json` is that
list written down: the name, the route, the kind, and the tool, which is null for what an agent may
never do. A test compares the two, so a change of the list shows in the diff of a pull request. After
adding an operation, run:

```
CIRCLES_WRITE=1 cargo test -p circles-commands --test parity
```

## A read

The address book is in memory behind a lock that lets reads run side by side. A read never touches
the file and never waits for another read.

## A write

Writes run one at a time. Each one:

1. takes its envelope apart: `dry_run`, `idempotency_key`, `reason`, `based_on`, `patch`;
2. answers with the first answer when the key was used before for the same request;
3. plans its changes (`circles-ops`);
4. for a dry run, looks at the address book as it would be and leaves it as it was;
5. else commits: in memory and in the file, or in neither;
6. tells the followers, in the order of the versions.

The answer says what was done in a sentence, the version, the next contact of each person it
concerned before and after, and, when asked with `patch`, the records it changed.

## Who calls

`Caller::Owner` may do everything. `Caller::Agent` may read and, when it is let, add. A paused or a
removed agent may do nothing. The key of an agent is shown once, in the answer to `add_agent`, and
only its hash is kept.

## The copies

`Commands::back_up_when_due` makes the copy of the last night when there is none: at 03:00 while the
server runs, or half a minute after the next start. A copy is written under another name, opened, and
checked like `circles check` does before it gets its own: `backups/circles-<date>-<time>.db`, beside the
file. The last 30 stay. An address book with nobody in it gets none. No write waits for a copy.

`circles_commands::admin` has what only the owner does to the file: the state, the check, the log, the
copies and the export.

## The clock

`Clock` is the only place that asks what time it is. `Clock::fixed` stands still, for tests, samples
and pictures.

## Time budgets

`circles_core::sample::generate` makes ten years of an address book, the same one every time. `tests/timing.rs`
runs every read on it, a conversation with two promises, and the opening of the file, and holds them
to the budgets of [`docs/plan.md`](../plan.md):

```
CIRCLES_REQUIRE_TIME_BUDGETS=1 cargo test --release -p circles-commands --test timing -- --nocapture
```
