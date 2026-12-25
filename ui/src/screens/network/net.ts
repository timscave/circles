import type { FrameCircle } from "../../frame/FrameData";
import type { CircleColour } from "../../parts/colours";
import type { NetworkView, Ties } from "../../store";
import type { Web, Weight } from "./draw/scene";

/** `p12` for a person and `o4` for an organization. */
export const keyOf = (kind: "person" | "organization", id: number) => `${kind[0]}${id}`;

/** Someone or an organization, whether it is drawn or not. */
export interface Node {
  readonly key: string;
  readonly id: number;
  readonly isOrganization: boolean;
  readonly name: string;
  readonly initials: string;
  /** How many it is linked to in the whole address book. */
  readonly links: number;
  /** The names of their circles that Show leaves in, and the colour of the first. */
  readonly circles: readonly string[];
  readonly colour: CircleColour | undefined;
}

/** For those who are in no circle, beside the numbers of the circles that are left out. */
export const NO_CIRCLE = "none";

export interface Asked {
  /** The circles that are left out. */
  readonly hidden: ReadonlySet<string>;
  readonly organizations: boolean;
  /** The people with no link are shown too. */
  readonly alone: boolean;
  readonly chosen: string | undefined;
}

export interface Row {
  readonly id: string;
  readonly name: string;
  readonly colour: CircleColour | undefined;
  /** How many it shows when it is ticked. */
  readonly count: number;
}

export interface Net {
  readonly web: Web;
  /** What is drawn, in the order of the web. */
  readonly drawn: readonly Node[];
  readonly all: ReadonlyMap<string, Node>;
  /** The most linked first. */
  readonly mostLinked: readonly Node[];
  readonly rows: readonly Row[];
  /** How many the two boxes under the circles show. */
  readonly organizations: number;
  readonly alone: number;
  readonly people: number;
  readonly everyone: number;
}

interface Link {
  readonly one: string;
  readonly other: string;
  readonly weight: Weight;
}

const WEIGHTS = ["strong", "plain", "faint"] as const;
const linksOf = (ties: Ties, other: "person" | "organization"): Link[] =>
  WEIGHTS.flatMap((weight) =>
    ties[weight].map((pair) => ({
      one: keyOf("person", pair[0]),
      other: keyOf(other, pair[1]),
      weight,
    })),
  );

/** What the page shows of the network, by what he asked for. */
export function netOf(
  network: NetworkView,
  circles: readonly FrameCircle[],
  { hidden, organizations, alone, chosen }: Asked,
): Net {
  const places = linksOf(network.places, "organization");
  const links = [...linksOf(network.links, "person"), ...(organizations ? places : [])];
  const counts = new Map<string, number>();
  for (const { one, other } of links) {
    counts.set(one, (counts.get(one) ?? 0) + 1);
    counts.set(other, (counts.get(other) ?? 0) + 1);
  }

  const byId = new Map(circles.map((circle) => [Number(circle.id), circle]));
  const all = new Map<string, Node>();
  const drawn: Node[] = [];
  const shown = new Set<string>();
  /** The people of a circle that is ticked, whether they are linked or not. */
  const isIn = new Set<string>();
  const rows = new Map<string, number>();
  let [people, lonely] = [0, 0];
  for (const { id, name, initials, circles: theirs } of network.people) {
    const key = keyOf("person", id);
    const links = counts.get(key) ?? 0;
    const left = theirs.filter((circle) => !hidden.has(`${circle}`));
    const isTicked = theirs.length === 0 ? !hidden.has(NO_CIRCLE) : left.length > 0;
    // The one chosen is drawn whatever is left out, in the colour they have elsewhere.
    const named = (left.length > 0 ? left : theirs).flatMap((circle) => byId.get(circle) ?? []);
    const node: Node = {
      key,
      id,
      isOrganization: false,
      name,
      initials,
      links,
      circles: named.map((circle) => circle.name),
      colour: named[0]?.colour,
    };
    all.set(key, node);
    if (links > 0 || alone) {
      for (const circle of theirs.length === 0 ? [NO_CIRCLE] : theirs) {
        rows.set(`${circle}`, (rows.get(`${circle}`) ?? 0) + 1);
      }
    }
    if (isTicked) isIn.add(key);
    if (isTicked && links === 0) lonely += 1;
    if ((isTicked && (links > 0 || alone)) || key === chosen) {
      drawn.push(node);
      shown.add(key);
      people += 1;
    }
  }

  const tied = new Set<string>();
  const near = new Set<string>();
  for (const { one, other } of places) {
    if (isIn.has(one)) tied.add(other);
    if (shown.has(one)) near.add(other);
  }
  if (organizations) {
    for (const { id, name, initials } of network.organizations) {
      const key = keyOf("organization", id);
      const links = counts.get(key) ?? 0;
      const mark = { key, id, isOrganization: true, name, initials, links };
      const node: Node = { ...mark, circles: [], colour: undefined };
      all.set(key, node);
      if (!near.has(key) && key !== chosen) continue;
      drawn.push(node);
      shown.add(key);
    }
  }

  const at = new Map(drawn.map(({ key }, index) => [key, index]));
  const byLinks = (one: Node, other: Node) => other.links - one.links;
  return {
    web: {
      keys: drawn.map(({ key }) => key),
      links: links.flatMap(({ one, other, weight }) => {
        const [from, to] = [at.get(one), at.get(other)];
        return from === undefined || to === undefined ? [] : [{ one: from, other: to, weight }];
      }),
      order: drawn
        .map((_, index) => index)
        .sort((one, other) => (drawn[other]?.links ?? 0) - (drawn[one]?.links ?? 0)),
    },
    drawn,
    all,
    mostLinked: [...all.values()].filter(({ links }) => links > 0).sort(byLinks),
    rows: [
      ...circles.map(({ id, name, colour }) => ({ id: `${id}`, name, colour })),
      { id: NO_CIRCLE, name: "No circle", colour: undefined },
    ].flatMap((row) => {
      const count = rows.get(row.id) ?? 0;
      return count > 0 ? [{ ...row, count }] : [];
    }),
    organizations: tied.size,
    alone: lonely,
    people,
    everyone: network.people.length,
  };
}

/** "1 person", "3 people". */
export const counted = (count: number, one: string, more = `${one}s`) =>
  `${count} ${count === 1 ? one : more}`;

/** Beside the title: "35 of 40 people · 47 links". */
export function noteOf({ web, drawn, people, everyone }: Net): string {
  const all = counted(everyone, "person", "people");
  const organizations = drawn.length - people;
  return [
    people === everyone ? all : `${people} of ${all}`,
    ...(organizations > 0 ? [counted(organizations, "organization")] : []),
    counted(web.links.length, "link"),
  ].join(" · ");
}
