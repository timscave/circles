import type { ReactNode } from "react";
import { classes } from "./classes";
import type { CircleColour } from "./colours";
import { Ring, type RingSize, type RingState } from "./Ring";
import "./colours.css";
import "./Person.css";

interface InitialsProps {
  readonly initials: string;
  /** The colour of their first circle. */
  readonly colour?: CircleColour | null | undefined;
  readonly size?: 18 | 20 | 22 | 24 | 26 | 30 | 36 | 42 | 56 | 64;
  /** Beside what an agent recorded. */
  readonly square?: boolean;
}

/** Someone's initials, without a ring. The name is always beside them in words. */
export function Initials({ initials, colour, size = 18, square }: InitialsProps) {
  return (
    <span
      className={classes("initials", `initials-${size}`, square && "square")}
      data-colour={colour ?? undefined}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

/** How large the initials are in each ring, and without one in the same place. */
const INSIDE = { 34: [24, 26], 36: [26, 30], 50: [36, 42], 76: [56, 64] } as const;

interface PersonProps extends Pick<InitialsProps, "initials" | "colour"> {
  /** Nothing for someone with no rhythm. */
  readonly ring: RingState | null;
  readonly size: RingSize;
}

/** Someone's initials in their ring. */
export function Person({ initials, colour, ring, size }: PersonProps) {
  const [inside, alone] = INSIDE[size];
  return (
    <span className="person" style={{ width: size, height: size }}>
      {ring && <Ring ring={ring} size={size} />}
      <Initials initials={initials} colour={colour} size={ring ? inside : alone} />
    </span>
  );
}

export interface PersonInLine extends Pick<InitialsProps, "initials" | "colour"> {
  readonly id: string | number;
}

interface PeopleLineProps {
  readonly people: readonly PersonInLine[];
  readonly size?: 18 | 20;
  /** Their names: "Lea, Tom and 2 more". */
  readonly children: ReactNode;
}

/** A few people in one line: the initials of each, then the names. */
export function PeopleLine({ people, size, children }: PeopleLineProps) {
  return (
    <span className="people-line">
      {people.map(({ id, initials, colour }) => (
        <Initials key={id} initials={initials} colour={colour} size={size} />
      ))}
      <span>{children}</span>
    </span>
  );
}
