import { useId } from "react";
import { FieldBox, type FieldProps, fieldAttributes, Labelled } from "./Field";
import { Icon } from "./Icon";
import "./Select.css";

interface Choice<Id extends string> {
  readonly value: Id;
  readonly options: readonly { readonly id: Id; readonly name: string }[];
  readonly onChange: (id: Id) => void;
}

/** The browser's own list, drawn in our colours where it can be. Typing goes to a name. */
function Options<Id extends string>(props: Choice<Id> & { readonly id: string }) {
  const { value, options, onChange, ...rest } = props;
  return (
    <>
      <select {...rest} value={value} onChange={(event) => onChange(event.target.value as Id)}>
        {options.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      <Icon name="down" size={13} />
    </>
  );
}

/** One of a short list. */
export function Select<Id extends string>(props: FieldProps & Choice<Id>) {
  const { label, optional, error, value, options, onChange } = props;
  const id = useId();
  return (
    <Labelled label={label} optional={optional} error={error} htmlFor={id}>
      <FieldBox look="field-select">
        <Options
          {...fieldAttributes(id, props)}
          value={value}
          options={options}
          onChange={onChange}
        />
      </FieldBox>
    </Labelled>
  );
}

/** The order of a list, in the header of its screen. */
export function SortMenu<Id extends string>(props: Choice<Id>) {
  const id = useId();
  return (
    <span className="field-select sort-menu">
      <label htmlFor={id}>Sort</label>
      <Options {...props} id={id} />
    </span>
  );
}

/** One of a few in a line, which says what is the case: "Reads and records". */
export function Menu<Id extends string>({
  label,
  ...choice
}: Choice<Id> & { readonly label: string }) {
  const id = useId();
  return (
    <span className="field field-select menu">
      <label htmlFor={id} className="unseen">
        {label}
      </label>
      <Options {...choice} id={id} />
    </span>
  );
}
