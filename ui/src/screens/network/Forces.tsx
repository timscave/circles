import { useId } from "react";
import { Segmented } from "../../parts/Segmented";
import type { ForceList } from "../../store";
import { keyOf, type Net } from "./net";

/** The ways to measure how much each one holds the network together. The rules work them out. */
export const MEASURES = [
  { id: "links", name: "Links", words: "How many each is linked to." },
  {
    id: "reach",
    name: "Reach",
    words: "How few steps each is from everyone else. 100 is the nearest to all.",
  },
  {
    id: "bridge",
    name: "Bridge",
    words: "How often each is the way from one to another. 100 is the most often.",
  },
] as const;
export type Measure = (typeof MEASURES)[number]["id"];

const OFF = { id: "", name: "Off" } as const;
/** How many are named under it. */
const NAMED = 5;

export interface MarkForce {
  /** What stands in the mark. */
  readonly figure: number;
  /** From 0 for the least of all to 100 for the most: how dark the mark is. */
  readonly strength: number;
}

/** The force of each by its key. */
export function forcesOf(
  { people, organizations }: ForceList,
  measure: Measure,
): ReadonlyMap<string, MarkForce> {
  const figures = [...people, ...organizations].map((one) => one[measure]);
  const [least, most] = [Math.min(...figures), Math.max(...figures)];
  const each = (kind: "person" | "organization") => (one: ForceList["people"][number]) => {
    const figure = one[measure];
    const strength = most > least ? (100 * (figure - least)) / (most - least) : 0;
    return [keyOf(kind, one.id), { figure, strength }] as const;
  };
  return new Map([...people.map(each("person")), ...organizations.map(each("organization"))]);
}

interface ForcesProps {
  readonly net: Net;
  readonly measure: Measure | undefined;
  readonly forces: ReadonlyMap<string, MarkForce> | undefined;
  /** The card of someone needs the room. */
  readonly isShort: boolean;
  readonly onMeasure: (measure: string) => void;
  readonly onChoose: (key: string) => void;
}

/** Shows the force of each in the picture, and names the ones with the most. */
export function Forces({ net, measure, forces, isShort, onMeasure, onChoose }: ForcesProps) {
  const title = useId();
  const words = MEASURES.find(({ id }) => id === measure)?.words;
  const force = (key: string) => forces?.get(key)?.figure ?? 0;
  const strongest = net.drawn
    .filter(({ key }) => force(key) > 0)
    .sort((one, other) => force(other.key) - force(one.key))
    .slice(0, NAMED);
  return (
    <section className="network-card network-forces" aria-labelledby={title}>
      <h2 id={title}>Force</h2>
      <Segmented
        label="Force"
        options={[OFF, ...MEASURES]}
        value={measure ?? ""}
        onChange={onMeasure}
      />
      {words && !isShort && (
        <>
          <p>{words}</p>
          <ol aria-label="The strongest">
            {strongest.map(({ key, name }) => (
              <li key={key}>
                <button type="button" className="network-row" onClick={() => onChoose(key)}>
                  <span className="network-name">{name}</span>{" "}
                  <span className="mono">{force(key)}</span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
