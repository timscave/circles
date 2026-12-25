# The plan

## What Circles is

A personal CRM for one person. It tells him who to contact, reminds him what was last said, and keeps
track of what he and each person owe each other. The first release is a desktop app for Linux.

One user, no members, no sharing. **Everything belongs to a person**: a conversation, a promise, a
thread and an event each need at least one. That is the rule that keeps the app from turning into a
task manager.

His agents read and record for him, each with a key of its own. What an agent records is saved at
once and shown on Today until he marks it as checked. Nothing is fetched from the outside and nothing
is sent.

## Decisions

| ID | Decision |
|---|---|
| D1 | **One server, many clients.** `circles serve` owns the address book. The desktop app, `circles mcp` and the command line are clients of the same versioned HTTP API (`/v1`). The page never touches the disk or Electron for data, so it can run against a server on another machine later, and a phone app can use the same contract. |
| D2 | **Rust for the server, React and TypeScript for the page, Electron for the window.** Packages: AppImage and .deb. |
| D3 | **One registry of operations.** Each is declared once, with its name, route, input, result, description and who may call it. The routes, the OpenAPI document and the MCP tools are made from it. Schemas come from the Rust types through `schemars`. |
| D4 | **Two kinds of token.** The owner's is made at each launch and written to `server.json`, readable by the owner only; Electron adds it to each request, so the page's code never sees it. An agent's key is made in Settings, shown once and kept as a hash. It carries the agent's name and what it may do. `circles mcp` always runs with an agent's key. |
| D5 | **SQLite, one file, one writer.** WAL, `synchronous = NORMAL`. A lock file keeps one server per data directory. |
| D6 | **The address book is in memory**, on the server and in the page, with the indexes the lists need: each person's conversations, promises, events and threads, what falls on a day, the text to search. A read touches no file. The file keeps each record as a row, and what changed. |
| D7 | **The rules run in the page too.** `circles-core` and `circles-ops` are compiled to WebAssembly. The page holds the address book, runs the same operations on it as the server and shows a change before it is confirmed. The server's answer replaces the prediction. No rule is written twice. |
| D8 | **Versions.** Every write takes the next version. A write says the version it was based on, and is refused when something it touches has changed since. A change elsewhere does not refuse it. |
| D9 | **A write answers with its patch**, the records it changed, before and after, and the event stream sends the same patch to the other clients. |
| D10 | **An agent may add**: people, organizations, conversations, promises, profile facts and events. Changing, closing or deleting is the owner's. An operation an agent may never call has no MCP tool, and `docs/parity.json` says so. |
| D11 | **Plain days and times.** He is one person in one place: an event has a day and a time with no zone. Today and now come from the server's clock, in one place; `CIRCLES_NOW` fixes them for tests, demos and pictures. |
| D12 | **Search runs over the address book in memory**, on the server and in the page, with the same code. It needs no index in the file. |
| D13 | **`circles check`** works every index and date out again from the records alone, and compares the records with the list of changes. |

## Time budgets

Medians in a release build, on the large sample (ten years: 2 000 people, 500 organizations, 40 000
conversations, 6 000 promises, 300 threads, 5 000 events), held by tests in CI.

| What | Budget |
|---|---|
| Cold start to Today drawn with its people, on an empty address book and on the large sample | 1.5 s |
| A keystroke in Ctrl K, in a filter and in any field of a form | 16 ms |
| Each read on the server | 5 ms (50 ms in a debug build) |
| Search across everything, on the server | 15 ms |
| Logging a conversation with two promises, on the server | 10 ms |
| A write, from the key press to the confirmed result on screen | 100 ms; the change itself is drawn in the next frame |
| Opening the file and answering the first request | 250 ms |
| The whole address book, sent to a window that opens | 50 ms |
| People, a person's conversations, Kept promises, Organizations | only the lines in view are drawn |

A timing test passes when one of three tries is within its budget. On a machine that is busy it uses
the loose bound; `CIRCLES_REQUIRE_TIME_BUDGETS=1`, which CI sets, asks for the strict one. It prints
what it measured.

## The eight words

One word per thing, in the interface, the API, MCP and the command line.

