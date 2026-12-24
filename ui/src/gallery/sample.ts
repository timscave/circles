import type { FrameCircle } from "../frame/FrameData";
import type { CircleColour } from "../parts/colours";
import type { RingState } from "../parts/Ring";
import type { CircleOption, PersonOption } from "../parts/TokensField";

export interface SamplePerson extends PersonOption {
  readonly initials: string;
  readonly detail: string;
  readonly ring: RingState | null;
  /** The days left, in words. */
  readonly next: string;
}

const person = (
  id: number,
  name: string,
  detail: string,
  colour: CircleColour | null,
  ring: RingState | null,
  next: string,
): SamplePerson => {
  const initials = name.replace(/(\p{L})\p{L}* ?/gu, "$1");
  return { id, name, initials, detail, colour, ring, next };
};

/** Made up, like every name in the tests. */
export const PEOPLE: readonly SamplePerson[] = [
  person(1, "Lea Petit", "Baker, Corner Bakery", "blue", { state: "ahead", share: 0.93 }, "in 2 d"),
  person(2, "Tom Weiss", "Luthier", "teal", { state: "late", share: 0.1 }, "3 d late"),
  person(
    3,
    "Nora Blum",
    "Head of Music, Hill School",
    "ochre",
    { state: "today", share: 1 },
    "today",
  ),
  person(4, "Ada Marsh", "Gardener", "violet", { state: "ahead", share: 0.4 }, "in 18 d"),
  person(5, "Ivo Lund", "Printer, North Press", "rust", { state: "ahead", share: 0 }, "in 60 d"),
  person(6, "Mina Roth", "", "green", null, ""),
  person(
    7,
    "Paul Stern",
    "Editor, North Press",
    "rose",
    { state: "late", share: 0.7 },
    "21 d late",
  ),
  person(8, "Jan Vos", "Carpenter", "slate", { state: "ahead", share: 0.65 }, "in 10 d"),
];

export const CIRCLES: readonly (CircleOption & FrameCircle)[] = [
  { id: 1, name: "Work", colour: "blue", short: "30 days" },
  { id: 2, name: "Workshop", colour: "teal", short: "42 days" },
  { id: 3, name: "Music", colour: "ochre", short: "1 day" },
  { id: 4, name: "Garden", colour: "violet", short: "no rhythm" },
];

export const ORGANIZATIONS = [
  { id: 1, name: "Corner Bakery", initials: "CB", detail: "Bakery · Ghent · 3 people" },
  { id: 2, name: "Corner Books", initials: "CB", detail: "Bookshop · Bruges · 1 person" },
  { id: 3, name: "Hill School", initials: "HS", detail: "School · Ghent · 2 people" },
];

/** Those whose name holds what was typed. */
export const fitting = <One extends { readonly name: string }>(
  all: readonly One[],
  typed: string,
) => all.filter(({ name }) => name.toLowerCase().includes(typed.trim().toLowerCase()));

/** As many people as ten years bring. */
export const MANY: readonly SamplePerson[] = Array.from({ length: 2000 }, (_, at) => {
  const one = PEOPLE[at % PEOPLE.length] as SamplePerson;
  return { ...one, id: at, name: `${one.name} ${at}` };
});
