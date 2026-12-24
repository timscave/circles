import { Select } from "../../parts/Select";
import { TextField } from "../../parts/TextField";
import { type PersonView, usePreview } from "../../store";
import type { RhythmChoice } from "./rhythm";
import "./RhythmField.css";

interface RhythmFieldProps {
  readonly person: Pick<PersonView, "id" | "rhythm">;
  readonly value: RhythmChoice;
  readonly onChange: (value: RhythmChoice) => void;
}

/** How often to contact someone: as their circles say, every so many days, or never. */
export function RhythmField({ person: { id, rhythm }, value, onChange }: RhythmFieldProps) {
  // Under a rhythm of their own lies the one they would go back to.
  const back = usePreview("set_rhythm", rhythm.own ? { person: id } : undefined);
  const { text, from } = back.result?.next_contacts[0]?.rhythm ?? rhythm;
  return (
    <div className="rhythm-field">
      <Select
        label="Rhythm"
        value={value.kind}
        onChange={(kind) => onChange({ ...value, kind })}
        options={[
          { id: "circles", name: `${text}, ${from || "from their circles"}` },
          { id: "days", name: "A number of days" },
          { id: "never", name: "No rhythm" },
        ]}
      />
      {value.kind === "days" && (
        <TextField
          label="Days"
          value={value.days}
          onChange={(days) => onChange({ ...value, days: days.replace(/\D/g, "").slice(0, 4) })}
        />
      )}
    </div>
  );
}
