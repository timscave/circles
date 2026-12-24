# The page

`ui/`: React, TypeScript and Vite (D2). The page draws the address book and passes on what a person
does. It never touches the disk or Electron for data (D1), and it works out no date, delay or ring:
those come from `circles-core`.

## Folders

| Path | What it holds |
|---|---|
| `src/main.tsx`, `src/routes.tsx` | the start and the routes |
| `src/styles/` | the colours and the type, the fonts, the base styles |
| `src/frame/` | the sidebar, the keys, the addresses, and what opens over a screen |
| `src/screens/<name>/` | the screens |
| `src/parts/` | the parts every screen is made of |
| `src/gallery/` | every part in its states, in development only |
| `src/test/` | the helpers of the tests |
| `scripts/` | the colour check, and the test of the built page |

The routes are in the hash and the paths of the files are relative, so one build works from the
server and under `circles://`.

## Colours and type

`src/styles/tokens.css` is the one file that names a colour: the lint fails on a colour anywhere
else in `src/`. `tokens.test.ts` holds the contrast of every pair of colours used for text at 4.5
or more. A pair that is new in a style is added to its table.

The initials of a person are held at 3: they are a picture, and the name is always beside them in
words. So a screen never shows initials alone without giving the name to a screen reader.

IBM Plex Sans and Mono are in the bundle, in 400, 500 and 600, with the letters of `latin` and
`latin-ext`. A name in another alphabet is drawn in the system's font.

## The frame

`Frame` is around every screen: the sidebar, the keys, and the place of the screen. It reads the count
beside Today and the circles from `FrameContext`, which the store fills. `routes.tsx` loads a screen
when it is opened, except Today, which is in the first file. Links to a screen or a page are made with
`frame/addresses.ts`.

| Address | Screen |
|---|---|
| `/` | Today |
| `/calendar`, `/promises` | Calendar, Promises |
| `/threads`, `/threads/:id` | Threads, a thread |
| `/people`, `/people?circle=:id`, `/people/:id` | People, those of one circle, a person |
| `/organizations`, `/organizations/:id` | Organizations, an organization |
| `/settings/circles`, `/settings/agents`, `/settings/data` | Settings |

**Over a screen.** The search and the four forms are in the address of the screen under them, as
`?over=search`, `log`, `person`, `event` or `thread`. So each opens over any screen, Back closes it, and
the screen keeps its own part of the address. `useOver` opens and closes them, and
`<LinkButton {...linkTo("person")}>` is a button that opens one. Their components are in `frame/over/`.

**A screen that fails** is replaced by a sentence and a button to load it again. The sidebar and the
keys go on working. A form that fails does the same to the screen under it.

**Scrolling.** The page scrolls, not a part of it. A new screen starts at its top, Back returns to where
it was, and what opens over a screen leaves it where it is.

### The keys

| Key | What it does | Where it is |
|---|---|---|
| Ctrl K | Search | `Frame` |
| N | Log a conversation, from any screen. In a field it is a letter | `Frame` |
| Alt 1 to 6 | Today, Calendar, Promises, Threads, People, Organizations | `Frame` |
| Up, Down | Into the list of the screen, then through it | `Frame`, then the lists |
| Enter | Opens the line | the lists |
| Esc | Closes the panel, the box or the dialog | `Modal` |
| Tab, Ctrl Enter | Through a form, and save it | `Form` |

What has the focus is asked first. Under an open panel no key of the frame works, so nothing that was
typed is lost.

## The parts

A part takes plain props and calls back. It fetches nothing and knows no store, so the same one works
in a screen, in a test and in the gallery. A date, a delay and a ring come in as they are shown: words
from the formatter, and a `RingState` from the rules.

- **Lists.** A `Line` stands in a `List`, or in a `VirtualList` when there can be many: that one draws
  the lines in view, measures them, and keeps what is read in place. A `LineLink` in the line makes all
  of it lead somewhere. Up, Down, Home and End walk the lines, Enter opens one, and Tab goes through the
  box and the buttons of one line and then past the list. The buttons show under the pointer and while
  the focus is in the line. `roving.ts` holds the keys of both lists.
- **Forms.** `SidePanel` and `Dialog` stand on the browser's own `<dialog>`: the rest of the page
  cannot be used, Tab stays inside, Esc closes, and the focus goes back to where it was. Ctrl Enter
  sends the form and Enter in a field does not. The focus starts in the field with `autoFocus`, else in
  the first one, else on Cancel.
- **Fields that suggest.** `SuggestField` and `TokensField` show the `options` they are given for the
  typed text: whoever draws them does the search. `onNew` adds the last line, for an unknown name.
- **Days and times** are the plain ones of the API, `2026-12-24` and `15:00`. A field reads as its
  `text`, from the rules, until it has the focus.

`parts.timing.test.tsx` holds the 16 ms of a keystroke. Timing tests run after the others and one at a
time. `npx vitest run --project timing --reporter=default` prints what they measured.

## The gallery

`npm run dev`, then `#/gallery`. A part is not done until each of its states is there. A build for
use leaves the gallery out, and `scripts/bundle.test.mjs` holds that. The same test holds that the
page asks for nothing outside its own origin.

## Commands in `ui/`

| Command | What it does |
|---|---|
| `npm run dev` | The page, drawn again as you save |
| `npm run build` | The page for use, in `dist/` |
| `npm run lint` | Biome and the colour check |
| `npm run format` | Biome, writing what it can fix |
| `npm run typecheck`, `npm test` | TypeScript, Vitest |
