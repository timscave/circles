import { type ComponentProps, useId, useRef } from "react";
import { FieldBox, type FieldProps, fieldAttributes, Labelled } from "./Field";
import { Icon } from "./Icon";
import "./DateField.css";

interface DateTextProps {
  /** The same in words, from the rules: "Today", "Thu 24 Dec · 10:00". */
  readonly text: string;
}

/**
 * It reads as `text`, and is typed or picked in the browser's own field, which knows the calendar:
 * the page works out no date.
 */
function DateInput(props: DateTextProps & ComponentProps<"input">) {
  const { text, ...rest } = props;
  const input = useRef<HTMLInputElement>(null);
  return (
    <FieldBox look="field-date">
      <span aria-hidden="true">{text}</span>
      <Icon name="down" size={13} />
      <input {...rest} ref={input} onClick={() => input.current?.showPicker?.()} />
    </FieldBox>
  );
}

interface DateFieldProps extends FieldProps, DateTextProps {
  /** `2026-12-24`, or empty. */
  readonly value: string;
  readonly onChange: (day: string) => void;
}

/** A day. */
export function DateField(props: DateFieldProps) {
  const { label, optional, error, value, text, onChange } = props;
  const id = useId();
  return (
    <Labelled label={label} optional={optional} error={error} htmlFor={id}>
      <DateInput
        {...fieldAttributes(id, props)}
        type="date"
        text={text}
        value={value}
        onChange={(event) => event.target.value && onChange(event.target.value)}
      />
    </Labelled>
  );
}

interface DateTimeFieldProps extends FieldProps, DateTextProps {
  /** `2026-12-24`, or empty. */
  readonly day: string;
  /** `15:00`, or empty: the browser's field then stands at midnight, which says no time. */
  readonly time: string;
  readonly onChange: (day: string, time: string) => void;
}

/** A day and a time, with no zone. */
export function DateTimeField(props: DateTimeFieldProps) {
  const { label, optional, error, day, time, text, onChange } = props;
  const id = useId();
  return (
    <Labelled label={label} optional={optional} error={error} htmlFor={id}>
      <DateInput
        {...fieldAttributes(id, props)}
        type="datetime-local"
        text={text}
        value={day && `${day}T${time || "00:00"}`}
        onChange={(event) => {
          const [newDay, newTime] = event.target.value.split("T");
          if (!newDay || !newTime) return;
          const at = newTime.slice(0, 5);
          onChange(newDay, time === "" && at === "00:00" ? "" : at);
        }}
      />
    </Labelled>
  );
}
