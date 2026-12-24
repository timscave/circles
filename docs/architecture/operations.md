# The operations

`crates/circles-ops`: everything the address book can be asked and told. The server, the page and,
through the server, the agents all run these.

## A read and a write

A **read** (`src/reads/`) is its input, its output and one function from the address book to the
answer. The answer has the words as a person sees them: "3 days late" and "Every 30 days" are
written in `circles-core` and nowhere else.

A **write** (`src/writes/`) is its input and one function that *plans*: it gives the changes to
make, with each record before and after, one sentence that says what it did, whose next contact it
concerns, and what else the caller should know. It changes nothing itself. So:

- a dry run is the plan, shown and thrown away;
- the page can show a write before the server has answered, and take it back;
- all of a write is saved, or none of it.

## What an operation works from

`Context`: the address book in memory, the time, the number for the next record and the agent that
asks, if one does. There is no clock and no file here. The page numbers its records below zero, so
a record it is waiting for is never taken for one that is saved. In every list `InOrder` puts those
after the others, where they will be once the server has numbered them.

`Envelope` is what every write takes beside its own fields, and `WriteResult` what every write
answers. They are here because the page answers a preview with the same words as the server.

## Who may do what

| Kind | He | An agent that records | An agent that reads |
|---|---|---|---|
| `Read` | yes | yes | yes |
| `Add` | yes | yes | no |
| `Edit`, `Remove` | yes | no | no |

A record that an agent adds has a mark with the agent, the time, and whether he has checked it. He
checks it with `mark_checked`, or by editing the record. `remove_recorded` takes away what an agent
recorded and opens again the promises it had closed.

## Names

Someone, an organization, a circle or a thread is named by its number or by its name. Capitals and
accents do not count, and a part of the name is enough when it fits one. When it fits several, the
answer is a refusal with the code `ambiguous` and the candidates, and nothing is guessed.

An organization that is named in a role or in a thread is linked when it is there. A name that only
looks like one that is there is asked about first. Any other name adds the organization.

## Adding one

1. Write its input and its function in the file of its area, with `define_read!` or `define_write!`.
2. Add it to `ALL` in `mod.rs`. The routes, the tools and the documents are made from that list.
3. Test it, and add a write to `tests/machine.rs`, which plays long random sequences and holds that
   the address book stays sound and that each change can be taken back.
