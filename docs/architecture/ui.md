# The page

`ui/`: React, TypeScript and Vite (D2). The page draws the address book and passes on what a person
does. It never touches the disk or Electron for data (D1), and it works out no date, delay or ring:
those come from `circles-core`, which runs in the page as WebAssembly.

## Folders

| Path | What it holds |
|---|---|
| `src/main.tsx`, `src/App.tsx`, `src/routes.tsx` | the start and the routes |
| `src/store/` | the address book in the page: reading it, changing it, following the server |
| `src/api/generated.ts` | the types of the operations, made from `docs/openapi.json` |
| `src/styles/` | the colours and the type, the fonts, the base styles |
| `src/frame/` | the sidebar, the keys, the addresses, and what opens over a screen |
| `src/screens/<name>/` | the screens |
| `src/lines/` | what the lines of several screens share: a conversation, a promise, the days left |
| `src/fields/` | the fields of the forms that ask the store: people, a thread, an organization, a promise |
| `src/parts/` | the parts every screen is made of |
| `src/profile/` | the texts of a profile, of a person or of an organization |
| `src/gallery/` | every part in its states, in development only |
| `src/mock/` | a server in memory, for the mock mode and the tests |
| `src/test/` | the helpers of the tests |
| `browser/` | the tests that need a browser: every place, the keys, the focus |
| `scripts/` | the build of the rules, the types, the way to `circles serve`, the colour check, and the test of the built page |
| `wasm/` | the rules, built from `crates/circles-wasm`. Not in git |

The routes are in the hash and the paths of the files are relative, so one build works from the
server and under `circles://`.

## A screen and the address book

A screen takes everything from `src/store/index.ts`:

```tsx
const { data, problem } = useRead("get_person", { person: id });
const run = useWrite();
const { result } = usePreview("log_conversation", people.length > 0 ? input : undefined);
```

| Hook | What it gives |
|---|---|
| `useRead(name, input)` | The answer, at once: `data`, or a `problem` that says why there is none. There is no waiting state |
| `useWrite()` | `run(name, input, options)`. It is shown in the same frame, and the notice says it |
| `usePreview(name, input)` | What a write would do: `result.next_contacts` has the next contact of each person and the `rhythm` it follows. Nothing without an input |
| `useAsk()` | `ask(name, input)`, once, for what a form starts from |
| `useOpened()` | What had been seen when a form was opened |
| `useToday()`, `useDay(day, time)` | The first value of a field for a day, and a picked day in words |
| `useConnection()` | Whether the server is there, and how many writes wait for it |

The names, the inputs and the answers are typed by `src/api/generated.ts`. What looks after the file, under
`/v1/admin/`, only the server knows: `useFile()` asks it for the copies and makes one, and `EXPORT` is the
address of the export.

- **An answer is the same object until it is another one**, so what did not change is not drawn again
  and an answer can be given to `memo` or an effect.
- **A form** gives `basedOn: useOpened()` to its write, which is refused when somebody else changed what
  it is about. It gives `quiet: true` when it shows the `problem` itself, and stays open. Without a
  `problem` it closes at once.
- **`run(…).answer`** is a promise of the server's word. Only what the server alone knows needs it: the
  `key` of a new agent.
- **A new record** has a number below zero until the server has numbered it, in `result.record`. It can
  be opened, linked and written about at once, and the old number goes on meaning it while the page is
  open. An address made with it does not outlive the page.

## The store

`crates/circles-wasm` holds one address book: what the server confirmed, with the writes that wait on
top. `Store` carries what comes and goes between it, the server and the screens.

1. `Opening` loads the rules and the snapshot side by side. The frame is drawn before they are there.
2. `Store` follows the stream from the snapshot's `at`. A change is taken in once and in order.
3. A write is planned by the rules, shown, and sent. Writes go one after the other, each with an
   idempotency key. The answer confirms it. A refusal takes it back and says why in the notice.
4. While a write has no answer, the changes that come are kept and not shown: one of them may be that
   write. The answer lets them in, all together.
