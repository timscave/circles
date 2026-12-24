import { useState } from "react";
import { useNavigate } from "react-router";
import { ChannelField } from "../../fields/ChannelField";
import {
  isSameOrganization,
  OrganizationOf,
  organizationInput,
  organizationThere,
  organizationWords,
} from "../../fields/OrganizationOf";
import { Button } from "../../parts/Button";
import { Dialog, FieldRow } from "../../parts/Form";
import { CardForm } from "../../parts/InPlace";
import { TextArea, TextField } from "../../parts/TextField";
import { CirclesField } from "../../parts/TokensField";
import {
  type PersonView,
  type Problem,
  useOpened,
  usePreview,
  useRead,
  useWrite,
} from "../../store";
import { RhythmField } from "./RhythmField";
import { choiceOf, isSameRhythm, rhythmInput } from "./rhythm";

const textsOf = ({ name, works, city, address, linkedin, how_met }: PersonView) => ({
  name,
  role: works?.title ?? "",
  city,
  address,
  linkedin,
  how_met,
});
type Texts = ReturnType<typeof textsOf>;

interface EditCardProps {
  readonly person: PersonView;
  readonly onClose: () => void;
}

/** The card as fields, and the way to delete someone. */
export function EditCard({ person, onClose }: EditCardProps) {
  const { id, first_name } = person;
  const run = useWrite();
  const seen = useOpened();
  const [start] = useState(() => ({
    texts: textsOf(person),
    organization: organizationThere(person.works?.at),
    circles: person.circles,
    rhythm: choiceOf(person.rhythm),
    channel: person.channel?.channel ?? null,
  }));
  const [texts, setTexts] = useState(start.texts);
  const [organization, setOrganization] = useState(start.organization);
  const [circles, setCircles] = useState(start.circles);
  const [rhythm, setRhythm] = useState(start.rhythm);
  const [channel, setChannel] = useState(start.channel);
  const [problem, setProblem] = useState<Problem>();
  const [isDeleting, setDeleting] = useState(false);

  const areSameCircles =
    circles.length === start.circles.length &&
    circles.every((circle, at) => circle.id === start.circles[at]?.id);
  const isEmpty = rhythm.kind === "days" && rhythm.days === "";
  const newRhythm =
    isEmpty || isSameRhythm(rhythm, start.rhythm)
      ? undefined
      : { person: id, ...rhythmInput(rhythm) };
  const refused = usePreview("set_rhythm", newRhythm).problem;

  const save = () => {
    if (refused) return;
    const names = Object.keys(texts) as (keyof Texts)[];
    const changed = names.filter((name) => texts[name].trim() !== start.texts[name]);
    const edits = {
      ...Object.fromEntries(changed.map((name) => [name, texts[name]])),
      ...(!isSameOrganization(organization, start.organization) && organizationInput(organization)),
      ...(!areSameCircles && { circles: circles.map((circle) => circle.id) }),
      ...(channel !== start.channel && { channel }),
    };
    if (Object.keys(edits).length > 0) {
      const sent = run("edit_person", { person: id, ...edits }, { basedOn: seen, quiet: true });
      if (sent.problem) return setProblem(sent.problem);
    }
    // Not based on what was seen: the edit just before it is later than that.
    const sent = newRhythm && run("set_rhythm", newRhythm, { quiet: true });
    if (sent?.problem) setProblem(sent.problem);
    else onClose();
  };

  const text = (name: keyof Texts) => ({
    value: texts[name],
    onChange: (value: string) => setTexts({ ...texts, [name]: value }),
  });
  return (
    <>
      <CardForm
        label={`Editing ${first_name}`}
        disabled={texts.name.trim() === "" || isEmpty}
        error={organizationWords(refused ?? problem)}
        onClose={onClose}
        onSubmit={save}
        remove={
          <Button look="delete" onClick={() => setDeleting(true)}>
            Delete
          </Button>
        }
      >
        <TextField label="Name" {...text("name")} />
        <TextField label="Role" {...text("role")} />
        <OrganizationOf value={organization} onChange={setOrganization} />
        <Circles value={circles} onChange={setCircles} />
        <RhythmField
          person={person}
          circlesMoved={!areSameCircles}
          value={rhythm}
          onChange={setRhythm}
        />
        <FieldRow>
          <ChannelField value={channel} onChange={setChannel} />
          <TextField label="City" {...text("city")} />
        </FieldRow>
        <TextField label="Address" {...text("address")} />
        <TextField label="LinkedIn" {...text("linkedin")} />
        <TextArea lines={1} label="How you met" {...text("how_met")} />
      </CardForm>
      {isDeleting && <DeletePerson person={person} onClose={() => setDeleting(false)} />}
    </>
  );
}

interface CirclesProps {
  readonly value: PersonView["circles"];
  readonly onChange: (value: PersonView["circles"]) => void;
}

/** Among the circles there are: new ones are made in Settings. */
function Circles({ value, onChange }: CirclesProps) {
  const [typed, setTyped] = useState("");
  const { data } = useRead("list_circles", {});
  const wanted = typed.trim().toLowerCase();
  const options = (data?.circles ?? []).filter(
    ({ id, name }) =>
      value.every((circle) => circle.id !== id) && name.toLowerCase().includes(wanted),
  );
  return (
    <CirclesField
      label="Circles"
      tokens={value}
      onRemove={(id) => onChange(value.filter((circle) => circle.id !== id))}
      typed={typed}
      onType={setTyped}
      options={options}
      onAdd={(id) => onChange([...value, ...options.filter((circle) => circle.id === id)])}
    />
  );
}

/** Asks first, and says what goes with them and what stays. */
function DeletePerson({ person: { id, name }, onClose }: EditCardProps) {
  const run = useWrite();
  const navigate = useNavigate();
  const { result } = usePreview("delete_person", { person: id });
  return (
    <Dialog
      title={`Delete ${name}?`}
      submit="Delete"
      danger
      onClose={onClose}
      onSubmit={async () => {
        await navigate("/people");
        run("delete_person", { person: id });
      }}
    >
      <p>This deletes their card and their profile.</p>
      {result?.notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </Dialog>
  );
}
