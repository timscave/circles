import { useId } from "react";
import { FieldBox, Labelled } from "./Field";
import { Icon } from "./Icon";
import { monthOptions, yearOf } from "./months";
import "./Select.css";
import "./MonthField.css";

/** Whether it can be read: empty, `2023` or `2026-11`. */
export const isWholeMonth = (value: string): boolean => /^(\d{4}(-\d{2})?)?$/.test(value);

interface MonthFieldProps {
  readonly label: string;
  /** `2023`, `2026-11`, or empty. While it is typed also `20` and `-11`. */
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** What it means while it is empty: "Now". */
  readonly empty?: string;
}

/** A year, or a month of one, as well as he knows it. */
export function MonthField({ label, value, onChange, empty = "Year" }: MonthFieldProps) {
  const id = useId();
  const [year = "", month = ""] = value.split("-");
  const change = (to: { year?: string; month?: string }) => {
    const next = { year, month, ...to };
    onChange(next.month ? `${next.year}-${next.month}` : next.year);
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset has a look and a legend of its own
    <div role="group" aria-labelledby={id}>
      <Labelled label={label} labelId={id}>
        <FieldBox look="field-select field-month">
          <select
            aria-label={`${label}, month`}
            value={month}
            onChange={(event) => change({ month: event.target.value })}
          >
            <option value="">Month</option>
            {monthOptions.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name.slice(0, 3)}
              </option>
            ))}
          </select>
          <Icon name="down" size={13} />
          <input
            aria-label={`${label}, year`}
            inputMode="numeric"
            autoComplete="off"
            value={year}
            placeholder={empty}
            onChange={(event) => change({ year: yearOf(event.target.value) })}
          />
        </FieldBox>
      </Labelled>
    </div>
  );
}