5. A lost connection sends the write again with the same key, and opens the stream again where it was.
   After two seconds the notice says that it is not saved yet.
6. After a `restart` the snapshot is loaded again. The page goes on showing what it had, and the writes
   that wait are put on top of the new one.

`server_unreachable`, which the shell answers in a server's place, is a lost connection.

**Leaving.** While a write waits, the page asks not to be closed or loaded again (`beforeunload`). What
happens then is up to who hosts it: a browser asks, and the shell waits a moment first
([desktop.md](desktop.md#closing)).

**A new entry of a profile** has a number of the page from 1 000 000 000 up, as a new record has one
below zero. The server gives neither, so an edit of something new never reaches what an agent added at
the same time: it is sent with the number the server gave, or refused when the entry was.

**The clock** is the computer's own, or the one in the snapshot for a server whose clock stands still.
Each minute, and when the window comes back after a sleep, everything is asked again for the new
moment. So the day changes at midnight, and an event is over when its time has passed.

`store.property.test.ts` holds that after any writes, answers, refusals, lost connections, changes of
others and restarts the page has what the server has, and shows that with the waiting writes on top.
`CIRCLES_RUNS=5000 npx vitest run property` plays longer. `store.timing.test.tsx` holds the time budgets on
2 000 people and 40 000 conversations.

## The mock mode and the tests of a screen

`npm run dev:mock` is the page with a server in memory: the same store and the same rules, on a made
up address book. `/` is a first year of one, `/?large` ten years, `/?new` one with nothing in it, and
`/?known` the one of the tests, of which the pictures of the README are. A reload starts it again.

A test of a screen has one way to start:

```tsx
const { user, store, server, address } = await openApp("/people");
```

`openApp` of `src/test/app.tsx` draws the whole app at an address, on the known address book of
`src/mock/known.ts`: eight people with something in every list, always on Tuesday 22 December 2026 at
14:30. `openApp("/", { book: "empty" })` is the first day. `drawOn(<Part />)` draws one component on the
same address book, without the frame. `server.elsewhere({ name, input })` inside `act` writes as another
window would. Add to `known.ts` what a screen needs and no line shows yet; the names in it are made up.

## Colours and type

`src/styles/tokens.css` is the one file that names a colour: the lint fails on a colour anywhere
else in `src/`. `tokens.test.ts` holds the contrast of every pair of colours used for text at 4.5
or more. A pair that is new in a style is added to its table.

The letters of the initials are the colour of the circle with a little ink in it, which brings them to 4.5
on their tint too. The colour itself, in a ring or a square, needs 3. A screen never shows initials alone
without giving the name to a screen reader.

IBM Plex Sans and Mono are in the bundle, in 400, 500 and 600, with the letters of `latin` and
`latin-ext`. A name in another alphabet is drawn in the system's font.

## The frame

`Frame` is around every screen: the sidebar, the keys, and the place of the screen. It reads the count
beside Today, the circles and the notice from `FrameContext`, which `useFrameData` fills from the store. `routes.tsx` loads a screen
when it is opened, except Today, which is in the first file. Links to a screen or a page are made with
`frame/addresses.ts`.

| Address | Screen |
|---|---|
| `/` | Today |
| `/calendar`, `/promises` | Calendar, Promises |
| `/threads`, `/threads/:id` | Threads, a thread |
| `/people`, `/people?circle=:id`, `/people/:id`, `/people/:id?tab=about` | People, those of one circle, a person, their profile |
| `/organizations`, `/organizations/:id` | Organizations, an organization |
| `/network`, `/network?organizations=yes&force=bridge&chosen=p12` | Network, with what is shown and who is chosen |
| `/settings/circles`, `/settings/agents`, `/settings/data` | Settings |

**Over a screen.** The search and the forms are in the address of the screen under them, as
`?over=search`, `log`, `person`, `event`, `thread`, `promise` or `organization`. So each opens over any
screen, Back closes it, and the screen keeps its own part of the address. What a form starts from is there
too, as `over.with=12` or `over.edit=40` for the record it changes: the `About` of `useOver.ts`.
`<LinkButton {...linkTo("log", { with: [12] })}>` is a button that opens one, and `open(name, about)` does it
from a key. Their components are in `frame/over/`. N on the page of a person or a thread starts from them.
A form that is opened about something else starts again.

**A tab of a screen** is in the address too, as `/threads?tab=closed`, so Back from a page returns to it.
Changing the tab replaces the address: Back leaves the screen and does not walk the tabs.

**The calendar** shows the days, the words and the places that `get_calendar` gives. The view he used
last is in the page's own storage, as `circles.calendar.view`, and the day it shows is in the address, as
`/calendar?on=2026-12-24`. A day is one stop of the grid: the arrows go from day to day, Enter adds an
event on it, and Tab goes through what it holds. In a week `slots` says how far down the hours each event
stands, and which of them share the width.

**Before the address book is there** the frame is drawn and the place of the screen is empty, with no
spinner. When Circles does not answer for a second and a half, or the address book cannot be opened, a
sentence says so, with Try again.

**The first day.** A screen with nothing in it shows one sentence and the button that adds the first
one, in `EmptyState`. The forms of a promise, an event and a thread ask with whom, so while there is
nobody the button of their screens is Add a person (`PeopleFirst`). `firstDay.test.tsx` opens every
screen, tab and panel on an empty address book, and goes from there to a first conversation.

**Deleting** a person, an organization, a circle or an agent asks once, in a `Dialog`: "Delete …?", what
goes, then what stays when something does.

**What a screen keeps.** `useKept` holds texts in the address of the screen: the filter and the order of
People and of Organizations, and what Network shows. Back from a page then comes to the list as he left it. A letter is drawn at
once and the address follows it, so the next change starts from what is shown.

**A screen that fails** is replaced by a sentence and a button to load it again. The sidebar and the
keys go on working. A form that fails does the same to the screen under it.

**Scrolling.** The page scrolls, not a part of it. A new screen starts at its top, Back returns to where
it was, and what opens over a screen leaves it where it is.

### The keys

| Key | What it does | Where it is |
|---|---|---|
| Ctrl K | Search | `Frame` |
| N | Log a conversation, from any screen. In a field it is a letter | `Frame` |
| Alt 1 to 7 | Today, Calendar, Promises, Threads, People, Organizations, Network | `Frame` |
| Up, Down | Into the list of the screen, then through it | `Frame`, then the lists |
| Enter | Opens the line | the lists |
| Esc | Closes the panel, the box or the dialog | `Modal` |
| / | Find a person in the network | `Network` |
| + - 0 | Nearer, farther, all of it | `Network` |
| The arrows, Enter | In the picture: from mark to mark, and to the page of the one that is chosen | `network/Picture` |
| Tab, Ctrl Enter | Through a form, and save it | `Form` |

What has the focus is asked first. Under an open panel no key of the frame works, so nothing that was
typed is lost.

### The focus, the names and the motion

**The focus is never lost.** The browser gives it back when a dialog closes, `useInPlace` when a form in
place does, and the lists when a line goes away. For the rest there is `useFocusKept` in `frame/focus.ts`:
when what has the focus goes away, what took its place has it, else what is near it in the same part of
the page, else the title of the screen. A new part does nothing for this.

**A control says what it does, and to what.** Where a button stands once to a line, its name for a screen
reader begins with its words and ends with the line: "Wait a week: Tom Weiss". In a panel or a dialog,
which has a name, "Delete" is enough. `Frame` keeps a `status` that is always there for the notices, since
one that comes together with its words may not be read out.

**Nothing moves** but the picture of the network, and that not for someone who asked for less motion. There is no transition, no animation and no smooth scrolling. One that is added goes
under `@media (prefers-reduced-motion: no-preference)`, and the test of it in `browser/keys.test.ts` changes.

`src/test/places.ts` lists every screen, tab, panel, dialog and form in place, on the known and on the empty
address book. **Add yours there.** Each is looked at by axe and by the checks of `src/test/findings.ts`: without a
browser in `npm test`, and in Chromium in `npm run test:browser`, for the contrast and the order of Tab too.
The other files of `browser/` hold the keys on every screen, and where the focus goes when something opens,
closes, saves or deletes. CI runs them. They take the Chrome or Chromium of the machine, or the one
`CIRCLES_CHROMIUM` names, and open no window.

## The parts

A part takes plain props and calls back. It fetches nothing and knows no store, so the same one works
in a screen, in a test and in the gallery. A date, a delay and a ring come in as they are shown: words
from the formatter, and a `RingState` from the rules.

- **Lists.** A `Line` stands in a `List`, or in a `VirtualList` when there can be many: that one
  draws the lines in view, measures them, and keeps what is read in place. A `LineLink` in the line
  makes all of it lead somewhere. Up, Down, Home and End walk the lines, Enter opens one, and Tab
  goes through the box and the buttons of one line and then past the list. With `columns` a `List`
  is a grid, which Left and Right walk too, and Tab comes first to the line that is `aria-current`.
  The buttons show under the pointer and while the focus is in the line. `roving.ts` holds the keys
  of both lists. When the line with the focus goes away, as a promise that was kept does, the one that
  takes its place has the focus.
- **Forms.** `SidePanel` and `Dialog` stand on the browser's own `<dialog>`: the rest of the page
  cannot be used, Tab stays inside, Esc closes, and the focus goes back to where it was. Ctrl Enter
  sends the form and Enter in a field does not. The focus starts in the field with `autoFocus`, else in
  the first one, else on Cancel. A `FormPart` that a button opens takes the focus in the same way.
- **The link of a line.** `LineLink` with the address of a page is not drawn again when the address of the
  screen changes, as it does at each letter of a filter. `Link` is, and a list has many.
- **Fields that suggest.** `SuggestField` and `TokensField` show the `options` they are given for the
  typed text: whoever draws them does the search. `onNew` adds the last line, for an unknown name.
- **Fields of the address book.** A form does not search by itself: `PeopleOf`, `ThreadOf` and
  `OrganizationOf` of `src/fields/` do, and they offer to make what is not there. `PromiseFields` is the
  part "A promise", `NextNote` says where the next contact lands, and `RemoveButton` asks by a second press.
- **A page with a card** is a `CardPage`: the breadcrumb and the buttons on top, the `Card` on the left,
  and beside it tabs and sections, in a `Stack` and in `Columns`.
- **Editing in place.** `useInPlace` says whether something is a form now, and gives the focus back to
  what opened it. `useOneInPlace` is for the entries of a section. `InPlaceForm` is that form: Ctrl Enter saves it and Esc closes it. `CardForm` is the
  same for a whole card.
- **Links that leave the app** are an `OutsideLink` or an `OutsideButton`, with an address the rules made.
  The shell opens it in the system's own program.
- **Days and times** are the plain ones of the API, `2026-12-24` and `15:00`. A field reads as its
  `text`, from the rules, until it has the focus.

## The screens

A screen asks the store with `useRead`, and gets the answer at once. A new answer keeps the parts of the
one before that did not change (`shared` in `store/Answers.ts`), so a part of a screen in `memo`, and a
line of a `VirtualList`, is drawn again only when it is another one.

### Today

`screens/today/` draws `get_today`, and is in the first file of the page. Who is to be contacted comes
50 at a time, the most late first, with a button for more, and only the lines in view are drawn. A part
with nothing in it is not there. With nobody to meet or to contact, one sentence says so. The side
column stays in view, and scrolls by itself when it is taller than the window.

What an agent recorded is edited where it belongs: a conversation, an event and a promise in their
form, a person and an organization on their page. "Mark all as checked" checks what is on the screen,
and not what an agent records at that moment. "Remove" asks for a second press.

### Promises

`screens/promises/` draws `list_promises` twice, once for each side. The tab is in the address, as
`/promises?tab=kept`, so Back from a person comes to the same one. The open ones all come at once. The
closed ones pile up over the years: they come 50 at a time on each side. Only the lines in view are
drawn.

"Change the date" opens the panel of the promise with the focus on the day (`about.on`), because the
same place offers "when you next talk". The box of a kept promise opens it again. The box of one that
was let go keeps it, so that line has "Open it again" under the pointer.

### A person

`src/screens/people/PersonPage.tsx`: the card, and the tabs Between you and About. The rhythm is changed on the
card, and the form says where the next contact lands before it is saved. `ConversationList` reads 50
conversations at a time, for the lines in view only.

**About** (`AboutTab.tsx`) is the profile. Every entry of it is a button that becomes its form, one in a
section at a time, and Add opens a form that first asks what it adds. What an agent added carries its
name. `AboutText`, `FactForm` and `factRow` are in `src/profile/`, since an organization has such lines too.
`MonthField` takes a year with or without its month, as a role began.

**Edit** (`EditCard.tsx`) turns the card into fields. Save sends only what changed: first `edit_person`,
then `set_rhythm` when the rhythm is another one. It asks the rules about the rhythm beforehand, so
nothing is saved by halves. Delete asks in a dialog, which says what goes and what stays in the words
`delete_person` answers to a preview.

## Organizations

`src/screens/organizations/`: the list, and the page with its card and three tabs. The tab is in the
address, as `?tab=conversations` or `?tab=about`.

- `frame/over/AddOrganization.tsx` adds one and edits one: name, kind, sector, city, website and a note.
  The note is the first thing to keep in mind. The size, LinkedIn and the address are changed on the card,
  the rest in the tabs, each where it stands.
- While he knows nobody there, the card says why it is here: `why_here`, where the rules made the names of
  his people into parts that lead to them. `profile/NamedText.tsx` draws such a text.
- `frame/over/DeleteOrganization.tsx` says what goes and what stays before it deletes one.

## Network

`src/screens/network/` draws who is linked to whom (R31 to R34). `get_network` gives the marks and the links,
`list_forces` the force of each, and `list_links` why one person is linked to each of the others.

- `net.ts` makes what is shown out of the answer and of what he asked for. All of that is in the address:
  `hide` has the circles that are left out, then `organizations`, `alone`, `force` and `chosen`, as `p12` for
  a person and `o4` for an organization. The one that is chosen is drawn whatever is left out.
- `Show.tsx` says who is in the picture, and is its legend. `Forces.tsx` puts the force of each in its mark,
  darker for more, and names the five with the most. `Find.tsx` finds one and leaves nobody out. `Chosen.tsx`
  is the card of the one that is chosen, with everyone they are linked to, so all that the picture says can
  be read without it.
- `Picture.tsx` is the one component that knows of `draw/`, which knows nothing of React nor of the store.

`draw/` comes from the Graph view of Anydag. `sim.ts` works out where each mark stands: links pull, marks push
each other away, and two that are too near for their names part. It has no clock and no chance, so the same
network always gives the same picture. `host.ts` paces it, in a worker. `gl.ts` draws the marks and the links
with WebGL 2 and `labels.ts` the names on a canvas over them. `scene.ts` holds them together with the camera
and the pointer. At rest nothing runs, and the element says `data-picture="rest"`, which a test can wait for.

A network that changes keeps everyone in place, and who is new starts beside those they are linked to. Where
everyone stood is kept while the app runs. All links have one width and all marks one size.

jsdom draws nothing, so there the page says that the machine cannot draw the picture, as it does on one without
WebGL 2. `browser/network.test.ts` holds what is done in it.

## Time

The budgets are in [`docs/plan.md`](../plan.md). The tests that hold them are `*.timing.test.tsx`, on the
large sample of ten years. They run after the others and one at a time, and CI holds them strictly.
`npx vitest run --project timing --reporter=default` prints what they measured.

| What | Held at | Test |
|---|---|---|
| A key in the search | 16 ms | `frame/over/Search` |
| A key in every field of every form that opens over a screen, and of the card of a person | 16 ms | `frame/over/Over` |
| A key in the filter of People and of Organizations | 16 ms | `screens/people/People`, `screens/organizations/Organizations` |
| Every screen, page and settings tab, opened from the longest list | 100 ms | `routes` |
| A write, drawn while any of them is open | 16 ms | `routes` |
| A frame of scrolling through 2 000 people, and through 4 000 conversations | 16 ms | `screens/people/People`, `PersonPage` |
| The Kept tab opened, and 50 older ones | 100 ms | `screens/promises/Promises` |
| A promise kept on Today | 16 ms | `screens/today/Today` |
| Each read a screen makes, and loading the address book | 16 to 50 ms, 300 ms | `store/store` |
| The parts, in the gallery's sample | 16 ms | `parts/parts` |

The plan has no budget for opening a screen. It is held at 100 ms, under which it is felt as at once: a
whole screen is made and laid out, which does not fit in a frame.

`routes.timing.test.tsx` goes over the table of the routes and `Over.timing.test.tsx` over the forms, so
a new screen or form is held without a test of its own. A path with an `:id` needs a line that says which
one to open. A screen with a filter holds it with `filterWithinBudget`.

### In a browser

jsdom has no layout and no paint. `npm run measure --prefix desktop` builds the page for use with the
mock mode in it, opens it on ten years in a headless Chromium of 1280 by 800, and presses real keys and
buttons. "Work" is the processor time of the page's thread until it rests: scripts, styles, layout and
paint. "Painted" is from the event until the page has painted, with the wait for the next refresh of the
screen. CI does not run it. A processor that is hot or shared makes every number two or three times as
large, so look at the load it prints, and compare two versions only by running them in turn.

On a laptop with 8 threads, at a load of 1, medians, and what one in ten is over:

| What | Work | One in ten over | Painted after |
|---|---|---|---|
| A key that changes nothing | 0.8 ms | 1.0 ms | 0.8 ms |
| A letter in the search | 8.7 ms | 13.6 ms | 8.3 ms |
| A letter in the filter of People | 13.5 ms | 33.4 ms | 10.8 ms |
| 240 pixels of scrolling through People, over two frames | 12.5 ms | 14.1 ms | 20 ms |
| Opening a person | 27 ms | 29 ms | 25 ms |
| A switch to Settings, Threads, Calendar | 14, 19, 24 ms | 14, 20, 26 ms | 17, 23, 20 ms |
| A switch to Organizations, Today, Promises, People | 28, 32, 34, 37 ms | 30, 49, 38, 39 ms | 28, 32, 42, 35 ms |

The slow letters of the filter are the first two of a name. They leave other people, so nearly every line
in view is made and laid out anew, and that takes two frames. The later ones keep most of the lines.

## The gallery

`npm run dev`, then `#/gallery`. A part is not done until each of its states is there. A build for
use leaves the gallery and the mock mode out, and `scripts/bundle.test.mjs` holds that. The same test holds that the
page asks for nothing outside its own origin.

## Commands in `ui/`

| Command | What it does |
|---|---|
| `npm run dev` | The page, drawn again as you save, on the `circles serve` that runs. `CIRCLES_DATA_DIR` names another folder than `~/.local/share/circles` |
| `npm run dev:mock` | The page with no server |
| `npm run build` | The page for use, in `dist/` |
| `npm run lint` | Biome, the colour check, and that the types are up to date |
| `npm run types` | The types, from `docs/openapi.json` |
| `npm run format` | Biome, writing what it can fix |
| `npm run typecheck`, `npm test` | TypeScript, Vitest |
| `npm run test:browser` | Every place in Chromium: contrast, names, keys and focus |

The scripts that need the rules build them first, when they are older than their sources. It takes
cargo and about a minute.
