import { type ReactNode, useState } from "react";
import {
  isSameOrganization,
  OrganizationOf,
  organizationInput,
  organizationThere,
  organizationWords,
} from "../../fields/OrganizationOf";
import { RemoveButton } from "../../fields/RemoveButton";
import { FieldRow } from "../../parts/Form";
import { InPlaceForm } from "../../parts/InPlace";
import { isWholeMonth, MonthField } from "../../parts/MonthField";
import { TextField } from "../../parts/TextField";
import { type EntryView, type Problem, useOpened, useWrite } from "../../store";

/** What an entry of a profile is: something they did, or something they studied. */
export type EntryKind = "role" | "study";

const WORDS = {
  role: { title: "Role", empty: "Now", add: "add_role", edit: "edit_role" },
  study: { title: "Study", empty: "Year", add: "add_study", edit: "edit_study" },
} as const;

interface EntryFormProps {
  readonly person: number;
  readonly kind: EntryKind;
  /** The one it changes. Without it, it adds one. */
  readonly entry?: EntryView;
  readonly onClose: () => void;
  /** Over the fields: what is added. */
  readonly children?: ReactNode;
}

/** A role or a study in place: what it was, where, and from when to when. */
export function EntryForm({ person, kind, entry, onClose, children }: EntryFormProps) {
  const run = useWrite();
  const seen = useOpened();
  const words = WORDS[kind];
  const [title, setTitle] = useState(entry?.title ?? "");
  const [start] = useState(() => organizationThere(entry?.at));
  const [organization, setOrganization] = useState(start);
  const [from, setFrom] = useState<string>(entry?.from ?? "");
  const [until, setUntil] = useState<string>(entry?.until ?? "");
  const [problem, setProblem] = useState<Problem>();

  const isSamePlace = isSameOrganization(organization, start);
  const isSame =
    title.trim() === (entry?.title ?? "") &&
    isSamePlace &&
    from === (entry?.from ?? "") &&
    until === (entry?.until ?? "");

  const end = (sent: { problem?: Problem | undefined }) =>
    sent.problem ? setProblem(sent.problem) : onClose();
  const save = () => {
    if (isSame) return onClose();
    const input = { person, title, from: from || null, until: until || null };
    const place = organizationInput(organization);
    const sent = entry
      ? run(
          words.edit,
          { ...input, entry: entry.entry, ...(!isSamePlace && place) },
          { basedOn: seen, quiet: true },
        )
      : run(words.add, { ...input, ...place }, { quiet: true });
    end(sent);
  };
  return (
    <InPlaceForm
      label={entry ? `Edit ${entry.title || entry.at?.name}` : `Add a ${kind}`}
      disabled={
        (title.trim() === "" && organization.text.trim() === "") ||
        !isWholeMonth(from) ||
        !isWholeMonth(until)
      }
      error={organizationWords(problem)}
      onClose={onClose}
      onSubmit={save}
      remove={
        entry && (
          <RemoveButton
            look="quiet"
            onRemove={() => end(run("remove_entry", { person, entry: entry.entry }))}
          />
        )
      }
    >
      {children}
      <FieldRow>
        <TextField autoFocus label={words.title} value={title} onChange={setTitle} />
        <OrganizationOf value={organization} onChange={setOrganization} />
      </FieldRow>
      <FieldRow>
        <MonthField label="From" value={from} onChange={setFrom} />
        <MonthField label="To" value={until} onChange={setUntil} empty={words.empty} />
      </FieldRow>
    </InPlaceForm>
  );
}
