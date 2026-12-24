# The server

`crates/circles-api` answers over HTTP on `127.0.0.1`, and `circles serve` runs it for one data
directory. It is the only way to the address book.

## Routes

`GET /v1/openapi.json` has every operation, made from the registry; `docs/openapi.json` is that
document written down, and the types of the page are made from it. A test holds it against
`docs/parity.json`. After adding or changing an operation, run:

```
CIRCLES_WRITE=1 cargo test -p circles-commands --test parity
CIRCLES_WRITE=1 cargo test -p circles-api --test api
```

An operation takes one input, wherever it comes from: the path has the last word, then the query, then
the JSON body. A name in a path may be a number or a name: `/v1/people/lea%20petit`.

Five routes are not operations:

| Route | What |
|---|---|
| `GET /v1/health` | `{app, version, pid}`. The only one without a token. |
| `GET /v1/openapi.json` | The document |
| `GET /v1/snapshot` | The whole address book: `{at, now, book}`. The owner's only. |
| `GET /v1/stream?after=<at>` | Every change after that, as it is made. The owner's only. |
| `GET /v1/admin/export` | Every record in one JSON file, as a download. The owner's only. |

What looks after the file is under `/v1/admin` too, for the owner alone and with no tool: `status`,
`check`, `log` and `backups`. They are in the document, marked `x-owner`.

Any other address outside `/v1` is a file of the page, when it was built into the binary.

## Refusals

A refusal is a `Problem`: `code`, `message`, and when there is something to say, `next` and
`candidates`.

| Status | `code` |
|---|---|
| 400 | `invalid` |
| 401 | `unauthorized` |
| 403 | `forbidden` |
| 404 | `not_found` |
| 409 | `ambiguous`, `exists`, `refused`, `stale` |
| 500 | `internal` |

## Who asks

`Authorization: Bearer` with one of two things:

- **the owner's token**, new at each launch, in `server.json` for the owner of the account alone;
- **the key of an agent**, made in Settings. Only its hash is in the file. A paused agent gets 403, a
  removed one 401.

## Following the address book

The page holds the whole address book. It loads the snapshot, then follows the stream from the `at`
that came with it. The stream is server-sent events:

| Event | Data |
|---|---|
| `change` | `{version, did, agent, patch}`, its `id` the new `at`. `patch` has each record before and after. |
| `restart` | `{}`: load the snapshot again. The stream ends with it. |

Each change comes once, in the order of the versions. A client that lost its connection comes back with
the last `at` it had, in `after` or in the `Last-Event-ID` that a browser sends by itself, and gets what
it missed. It gets `restart` instead when it missed more than 500 changes, or when the server is another
run than the one its `at` is from: the file may have been replaced in between.

`now` in the snapshot is the moment of a server whose clock stands still (`CIRCLES_NOW`), for tests and
pictures. Otherwise it is null, and the client uses its own clock.

A write that says `based_on`, the version its author had seen, is refused with `stale` when what it
touches has changed since. The refusal says what was done.

## `circles serve`

One server for a data directory, held by a lock on `circles.lock`. What the desktop shell relies on is
in [`desktop.md`](desktop.md), and `crates/circles/tests/serve.rs` holds the server to it.

`circles.db`, its copies and `server.json` are readable by the owner of the account alone.

## Time budgets

`tests/timing.rs` measures the routes as a client meets them, on ten years. The snapshot, which a window
asks for once, has 50 ms.