| Word | What it is | What it holds |
|---|---|---|
| Person | Someone he wants to stay close to. | Name. One or more circles. How they met. Best channel, address, city, LinkedIn link. A rhythm of their own, if set. "Keep in mind" notes. A profile: about, experience, education, skills, languages, and personal (birthday, family, interests, good to know). Each role and each study names an organization. |
| Organization | A company, school, association or public body where his people work or studied. | Name, kind, sector, city, size, website, LinkedIn link, address. A "Keep in mind" note, an about text and "good to know" lines. No circle and no rhythm. |
| Circle | People of one kind, with a rhythm. It never ends. | Name, colour (one of eight), "contact every N days" or no rhythm. |
| Conversation | One time they talked. | With whom (one or several people), how (call, in person, message, email), when, what was said, and the thread it is part of, if any. |
| Promise | One thing owed between him and one person, in either direction. | What, who owes it, a date or "when you next talk", the thread it is part of, if any. Open, kept or let go. |
| Thread | One thing he is trying to land that takes several people. | What he is trying to land, the people, what it is about, an organization if it concerns one, an optional rhythm while it is open. It ends landed, not landed or dropped, with one line to remember. No steps, no value and no deadline. |
| Event | A time he is with one or more of his people. | What, with whom, how (in person, call, video), the day and time, and the thread it is part of, if any. |
| Agent | A program that reads and records for him. | Name, what it may do (read and record, or read only), a key shown once, paused or not. |

Never "in play", opportunities, deals or pipeline.

## The rules

A picture cannot show these. They live in `circles-core` with their tests, and every screen and every
door reads them from there.

### When someone is due

| ID | Rule | Issue |
|---|---|---|
| R1 | Next contact is the last conversation plus the person's rhythm. Before a first conversation it counts from the day the person was added. | #5 |
| R2 | The person's own rhythm wins when it is set. Otherwise the shortest among their circles and their open threads. | #5 |
| R3 | A circle with no rhythm never puts anyone on Today. | #5, #8 |
| R4 | An open thread can give its people a rhythm: every week, two weeks or month. When it closes they go back to their circle's. | #5, #18 |
| R5 | "Wait a week" moves the next contact seven days later, counted from today when it is already past. It holds until the next conversation. | #5, #14 |
| R6 | Logging a conversation starts the count again. The form says where the next contact lands before it is saved. | #16, #37 |
| R7 | The ring: the ink arc is the share of the rhythm already gone, a full blue ring is due today, rust is late and grows into a second lap with the delay. No rhythm, no ring. | #5, #34 |

### Events

| ID | Rule | Issue |
|---|---|---|
| R8 | Before its time, an event counts as the next contact. The person leaves "To contact" and shows under "Today you meet" or "Later this week". | #7, #8 |
| R9 | After its time, the line offers "Log how it went" and "It did not happen". An event has no length: it counts as over half an hour after it begins. | #7, #19 |
| R10 | Added by hand, or by an agent he tells to. Nothing reads another calendar and no invitation is sent. | #19 |
| R11 | Birthdays show on Today in the week they fall, and on the calendar. | #7, #8, #10 |

### Promises

| ID | Rule | Issue |
|---|---|---|
| R12 | Without a date, a promise is due "when you next talk": with the person's next contact. It has no day on the calendar. | #6 |
| R13 | The box keeps it. "Let it go" closes it without keeping it. Both move it to the Kept tab. | #6, #17 |
| R14 | In a thread, a promise is an ordinary promise marked as part of it. Closing the thread leaves it open. | #6, #18 |

### Agents

| ID | Rule | Issue |
|---|---|---|
| R15 | What an agent records is saved at once. There is no approval queue. | #12, #21 |
| R16 | It shows on Today under "Recorded by your agents", with Edit and Remove, until it is marked as checked. Editing it counts as checking it. | #12, #21 |
| R17 | A fact an agent adds to a profile carries its name, as in "via OpenBot". | #12, #14 |
| R18 | "Read and record" can add people, organizations, conversations, promises, profile facts and events, and read everything. "Read only" writes nothing. | #13, #27 |
| R19 | An agent reads Today each morning and messages him. The app itself sends nothing. | #21, #28 |

### Organizations

