import { DateField } from "../parts/DateField";
import { FieldRow } from "../parts/Form";
import { ToggleField } from "../parts/Segmented";
import { TextField } from "../parts/TextField";
import { type Owes, useDay, useToday } from "../store";

export interface PromiseText {
  readonly what: string;
  readonly owes: Owes;
  /** A day, or nothing for "when you next talk". */
  readonly due: string | undefined;
}

export const NEW_PROMISE: PromiseText = { what: "", owes: "you", due: undefined };

interface PromiseFieldsProps {
  readonly value: PromiseText;
  readonly onChange: (value: PromiseText) => void;
  /** Who the other one is: "Karim", or "They" when there are several or nobody yet. */
  readonly other: string;
  /** Where the focus starts. */
  readonly focusOn?: "what" | "day" | undefined;
}

/** What was promised, by whom, and for when. */
export function PromiseFields({ value, onChange, other, focusOn }: PromiseFieldsProps) {
  const { what, owes, due } = value;
  const today = useToday();
  const day = useDay(due ?? "");
  return (
    <>
      <TextField
        label="What"
        value={what}
        onChange={(text) => onChange({ ...value, what: text })}
        placeholder="Send the slides"
        autoFocus={focusOn === "what"}
      />
      <ToggleField
        label="Who promised"
        value={owes}
        onChange={(side) => onChange({ ...value, owes: side })}
        options={[
          { id: "you", name: "You" },
          { id: "them", name: other },
        ]}
      />
      <FieldRow>
        <ToggleField
          label="For when"
          value={due === undefined ? "talk" : "day"}
          onChange={(kind) => onChange({ ...value, due: kind === "day" ? today : undefined })}
          options={[
            { id: "talk", name: "Next talk" },
            { id: "day", name: "A day" },
          ]}
        />
        {due !== undefined && (
          <DateField
            label="By"
            value={due}
            text={day}
            autoFocus={focusOn === "day"}
            onChange={(picked) => onChange({ ...value, due: picked })}
          />
        )}
      </FieldRow>
    </>
  );
}
