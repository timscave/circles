import { type ReactNode, useState } from "react";
import { RemoveButton } from "../../fields/RemoveButton";
import { wordsOf } from "../../fields/wordsOf";
import { InPlaceForm } from "../../parts/InPlace";
import { monthOptions, yearOf } from "../../parts/months";
import { Select } from "../../parts/Select";
import { TextField } from "../../parts/TextField";
import { type Problem, useOpened, useWrite } from "../../store";

/** A day that is in no calendar cannot be read by the rules, which say it in their own words. */
const wordsFor = (problem: Problem | undefined) =>
  problem?.code === "invalid" ? "There is no such day." : wordsOf(problem);

interface BirthdayFormProps {
  readonly person: number;
  /** `03-14`, or `1984-03-14`. */
  readonly birthday?: string;
  readonly onClose: () => void;
  /** Over the fields: what is added. */
  readonly children?: ReactNode;
}

/** The day someone was born, with the year when he knows it. */
export function BirthdayForm({ person, birthday, onClose, children }: BirthdayFormProps) {
  const run = useWrite();
  const seen = useOpened();
  const [thereDay = "", thereMonth = "01", thereYear = ""] = birthday?.split("-").reverse() ?? [];
  const [day, setDay] = useState(thereDay.replace(/^0/, ""));
  const [month, setMonth] = useState(thereMonth);
  const [year, setYear] = useState(thereYear);
  const [problem, setProblem] = useState<Problem>();

  const end = (sent: { problem?: Problem | undefined }) =>
    sent.problem ? setProblem(sent.problem) : onClose();
  const save = () => {
    const picked = [year, month, day.padStart(2, "0")].filter(Boolean).join("-");
    if (picked === birthday) return onClose();
    const sent = run("set_birthday", { person, birthday: picked }, { basedOn: seen, quiet: true });
    end(sent);
  };
  return (
    <InPlaceForm
      label={birthday ? "Edit the birthday" : "Add a birthday"}
      disabled={day === "" || (year !== "" && year.length < 4)}
      error={wordsFor(problem)}
      onClose={onClose}
      onSubmit={save}
      remove={
        birthday && (
          <RemoveButton
            look="quiet"
            onRemove={() => end(run("set_birthday", { person, birthday: null }))}
          />
        )
      }
    >
      {children}
      <div className="birthday-fields">
        <TextField
          autoFocus
          label="Day"
          value={day}
          onChange={(typed) => setDay(typed.replace(/\D/g, "").slice(0, 2))}
        />
        <Select label="Month" value={month} onChange={setMonth} options={monthOptions} />
        <TextField
          optional
          label="Year"
          value={year}
          onChange={(typed) => setYear(yearOf(typed))}
        />
      </div>
    </InPlaceForm>
  );
}
