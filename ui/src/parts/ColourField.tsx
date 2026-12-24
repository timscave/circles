import { useId } from "react";
import { CIRCLE_COLOURS, type CircleColour } from "./colours";
import { Labelled } from "./Field";
import "./colours.css";
import "./ColourField.css";

interface ColourFieldProps {
  readonly label: string;
  readonly value: CircleColour;
  readonly onChange: (colour: CircleColour) => void;
}

/** One of the eight colours of a circle. */
export function ColourField({ label, value, onChange }: ColourFieldProps) {
  const id = useId();
  return (
    <Labelled label={label} labelId={id}>
      <span className="colour-field" role="radiogroup" aria-labelledby={id}>
        {CIRCLE_COLOURS.map((colour) => (
          <input
            key={colour}
            type="radio"
            name={id}
            data-colour={colour}
            aria-label={colour}
            checked={colour === value}
            onChange={() => onChange(colour)}
          />
        ))}
      </span>
    </Labelled>
  );
}
