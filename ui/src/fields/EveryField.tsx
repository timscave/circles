import { useId } from "react";
import { Checkbox } from "../parts/Checkbox";
import { FieldBox, fieldAttributes } from "../parts/Field";
import "./EveryField.css";

/** As it is typed. The rules say which numbers of days there can be. */
export interface EveryText {
  readonly days: string;
  readonly isNone: boolean;
}

export const everyText = (every: number | null | undefined): EveryText => ({
  days: String(every ?? 30),
  isNone: !every,
});

/** Its days, `null` for no rhythm, and nothing while no number is typed. */
export const daysOf = ({ days, isNone }: EveryText): number | null | undefined => {
  if (isNone) return null;
  return /^\s*\d{1,4}\s*$/.test(days) ? Number(days) : undefined;
};

interface EveryFieldProps {
  readonly value: EveryText;
  readonly onChange: (value: EveryText) => void;
}

/** "Contact every 30 days", or no rhythm. */
export function EveryField({ value, onChange }: EveryFieldProps) {
  const id = useId();
  return (
    <div className="every-field">
      <label htmlFor={id}>Contact every</label>
      <FieldBox look="field-days">
        <input
          {...fieldAttributes(id, {})}
          inputMode="numeric"
          value={value.isNone ? "" : value.days}
          onChange={(event) => onChange({ days: event.target.value, isNone: false })}
        />
      </FieldBox>
      days
      <Checkbox
        label="No rhythm"
        checked={value.isNone}
        onChange={(isNone) => onChange({ ...value, isNone })}
      />
    </div>
  );
}
