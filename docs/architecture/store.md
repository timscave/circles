# The file

`crates/circles-store`: one SQLite file, `circles.db`, and the address book in memory made from it.
Nothing else opens the file. A read of the address book never touches it.

## What is in it

| Table | What it holds |
|---|---|
| `records` | each record as it is now: its number, its kind, its fields as JSON |
| `changes` | each write: its version, when, by whom, the sentence that says what it did, and the answer to a write that may be sent twice |
| `changed` | what each write left of each record it touched |
| `keys` | the hash of each agent's key. It is in no snapshot and no export |

A record is one row of JSON because the program reads them all at the start and never asks SQLite
to look inside one. How a record was *before* a write is what the write before it left, so it is
kept once.

A number belongs to one record for ever, whatever its kind, also after the record is gone. The same
holds for the entries of a profile: one that loses its last entry keeps the number of it in
`last_entry`, and the next one goes on from there.

## A write

`Store::commit` puts the changes in the book in memory, which refuses the ones that do not fit, then
writes the records and the log in one transaction. If the file refuses, the book takes them back.

A write may say which version it was based on. It is refused when a record **it touches** has changed
since, and only then: a change elsewhere is no conflict.

A commit is safe from a crash of the program at once. It is safe from a power cut once SQLite has
moved its log into the file, so the last writes before one can be lost and the file stays whole.

## Versions of the file

The migrations are in `migrations/`, numbered, and one that was released is never edited. Before one
runs, the file is copied beside itself as `circles.db.version-<n>`. A file from a later version of
the program is refused, and nothing in it is touched.

## The check

`Store::check` asks SQLite whether the file is whole, compares each record with what the last change
left of it, builds the address book again from the records, checks that they fit each other, and
compares it with the one in memory.
