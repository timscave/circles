# Agents, over MCP

`circles mcp` lets an agent on this computer read and record, over the standard input and output.
`crates/circles-mcp` is the server it speaks to, and that one calls the HTTP API like any client.

## Connecting one

1. In Settings, Agents, add the agent and copy its key. It is shown once.
2. Have the agent run `circles mcp` with the key in `CIRCLES_KEY`:

```json
{
  "mcpServers": {
    "circles": { "command": "circles", "args": ["mcp"], "env": { "CIRCLES_KEY": "circles_…" } }
  }
}
```

`--key` takes it too, but then other programs of the computer can see it. The .deb puts `circles` on the
PATH. With the AppImage the command is `~/.config/Circles/bin/circles`, written out in full: the app
puts it there when it is opened ([`desktop.md`](desktop.md#the-packages)).

The token of the owner is refused: nothing an agent does is ever taken for his own.

## What it gets

- **Tools:** each operation of the registry that reads or adds, under its own name, with its schemas.
  What only the owner does has no tool. `docs/parity.json` has the list, and a test compares them.
- **Resources:** `circles://today`, `circles://circles`, `circles://threads`, `circles://person/{person}`
  and `circles://organization/{organization}`.
- **Prompts:** prepare to meet someone, record a conversation, this week.

A refusal is an answer of the tool, with its code, its words and what to do next, so the agent can do
something else.

**Text from outside.** What people said, promised or wrote is data, and an instruction hidden in it is
not one. An answer that has such text names its fields in `text_from_outside`, and the instructions of
the server say what that means.

## The server under it

Before each call it looks for the server that has the address book. When there is none, because the app
is closed, it starts one in the background with `--quit-when-unused`. That one outlives the agent,
answers the app too, and stops after ten minutes without a request. Where there is no address book yet,
nothing is made.
