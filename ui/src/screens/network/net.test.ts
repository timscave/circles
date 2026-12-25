import { expect, it } from "vitest";
import type { NetworkView } from "../../store";
import { type Asked, netOf, noteOf } from "./net";

const NETWORK: NetworkView = {
  people: [
    { id: 1, name: "Lea Petit", initials: "LP", circles: [10] },
    { id: 2, name: "Tom Weiss", initials: "TW", circles: [10, 11] },
    { id: 3, name: "Nora Blum", initials: "NB", circles: [11] },
    { id: 4, name: "Ada Marsh", initials: "AM", circles: [] },
    { id: 5, name: "Jan Vos", initials: "JV", circles: [10] },
  ],
  organizations: [{ id: 6, name: "Hill School", initials: "HS" }],
  links: { strong: [[1, 2]], plain: [[2, 3]], faint: [] },
  places: { strong: [], plain: [[3, 6]], faint: [[5, 6]] },
};
const CIRCLES = [
  { id: "10", name: "Work", colour: "blue" as const, rhythm: "30 days" },
  { id: "11", name: "Music", colour: "ochre" as const, rhythm: "14 days" },
  { id: "12", name: "Garden", colour: "violet" as const, rhythm: "no rhythm" },
];
const netWith = (asked: Partial<Asked> = {}) =>
  netOf(NETWORK, CIRCLES as never, {
    hidden: new Set(),
    organizations: false,
    alone: false,
    chosen: undefined,
    ...asked,
  });
const names = (net: ReturnType<typeof netOf>) => net.drawn.map(({ name }) => name);

it("draws the linked people, and says how many of all", () => {
  const net = netWith();
  expect(names(net)).toEqual(["Lea Petit", "Tom Weiss", "Nora Blum"]);
  expect(net.web.links).toEqual([
    { one: 0, other: 1, weight: "strong" },
    { one: 1, other: 2, weight: "plain" },
  ]);
  expect(net.web.order[0]).toBe(1);
  expect(noteOf(net)).toBe("3 of 5 people · 2 links");
});

it("draws those with no link when he asks for them", () => {
  const net = netWith({ alone: true });
  expect(net.alone).toBe(2);
  expect(noteOf(net)).toBe("5 people · 2 links");
});

it("draws the organizations, which link people too", () => {
  const net = netWith({ organizations: true });
  expect(names(net)).toEqual(["Lea Petit", "Tom Weiss", "Nora Blum", "Jan Vos", "Hill School"]);
  expect(net.alone).toBe(1);
  expect(noteOf(net)).toBe("4 of 5 people · 1 organization · 4 links");
});

it("leaves out who is in no circle that is ticked, and an organization with nobody left", () => {
  const net = netWith({ organizations: true, hidden: new Set(["10"]) });
  expect(names(net)).toEqual(["Tom Weiss", "Nora Blum", "Hill School"]);
  // In the colour of the circle that is left.
  expect(net.drawn[0]).toMatchObject({ circles: ["Music"], colour: "ochre" });
  const none = netWith({ organizations: true, hidden: new Set(["10", "11"]) });
  expect(names(none)).toEqual([]);
});

it("keeps the one he chose, whatever is left out", () => {
  const net = netWith({ hidden: new Set(["10", "11"]), chosen: "p1" });
  expect(names(net)).toEqual(["Lea Petit"]);
  expect(names(netWith({ chosen: "p4" }))).toContain("Ada Marsh");
});

it("counts for each circle those it would show", () => {
  expect(netWith().rows.map(({ name, count }) => [name, count])).toEqual([
    ["Work", 2],
    ["Music", 2],
  ]);
  expect(netWith({ alone: true }).rows.map(({ name, count }) => [name, count])).toEqual([
    ["Work", 3],
    ["Music", 2],
    ["No circle", 1],
  ]);
});
