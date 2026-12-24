import { useState } from "react";
import { useNavigate } from "react-router";
import { CirclesOf } from "../../fields/CirclesOf";
import { ContactFields, contactInput, NO_CONTACT } from "../../fields/ContactFields";
import { NextNote } from "../../fields/NextNote";
import {
  type ChosenOrganization,
  NO_ORGANIZATION,
  OrganizationOf,
  organizationInput,
  organizationWords,
} from "../../fields/OrganizationOf";
import { wordsOf } from "../../fields/wordsOf";
import { Button } from "../../parts/Button";
import { Checkbox } from "../../parts/Checkbox";
import { FieldRow, FormPart, SidePanel } from "../../parts/Form";
import { Initials } from "../../parts/Person";
import { SuggestField } from "../../parts/SuggestField";
import { TextArea, TextField } from "../../parts/TextField";
import {
  type AddPersonInput,
  type CircleRef,
  type How,
  type Problem,
  useAsk,
  useDay,
  usePreview,
  useRead,
  useToday,
  useWrite,
} from "../../store";
import { personAt } from "../addresses";
import { HowAndWhen } from "./LogConversation";
import type { OverProps } from "./types";

/** With fewer letters, the ones who are there already are only in the way. */
const ENOUGH = 3;

export function AddPerson({ about, onClose }: OverProps) {
  const ask = useAsk();
  const run = useWrite();
  const navigate = useNavigate();
  const today = useToday();
  const circlesThere = useRead("list_circles", {}).data?.circles ?? [];

  const [name, setName] = useState(about.name ?? "");
  const [isAnother, setAnother] = useState(false);
  const [role, setRole] = useState("");
  const [organization, setOrganization] = useState<ChosenOrganization>(() => {
    if (about.organization === undefined) return NO_ORGANIZATION;
    const { data } = ask("get_organization", { organization: about.organization });
    return data ? { text: data.name, id: data.id } : NO_ORGANIZATION;
  });
  const [circles, setCircles] = useState<readonly CircleRef[]>(() =>
    circlesThere.filter(({ id }) => id === about.circle),
  );
  const [howMet, setHowMet] = useState("");
  const [contact, setContact] = useState<typeof NO_CONTACT>();
  const [talk, setTalk] = useState<{ how: How; on: string; said: string }>();
  const [problem, setProblem] = useState<Problem>();
  const day = useDay(talk?.on ?? "");

  const typed = name.trim();
  const { data: names } = useRead("find_names", { kind: "people", text: typed });
  const [same] = names?.same ? names.found : [];
  const alike = typed.length >= ENOUGH || same ? (names?.found ?? []) : [];

  // A person has a circle, which says when to contact them. On the first day there is none to pick.
  const isEnough = typed !== "" && (circles.length > 0 || circlesThere.length === 0);
  const base: AddPersonInput = {
    name: typed,
    circles: circles.map(({ id }) => id),
    conversation: talk ? { ...talk, said: talk.said.trim() } : null,
    another: true,
  };
  const preview = usePreview("add_person", isEnough ? base : undefined);

  const save = () => {
    const input = {
      ...base,
      another: isAnother,
      role: role.trim(),
      ...organizationInput(organization),
      how_met: howMet.trim(),
      ...(contact && contactInput(contact)),
    };
    const sent = run("add_person", input, { quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };
  const unlike = problem?.code === "exists" ? organizationWords(problem) : undefined;

  return (
    <SidePanel
      title="Add a person"
      submit="Add"
      compact
      disabled={!isEnough || (same && !isAnother)}
      note={<NextNote contacts={preview.result?.next_contacts ?? []} isAdded isFirst={!talk} />}
      error={unlike ? undefined : wordsOf(problem ?? preview.problem)}
      onClose={onClose}
      onSubmit={save}
    >
      <SuggestField
        label="Name"
        value={name}
        onChange={(text) => {
          setName(text);
          setAnother(false);
        }}
        options={alike.map(({ id, name: theirs, initials, colour, line }) => ({
          id,
          name: theirs,
          detail: line,
          mark: <Initials initials={initials} colour={colour} size={22} />,
        }))}
        onPick={({ id }) => navigate(personAt(id), { replace: true })}
        warning="Already in People"
        autoFocus={about.name === undefined}
      />
      {same && (
        <Checkbox
          label={`Someone else who is called ${same.name}`}
          checked={isAnother}
          onChange={setAnother}
        />
      )}
      <FieldRow>
        <TextField
          label="Role"
          optional
          value={role}
          onChange={setRole}
          autoFocus={about.name !== undefined}
        />
        <OrganizationOf
          optional
          value={organization}
          onChange={(other) => {
            setOrganization(other);
            setProblem(undefined);
          }}
          error={unlike}
        />
      </FieldRow>
      {circlesThere.length > 0 && <CirclesOf circles={circles} onChange={setCircles} />}
      <TextArea label="How you met" optional value={howMet} onChange={setHowMet} lines={2} />
      {contact && (
        <FormPart title="Contact details" onRemove={() => setContact(undefined)}>
          <ContactFields value={contact} onChange={setContact} />
        </FormPart>
      )}
      {talk && (
        <FormPart title="A first conversation" onRemove={() => setTalk(undefined)}>
          <HowAndWhen
            how={talk.how}
            onHow={(how) => setTalk({ ...talk, how })}
            on={talk.on}
            day={day}
            onDay={(on) => setTalk({ ...talk, on })}
          />
          <TextArea
            label="What was said"
            value={talk.said}
            onChange={(said) => setTalk({ ...talk, said })}
            placeholder="A line or two is enough."
            autoFocus
          />
        </FormPart>
      )}
      <div className="form-adds">
        {!contact && (
          <Button look="add" onClick={() => setContact(NO_CONTACT)}>
            + Contact details
          </Button>
        )}
        {!talk && (
          <Button look="add" onClick={() => setTalk({ how: "in_person", on: today, said: "" })}>
            + A first conversation
          </Button>
        )}
      </div>
    </SidePanel>
  );
}
