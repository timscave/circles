import type { AddressBook } from "./app";

/** Something the page can show: a screen, a tab, a panel, a dialog or a form in place. */
export interface Place {
  readonly at: string;
  /** What is pressed there, one after the other, to open what has no address. */
  readonly press?: readonly string[];
  /** What is typed then, where the focus is. */
  readonly type?: string;
}

const LEA = "/people/9";
const PAUL = "/people/14";
const NORA = "/people/11";
const TOM = "/people/10";
const CONCERT = "/threads/16";
const BAKERY = "/organizations/6";
const PRESS = "/organizations/7";

const SCREENS: readonly Place[] = [
  { at: "/" },
  { at: "/calendar" },
  { at: "/promises" },
  { at: "/promises?tab=kept" },
  { at: "/threads" },
  { at: "/threads?tab=closed" },
  { at: "/people" },
  { at: "/organizations" },
  { at: "/network" },
  { at: "/settings/circles" },
  { at: "/settings/circles", press: ["Add a circle"] },
  { at: "/settings/agents" },
  { at: "/settings/agents", press: ["Add an agent"] },
  { at: "/settings/data" },
  // What was opened for something that is gone.
  { at: "/people/999" },
  { at: "/threads/999" },
  { at: "/organizations/999" },
  { at: "/?over=promise&over.edit=999" },
];

const OVER: readonly Place[] = [
  { at: "/?over=search" },
  { at: "/?over=search", type: "nobody at all" },
  { at: "/?over=log" },
  { at: "/?over=log", press: ["+ A promise", "+ Something to keep"] },
  { at: "/?over=person" },
  { at: "/?over=event" },
  { at: "/?over=thread" },
  { at: "/?over=thread", press: ["+ An organization", "+ A rhythm while it is open"] },
  { at: "/?over=promise" },
  { at: "/?over=organization" },
];

/** What the known address book of `mock/known.ts` holds beside them. */
const KNOWN: readonly Place[] = [
  { at: "/calendar", press: ["Month"] },
  { at: "/calendar", press: ["Week"] },
  { at: "/calendar", press: ["List"] },
  { at: "/people?filter=nobody" },
  { at: "/people?circle=1" },
  { at: "/people?circle=1", press: ["Change the rhythm"] },
  { at: LEA },
  { at: LEA, press: ["Edit Lea Petit"] },
  { at: LEA, press: ["Edit Lea Petit", "Delete Lea Petit"] },
  { at: LEA, press: ["Change the rhythm"] },
  { at: LEA, press: ["Add something to keep in mind"] },
  { at: LEA, press: ["Never call before noon: she bakes at night."] },
  // Nobody has talked with him, and an agent added her.
  { at: TOM },
  { at: "/people/32" },
  { at: `${PAUL}?tab=about` },
  { at: `${PAUL}?tab=about`, press: ["Add the text about them"] },
  { at: `${PAUL}?tab=about`, press: ["Add a role"] },
  { at: `${PAUL}?tab=about`, press: ["Music teacher"] },
  { at: `${NORA}?tab=about` },
  { at: `${NORA}?tab=about`, press: ["Add a study, a skill or a language"] },
  { at: `${NORA}?tab=about`, press: ["Dutch and German"] },
  { at: `${NORA}?tab=about`, press: ["Add something personal"] },
  { at: `${NORA}?tab=about`, press: ["24 December 1984"] },
  { at: CONCERT },
  { at: CONCERT, press: ["Close the thread"] },
  { at: "/threads/17" },
  { at: "/organizations?filter=nowhere" },
  { at: BAKERY },
  { at: PRESS },
  { at: PRESS, press: ["Edit details"] },
  { at: PRESS, press: ["They print the programme every spring."] },
  { at: `${PRESS}?tab=conversations` },
  { at: `${PRESS}?tab=about` },
  { at: `${PRESS}?tab=about`, press: ["Add something good to know"] },
  { at: `${PRESS}?tab=about`, press: ["Paul decides, Ivo signs."] },
  { at: `${PRESS}?over=organization&over.edit=7` },
  { at: `${PRESS}?over=organization&over.edit=7`, press: ["Delete"] },
  { at: "/organizations/8" },
  { at: "/network?force=reach" },
  { at: "/network?organizations=yes&alone=yes&force=bridge" },
  { at: "/network?organizations=yes&chosen=p11" },
  { at: "/network?organizations=yes&chosen=o7&force=links" },
  // Linked to nobody, and the picture with nobody in it.
  { at: "/network?chosen=p12" },
  { at: "/network?hide=1,2,3,4,none" },
  { at: "/settings/circles", press: ["Edit Work"] },
  { at: "/settings/circles", press: ["Edit Work", "Delete the circle"] },
  { at: "/settings/agents", press: ["Remove Notes"] },
  { at: "/?over=search", type: "a" },
  { at: `${LEA}?over=log&over.with=9` },
  { at: "/?over=log&over.edit=24" },
  { at: "/?over=log&over.event=26" },
  { at: "/?over=event&over.edit=26" },
  { at: "/?over=event&over.edit=27" },
  { at: "/?over=person&over.name=Lea" },
  { at: `${CONCERT}?over=thread&over.edit=16` },
  { at: "/promises?over=promise&over.edit=22" },
];

/** Every place there is, on the address book it is to be seen with. A new one is added here. */
export const PLACES: Readonly<Record<Exclude<AddressBook, "large">, readonly Place[]>> = {
  known: [...SCREENS, ...OVER, ...KNOWN],
  empty: [...SCREENS, ...OVER],
};

export const nameOf = ({ at, press = [], type }: Place): string =>
  [at, ...press, ...(type ? [`“${type}”`] : [])].join(" › ");
