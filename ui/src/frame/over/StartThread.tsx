import { useState } from "react";
import {
  type ChosenOrganization,
  NO_ORGANIZATION,
  OrganizationOf,
  organizationInput,
} from "../../fields/OrganizationOf";
import { idsOf, PeopleOf, useChosen } from "../../fields/PeopleOf";
import { wordsOf } from "../../fields/wordsOf";
import { Button } from "../../parts/Button";
import { FormPart, SidePanel } from "../../parts/Form";
import { ToggleField } from "../../parts/Segmented";
import { TextArea, TextField } from "../../parts/TextField";
import { type Problem, useAsk, useOpened, useWrite } from "../../store";
import type { OverProps } from "./types";

const RHYTHMS = [
  { id: "7", name: "Every week" },
  { id: "14", name: "Every 2 weeks" },
  { id: "30", name: "Every month" },
] as const;
type Rhythm = (typeof RHYTHMS)[number]["id"];

/** One thing he is trying to land. With `about.edit` the same panel, filled in. */
export function StartThread({ about, onClose }: OverProps) {
  const { edit } = about;
  const ask = useAsk();
  const run = useWrite();
  const seen = useOpened();
  const [{ data: thread, problem: gone }] = useState(() =>
    edit === undefined
      ? { data: undefined, problem: undefined }
      : ask("get_thread", { thread: edit }),
  );

  const [title, setTitle] = useState(thread?.title ?? "");
  const [people, setPeople] = useChosen(thread?.people.map(({ id }) => id) ?? about.with);
  const [text, setText] = useState(thread?.about ?? "");
  const [organization, setOrganization] = useState<ChosenOrganization | undefined>(() => {
    const { organization: id } = about;
    const start =
      thread?.organization ??
      (id === undefined ? undefined : ask("get_organization", { organization: id }).data);
    return start && { id: start.id, text: start.name };
  });
  const [every, setEvery] = useState(
    () => RHYTHMS.find(({ id }) => Number(id) === thread?.every)?.id,
  );
  const [problem, setProblem] = useState<Problem>();

  const save = () => {
    const input = {
      title: title.trim(),
      with: idsOf(people),
      about: text.trim(),
      ...organizationInput(organization ?? NO_ORGANIZATION),
      every: every ? Number(every) : null,
    };
    const sent =
      edit === undefined
        ? run("start_thread", input, { quiet: true })
        : run("edit_thread", { thread: edit, ...input }, { basedOn: seen, quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };

  const isNew = edit === undefined;
  return (
    <SidePanel
      title={isNew ? "Start a thread" : "Edit the thread"}
      submit={isNew ? "Start" : "Save"}
      disabled={title.trim() === "" || people.length === 0 || gone !== undefined}
      error={wordsOf(problem ?? gone)}
      onClose={onClose}
      onSubmit={save}
    >
      <TextField label="What are you trying to land" value={title} onChange={setTitle} />
      {/* Its people are what changes most in a thread that is there. */}
      <PeopleOf people={people} onChange={setPeople} autoFocus={!isNew} />
      <TextArea
        label="What it is about"
        optional
        value={text}
        onChange={setText}
        placeholder="A line or two is enough."
      />
      {organization && (
        <FormPart title="An organization" onRemove={() => setOrganization(undefined)}>
          <OrganizationOf label="Name" value={organization} onChange={setOrganization} />
        </FormPart>
      )}
      {every && (
        <FormPart title="A rhythm while it is open" onRemove={() => setEvery(undefined)}>
          <ToggleField<Rhythm>
            bare
            label="A rhythm while it is open"
            options={RHYTHMS}
            value={every}
            onChange={setEvery}
          />
        </FormPart>
      )}
      <div className="form-adds">
        {!organization && (
          <Button look="add" onClick={() => setOrganization(NO_ORGANIZATION)}>
            + An organization
          </Button>
        )}
        {!every && (
          <Button look="add" onClick={() => setEvery("14")}>
            + A rhythm while it is open
          </Button>
        )}
      </div>
    </SidePanel>
  );
}
