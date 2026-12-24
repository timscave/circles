import type { CircleColour } from "./colours";
import "./colours.css";
import "./CircleName.css";

interface CircleSquareProps {
  /** Nothing for someone who is in no circle. */
  readonly colour: CircleColour | null | undefined;
  /** 7 in a day of the calendar, 9 beside a name, 14 beside a title. */
  readonly size?: 7 | 9 | 14;
}

/** The square in the colour of a circle. */
export function CircleSquare({ colour, size = 9 }: CircleSquareProps) {
  return (
    <span
      className={`circle-square circle-square-${size}`}
      data-colour={colour ?? undefined}
      aria-hidden="true"
    />
  );
}

/** A circle by its square and its name. */
export function CircleName({ colour, name }: { colour: CircleColour; name: string }) {
  return (
    <span className="circle-name">
      <CircleSquare colour={colour} />
      {name}
    </span>
  );
}
