import { type CSSProperties, useId } from "react";
import { FieldBox, type FieldProps, fieldAttributes, Labelled } from "./Field";
import { Icon } from "./Icon";

interface TextFieldProps extends FieldProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
}

export function TextField(props: TextFieldProps) {
  const { label, optional, error, value, onChange, placeholder } = props;
  const id = useId();
  return (
    <Labelled label={label} optional={optional} error={error} htmlFor={id}>
      <FieldBox>
        <input
          {...fieldAttributes(id, props)}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      </FieldBox>
    </Labelled>
  );
}

interface TextAreaProps extends TextFieldProps {
  /** How many lines it has while it is empty. It grows with the text. */
  readonly lines?: number;
}

export function TextArea(props: TextAreaProps) {
  const { label, optional, error, value, onChange, placeholder, lines = 3 } = props;
  const id = useId();
  return (
    <Labelled label={label} optional={optional} error={error} htmlFor={id}>
      <FieldBox>
        <textarea
          {...fieldAttributes(id, props)}
          value={value}
          placeholder={placeholder}
          rows={lines}
          style={{ "--lines": lines } as CSSProperties}
          onChange={(event) => onChange(event.target.value)}
        />
      </FieldBox>
    </Labelled>
  );
}

interface FilterFieldProps {
  /** What it filters by, which is also the text in it while it is empty: "Filter by name or city". */
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

/** The filter in the header of a screen. Esc empties it. */
export function FilterField({ label, value, onChange }: FilterFieldProps) {
  return (
    <FieldBox look="field-filter">
      <Icon name="search" size={15} />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || value === "") return;
          event.preventDefault();
          onChange("");
        }}
      />
    </FieldBox>
  );
}