| ID | Rule | Issue |
|---|---|---|
| R20 | Conversations, promises, threads and events belong to a person, never to an organization. | #9 |
| R21 | A role that is still running puts the person under "People you know here". An ended role or a study puts them under "Used to be here". | #9 |
| R22 | Its conversations are the ones with a person while their role there was running. Its promises are the open ones with the people there now. | #9 |
| R23 | Last talked and next contact on its card come from the people there now. It has no rhythm and never shows on Today. | #9 |
| R24 | It can stand empty, added before he knows anyone there. | #15 |
| R25 | A name typed in a role suggests the organizations he has before creating one. Agents go through the same match, ignoring capitals and accents. | #15 |
| R26 | A thread can name one organization, and shows on its card. | #15, #18 |
| R27 | Kinds: company, school, association, public body. | #15 |

### The network

Nobody writes a link down: it follows from the records.

| ID | Rule | Issue |
|---|---|---|
| R31 | Two people are linked when a conversation or an event that took place has both of them, when one is named in how he met the other, or when they share a thread or an organization where both work now. A name in the text of a conversation makes no link. | #111 |
| R32 | A link is strong from three times together on. It is faint when they only share a thread or an organization. | #111 |
| R33 | A person is linked to each organization they have a role or a study at. The link is faint when the role has ended, and for a study. While organizations are shown, two people who only share one are linked through it and no longer to each other. | #111 |
| R34 | The force of each one is worked out in three ways. Links is how many they are linked to. Reach is how few steps they are from everyone else, by harmonic centrality. Bridge is how often they stand on the shortest way between two others, by betweenness centrality. Reach and Bridge go from 0 to 100, which is whoever has the most. | #111 |

### Other

| ID | Rule | Issue |
|---|---|---|
| R28 | Deleting a circle keeps its people. Deleting an organization keeps its people too, and their roles keep its name as plain text. | #15, #20 |
| R29 | The number next to Today is the people to meet plus the people to contact. | #8 |
| R30 | Backup runs every night on the same machine. Export gives everything in one file. | #30 |

## The first version

**In:** people with the profile, organizations, conversations, promises, circles and rhythms, Today,
threads, events and the calendar, search, agents, backup and export, the desktop app with no sign-in.

**Added since:** Network, the picture of who is linked to whom.

**After it, not to build yet:** a link of the network as wide, and a mark as large, as it counts; a phone layout; importing contacts; merging two people or two
organizations; a link from a landed thread to a project elsewhere.

**Out:** tasks he does alone; projects and delivery; a sales pipeline; sending messages; reading
LinkedIn; teams and sharing; reading his calendar, events with none of his people, invitations;
organization charts, deals per organization, parent companies, facts fetched from the web.

**Parked:** a link and notes on a thread, and job applications with no person.

What is in none of these lists is not wanted yet: file an issue in the `design` area and carry on
without it.

## What was not drawn

| What | How it is built | Issue |
|---|---|---|
| Opening an event | The Add an event panel, filled in, with Remove | #44 |
| Editing a thread | The Start a thread panel, filled in | #43 |
| Adding a promise from Promises | A short panel: what, who, which way, a date or "when you next talk" | #42 |
| Several rhythms at once | R2 | #5 |
| Adding or editing an organization | A short side panel: name, kind, sector, city, website and a note. The other facts are edited on the card and in the About tab | #45 |
| An agent records a new organization | Its line on Today says "New organization", with Edit and Remove | #36 |
| The first day | Each empty screen shows one sentence and its Add button | #48 |
| Deleting | A person, an organization, a circle and an agent each ask once, in a dialog like Close the thread | #48 |
| How an agent talks to the app | D1, D4, D10 | #27, #28 |
| A gathering with many people, a list of past events, a phone layout | Not in the first version | |

## Waves

| Wave | What |
|---|---|
| 0 · Ground | The repository, the design and the specification |
| 1 · Rules | `circles-core` |
| 2 · Store and operations | SQLite, who made each change, the registry and every operation |
| 3 · Doors | The HTTP API, the event stream, agents and their keys, MCP, the command line, backups |
| 4 · The app's frame | The page's skeleton and store, the shared parts, the desktop shell |
| 5 · Screens | Every screen, compared with its mocks |
| 6 · Finish | End to end, timing, accessibility, release 0.1.0 |
| After 0.1.0 | Another machine as a client |
