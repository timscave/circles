import { useState } from "react";
import { useNavigate } from "react-router";
import { wordsOf } from "../../fields/wordsOf";
import { Button } from "../../parts/Button";
import { Checkbox } from "../../parts/Checkbox";
import { FieldRow, SidePanel } from "../../parts/Form";
import { OrganizationMark } from "../../parts/OrganizationMark";
import { Select } from "../../parts/Select";
import { SuggestField } from "../../parts/SuggestField";
import { TextArea, TextField } from "../../parts/TextField";
import {
  type OrganizationKind,
  type OrganizationView,
  type Problem,
  useOpened,
  useRead,
  useWrite,
} from "../../store";
import { organizationAt } from "../addresses";
import { DeleteOrganization } from "./DeleteOrganization";
import type { OverProps } from "./types";

const KINDS = [
  { id: "company", name: "Company" },
  { id: "school", name: "School" },
  { id: "association", name: "Association" },
  { id: "public_body", name: "Public body" },
] as const satisfies readonly { id: OrganizationKind; name: string }[];

/** With fewer letters, the ones that are there already are only in the way. */
const ENOUGH = 3;

interface Written {
  readonly kind: OrganizationKind;
  readonly sector: string;
  readonly city: string;
  readonly website: string;
  readonly note: string;
}
const NOTHING: Written = { kind: "company", sector: "", city: "", website: "", note: "" };

export function AddOrganization({ about, onClose }: OverProps) {
  return about.edit === undefined ? (
    <NewOrganization typed={about.name} onClose={onClose} />
  ) : (
    <EditOrganization id={about.edit} onClose={onClose} />
  );
}

interface NewOrganizationProps {
  /** The name when it was typed elsewhere. */
  readonly typed: string | undefined;
  readonly onClose: () => void;
}

function NewOrganization({ typed, onClose }: NewOrganizationProps) {
  const run = useWrite();
  const navigate = useNavigate();
  const [name, setName] = useState(typed ?? "");
  const [written, setWritten] = useState(NOTHING);
  const [isAnother, setAnother] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const text = name.trim();
  const { data: names } = useRead("find_names", { kind: "organizations", text });
  const alike = text.length >= ENOUGH || names?.same ? (names?.found ?? []) : [];

  const save = () => {
    const input = { name: text, ...written, another: isAnother };
    const sent = run("add_organization", input, { quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };
  const isThere = problem?.code === "exists";
  return (
    <SidePanel
      title="Add an organization"
      submit="Add"
      disabled={text === "" || (isThere && !isAnother)}
      error={isThere ? undefined : wordsOf(problem)}
      onClose={onClose}
      onSubmit={save}
    >
      <SuggestField
        label="Name"
        value={name}
        onChange={(other) => {
          setName(other);
          setAnother(false);
          setProblem(undefined);
        }}
        options={alike.map(({ id, name: theirs, initials, line }) => ({
          id,
          name: theirs,
          detail: line,
          mark: <OrganizationMark initials={initials} size={28} />,
        }))}
        onPick={({ id }) => navigate(organizationAt(id), { replace: true })}
        warning="Already in Organizations"
        error={isThere ? problem.message : undefined}
        autoFocus={typed === undefined}
      />
      {isThere && (
        <Checkbox label="Add it as another one" checked={isAnother} onChange={setAnother} />
      )}
      <Fields value={written} onChange={setWritten} startsHere={typed !== undefined} />
    </SidePanel>
  );
}

interface EditOrganizationProps {
  readonly id: number;
  readonly onClose: () => void;
}

function EditOrganization({ id, onClose }: EditOrganizationProps) {
  const { data: organization, problem: gone } = useRead("get_organization", { organization: id });
  const seen = useOpened();
  const run = useWrite();
  const [there] = useState(() => (organization ? writtenOf(organization) : NOTHING));
  const [name, setName] = useState(organization?.name ?? "");
  const [written, setWritten] = useState(there);
  const [isDeleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const text = name.trim();

  if (isDeleting && organization) {
    return (
      <DeleteOrganization
        organization={organization}
        onClose={() => setDeleting(false)}
        onDeleted={onClose}
      />
    );
  }
  const isSame = text === organization?.name && isSameWritten(written, there);
  const save = () => {
    if (isSame) return onClose();
    const input = { organization: id, name: text, ...written };
    const sent = run("edit_organization", input, { basedOn: seen, quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };
  return (
    <SidePanel
      title="Edit the organization"
      submit="Save"
      disabled={text === "" || !organization}
      note={
        organization && (
          <Button look="delete" onClick={() => setDeleting(true)}>
            Delete
          </Button>
        )
      }
      error={wordsOf(problem ?? gone)}
      onClose={onClose}
      onSubmit={save}
    >
      <TextField label="Name" value={name} onChange={setName} autoFocus />
      <Fields value={written} onChange={setWritten} />
    </SidePanel>
  );
}

const writtenOf = (organization: OrganizationView): Written => {
  const { kind, sector, city, website, keep_in_mind } = organization;
  return { kind, sector, city, website, note: keep_in_mind[0]?.text ?? "" };
};

const isSameWritten = (one: Written, other: Written) =>
  (Object.keys(one) as (keyof Written)[]).every((name) => one[name] === other[name]);

interface FieldsProps {
  readonly value: Written;
  readonly onChange: (value: Written) => void;
  /** The focus starts here, when the name was typed already. */
  readonly startsHere?: boolean;
}

/** What both forms ask beside the name. */
function Fields({ value, onChange, startsHere }: FieldsProps) {
  const field = (name: "sector" | "city" | "website" | "note") => ({
    value: value[name],
    onChange: (text: string) => onChange({ ...value, [name]: text }),
  });
  return (
    <>
      <FieldRow>
        <Select
          label="Kind"
          options={KINDS}
          value={value.kind}
          onChange={(kind) => onChange({ ...value, kind })}
        />
        <TextField label="Sector" optional {...field("sector")} autoFocus={startsHere} />
      </FieldRow>
      <FieldRow>
        <TextField label="City" optional {...field("city")} />
        <TextField label="Website" optional {...field("website")} />
      </FieldRow>
      <TextArea
        label="Note"
        optional
        {...field("note")}
        placeholder="Why it is here, or what to keep in mind."
      />
    </>
  );
}
