import type { Writes } from "../api/generated";
import type { StandIn } from "./StandIn";

/** The moment the known address book is shown for: a Tuesday. */
export const NOW = "2026-12-22T14:30";

type Step = {
  [Name in keyof Writes]: {
    /** The day it was done on, when it is a later one than the step before. */
    readonly on?: string;
    readonly by?: "agent";
    readonly name: Name;
    readonly input: Writes[Name];
  };
}[keyof Writes];

/**
 * A small address book, for the tests of the screens: eight people, made up like every name in the
 * tests, with something in every list. It is made by the writes a person would do, in their order.
 */
const STEPS: readonly Step[] = [
  { on: "2026-09-01", name: "add_circle", input: { name: "Work", colour: "blue", every: 30 } },
  { name: "add_circle", input: { name: "Workshop", colour: "teal", every: 42 } },
  { name: "add_circle", input: { name: "Music", colour: "ochre", every: 14 } },
  { name: "add_circle", input: { name: "Garden", colour: "violet" } },
  { name: "add_agent", input: { name: "Notes", may: "read_and_record" } },
  { name: "add_organization", input: { name: "Corner Bakery", sector: "Bakery", city: "Ghent" } },
  {
    name: "add_organization",
    input: {
      name: "North Press",
      sector: "Printing",
      city: "Bruges",
      size: "About 40 people",
      website: "north-press.example",
      note: "They print the programme every spring.",
    },
  },
  {
    name: "add_organization",
    input: { name: "Hill School", kind: "school", sector: "Education", city: "Ghent" },
  },

  {
    name: "add_person",
    input: {
      name: "Lea Petit",
      role: "Baker",
      organization: "Corner Bakery",
      circles: ["Work"],
      channel: "email",
      address: "lea@corner-bakery.example",
      city: "Ghent",
      how_met: "Through Tom Weiss, at the market.",
      keep_in_mind: "Never call before noon: she bakes at night.",
    },
  },
  {
    name: "add_person",
    input: { name: "Tom Weiss", role: "Luthier", circles: ["Workshop", "Music"], city: "Bruges" },
  },
  {
    name: "add_person",
    input: {
      name: "Nora Blum",
      role: "Head of Music",
      organization: "Hill School",
      circles: ["Music"],
      channel: "phone",
      address: "+32 9 000 00 01",
    },
  },
  { name: "add_person", input: { name: "Ada Marsh", role: "Gardener", circles: ["Garden"] } },
  {
    name: "add_person",
    input: {
      name: "Ivo Lund",
      role: "Printer",
      organization: "North Press",
      circles: ["Work"],
      city: "Bruges",
    },
  },
  {
    name: "add_person",
    input: { name: "Paul Stern", role: "Editor", organization: "North Press", circles: ["Work"] },
  },
  { name: "add_person", input: { name: "Jan Vos", role: "Carpenter", circles: ["Workshop"] } },
  {
    name: "add_role",
    input: {
      person: "Paul Stern",
      title: "Music teacher",
      organization: "Hill School",
      from: "2019",
      until: "2024-06",
    },
  },
  {
    name: "add_study",
    input: { person: "Nora Blum", title: "Master, cello", from: "2008", until: "2010" },
  },
  { name: "add_fact", input: { person: "Nora Blum", kind: "language", text: "Dutch and German" } },
  { name: "add_fact", input: { person: "Tom Weiss", kind: "skill", text: "Repairs old violins" } },
  {
    name: "add_fact",
    input: {
      organization: "North Press",
      kind: "good_to_know",
      label: "How they buy",
      text: "Paul decides, Ivo signs.",
    },
  },
  { name: "set_birthday", input: { person: "Nora Blum", birthday: "1984-12-24" } },
  { name: "set_birthday", input: { person: "Jan Vos", birthday: "03-14" } },

  {
    on: "2026-09-10",
    name: "start_thread",
    input: {
      title: "The spring concert",
      about: "Find a hall and print the programme.",
      with: ["Nora Blum", "Ivo Lund"],
      organization: "Hill School",
      every: 14,
    },
  },
  { name: "start_thread", input: { title: "A shelf for the shop", with: ["Jan Vos"] } },
  {
    name: "log_conversation",
    input: {
      with: ["Paul Stern"],
      how: "message",
      said: "He is away until the end of the month.",
    },
  },
  {
    on: "2026-10-05",
    name: "log_conversation",
    input: {
      with: ["Jan Vos"],
      how: "in_person",
      said: "The shelf is up, and it holds.",
      thread: "A shelf for the shop",
      promises: [{ owes: "them", what: "Send the bill" }],
    },
  },
  {
    name: "close_thread",
    input: { thread: "A shelf for the shop", outcome: "landed", line: "Ask Jan for the next one." },
  },
  {
    on: "2026-11-20",
    name: "log_conversation",
    input: {
      with: ["Lea Petit"],
      how: "email",
      said: "She opens a second shop in spring and looks for an oven.",
      promises: [
        { owes: "you", what: "Send her the name of the oven maker", due: "2026-12-18" },
        { owes: "you", what: "Bring the book about rye" },
      ],
    },
  },
  {
    on: "2026-12-10",
    name: "log_conversation",
    input: {
      with: ["Nora Blum", "Ivo Lund"],
      how: "in_person",
      said: "The hall is free on 21 March. Ivo prints the programme for free.",
      thread: "The spring concert",
      promises: [
        {
          person: "Ivo Lund",
          owes: "them",
          what: "Send a price for the posters",
          due: "2026-12-23",
        },
      ],
    },
  },
  {
    on: "2026-12-15",
    name: "add_event",
    input: { what: "Coffee", with: ["Paul Stern"], on: "2026-12-22", at: "10:00" },
  },
  {
    name: "add_event",
    input: {
      what: "Rehearsal",
      with: ["Nora Blum"],
      on: "2026-12-22",
      at: "17:00",
      thread: "The spring concert",
    },
  },
  {
    name: "add_event",
    input: { what: "Call about the oven", how: "call", with: ["Lea Petit"], on: "2027-01-05" },
  },
  {
    name: "log_conversation",
    input: { with: ["Ada Marsh"], how: "call", said: "The roses are in." },
  },
  {
    on: "2026-12-22",
    by: "agent",
    name: "log_conversation",
    input: {
      with: ["Jan Vos"],
      how: "call",
      said: "He has oak left for a table.",
      promises: [{ owes: "you", what: "Measure the kitchen", due: "2026-12-29" }],
    },
  },
  {
    by: "agent",
    name: "add_person",
    input: { name: "Mina Roth", role: "Conductor", how_met: "Nora Blum named her." },
  },
];

/** Fills an empty server with it. */
export function fillKnown(server: StandIn) {
  let agent: number | undefined;
  for (const { on, by, name, input } of STEPS) {
    if (on) server.setNow(`${on}T09:00`);
    const { record } = server.mustWrite({ name, input: { ...input }, agent: by && agent });
    if (name === "add_agent") agent = record ?? undefined;
  }
  server.setNow(NOW);
}
