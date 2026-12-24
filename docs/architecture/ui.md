# The page

`ui/`: React, TypeScript and Vite (D2). The page draws the address book and passes on what a person
does. It never touches the disk or Electron for data (D1), and it works out no date, delay or ring:
those come from `circles-core`.

## Folders

| Path | What it holds |
|---|---|
| `src/main.tsx`, `src/routes.tsx` | the start and the routes |
| `src/styles/` | the colours and the type, the fonts, the base styles |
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
