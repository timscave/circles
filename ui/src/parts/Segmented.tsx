import { useId } from "react";
import { classes } from "./classes";
import { type FieldProps, Labelled } from "./Field";
import "./Segmented.css";

interface SegmentedProps<Id extends string> {
  /** Its name for a screen reader. */
  readonly label: string;
  readonly options: readonly { readonly id: Id; readonly name: string; readonly count?: number }[];
  readonly value: Id;
  readonly onChange: (id: Id) => void;
}

function Segments<Id extends string>(props: SegmentedProps<Id> & { readonly inField?: boolean }) {
  const { label, options, value, onChange, inField } = props;
  const name = useId();
  return (
    <div
      className={classes("segmented", inField && "in-field")}
      role="radiogroup"
      aria-label={label}
    >
      {options.map(({ id, name: words, count }) => (
        <label key={id}>
          <input
            type="radio"
            className="unseen"
            name={name}
            checked={id === value}
            onChange={() => onChange(id)}
          />
          {words}
          {count !== undefined && <span className="mono"> {count}</span>}
        </label>
      ))}
    </div>
  );
}

/** One of a few, all of them in view, in the header of a screen: the views of the calendar. */
export function Segmented<Id extends string>(props: SegmentedProps<Id>) {
  return <Segments {...props} />;
}

interface ToggleFieldProps<Id extends string>
  extends SegmentedProps<Id>,
    Pick<FieldProps, "optional" | "error"> {
  /** The part of the form it is alone in shows its label already. */
  readonly bare?: boolean;
}

/** The same in a form: how they talked, what an agent may do. */
export function ToggleField<Id extends string>(props: ToggleFieldProps<Id>) {
  const { label, optional, error, bare } = props;
  const labelId = useId();
  if (bare) return <Segments {...props} inField />;
  return (
    <Labelled label={label} optional={optional} error={error} labelId={labelId}>
      <Segments {...props} inField />
    </Labelled>
  );
}
