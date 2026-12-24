import { useId, useRef } from "react";
import { type FieldProps, fieldAttributes, Labelled } from "./Field";
import { type Suggestion, Suggestions, useSuggestions } from "./Suggestions";

interface SuggestFieldProps extends FieldProps {
  /** The text in the field. */
  readonly value: string;
  readonly onChange: (text: string) => void;
  /** What fits the text, the best first. */
  readonly options: readonly Suggestion[];
  readonly onPick: (option: Suggestion) => void;
  /** Offers to make what was typed, in a last line, unless one of the options has that very name. */
  readonly onNew?: (name: string) => void;
  /** What that line says. */
  readonly newWords?: (name: string) => string;
  /** For options that only warn, such as a person who exists: "Already in People". */
  readonly warning?: string;
  readonly placeholder?: string;
}

/** A text with suggestions under it, such as the organization of a role. */
export function SuggestField(props: SuggestFieldProps) {
  const { label, optional, error, value, onChange, options, onPick, placeholder } = props;
  const { onNew, newWords = (name) => `+ Create “${name}” as a new organization`, warning } = props;
  const id = useId();
  const field = useRef<HTMLSpanElement>(null);
  const typed = value.trim();
  const isThere = options.some(({ name }) => name === typed);
  const list = useSuggestions({
    options,
    onPick,
    fresh:
      onNew && typed !== "" && !isThere
        ? { words: newWords(typed), onPick: () => onNew(typed) }
        : undefined,
    start: warning === undefined ? "first" : "none",
  });
  return (
    <Labelled label={label} optional={optional} error={error} htmlFor={id}>
      <span ref={field} className="field">
        <input
          {...fieldAttributes(id, props)}
          {...list.attributes}
          value={value}
          placeholder={placeholder}
          onChange={(event) => {
            onChange(event.target.value);
            list.show();
          }}
          onKeyDown={list.onKeyDown}
          onBlur={list.hide}
        />
        {list.isShown && <Suggestions label={label} of={list} field={field} title={warning} />}
      </span>
    </Labelled>
  );
}
