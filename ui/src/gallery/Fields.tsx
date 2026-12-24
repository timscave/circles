import { useState } from "react";
import { Checkbox } from "../parts/Checkbox";
import { ColourField } from "../parts/ColourField";
import type { CircleColour } from "../parts/colours";
import { DateField, DateTimeField } from "../parts/DateField";
import { MonthField } from "../parts/MonthField";
import { OrganizationMark } from "../parts/OrganizationMark";
import { Initials } from "../parts/Person";
import { ToggleField } from "../parts/Segmented";
import { Menu, Select } from "../parts/Select";
import { SuggestField } from "../parts/SuggestField";
import { TextArea, TextField } from "../parts/TextField";
import { CirclesField, PeopleField, TokensField } from "../parts/TokensField";
import { Section } from "./Section";
import { CIRCLES, fitting, ORGANIZATIONS, PEOPLE, type SamplePerson } from "./sample";

/** People who can be put in and taken out, as a form would hold them. */
export function With({ autoFocus }: { readonly autoFocus?: boolean }) {
  const [people, setPeople] = useState<readonly SamplePerson[]>(PEOPLE.slice(0, 1));
  const [typed, setTyped] = useState("");
  const others = PEOPLE.filter((one) => !people.includes(one));
  return (
    <PeopleField
      label="With"
      tokens={people}
      typed={typed}
      onType={setTyped}
      options={fitting(others, typed).slice(0, 5)}
      onAdd={(id) => setPeople([...people, ...PEOPLE.filter((one) => one.id === id)])}
      onRemove={(id) => setPeople(people.filter((one) => one.id !== id))}
      onNew={() => {}}
      autoFocus={autoFocus}
    />
  );
}

export function PartOf() {
  const threads = [
    { id: 1, name: "Spring concert" },
    { id: 2, name: "New oven" },
  ];
  const [chosen, setChosen] = useState<readonly (typeof threads)[number][]>(threads.slice(0, 1));
  const [typed, setTyped] = useState("");
  return (
    <TokensField
      label="Part of"
      optional
      limit={1}
      words="A thread"
      tokens={chosen}
      typed={typed}
      onType={setTyped}
      options={fitting(threads, typed)}
      onAdd={(id) => setChosen(threads.filter((one) => one.id === id))}
      onRemove={() => setChosen([])}
    />
  );
}

export function How() {
  const [how, setHow] = useState("call");
  return (
    <ToggleField
      label="How"
      value={how}
      onChange={setHow}
      options={[
        { id: "call", name: "Call" },
        { id: "person", name: "In person" },
        { id: "message", name: "Message" },
        { id: "email", name: "Email" },
      ]}
    />
  );
}

export function When() {
  const [day, setDay] = useState("2026-12-24");
  return (
    <DateField
      label="When"
      value={day}
      text={day === "2026-12-24" ? "Today" : day}
      onChange={setDay}
    />
  );
}

function Months() {
  const [from, setFrom] = useState("2026-11");
  const [until, setUntil] = useState("");
  return (
    <>
      <MonthField label="From" value={from} onChange={setFrom} />
      <MonthField label="To" value={until} onChange={setUntil} empty="Now" />
    </>
  );
}

function Moment() {
  const [[day, time], setMoment] = useState(["2026-12-24", "10:00"]);
  return (
    <DateTimeField
      label="When"
      day={day ?? ""}
      time={time ?? ""}
      text={`${day} · ${time}`}
      onChange={(...moment) => setMoment(moment)}
    />
  );
}

function Circles() {
  const [circles, setCircles] = useState(CIRCLES.slice(0, 1));
  const [typed, setTyped] = useState("");
  return (
    <CirclesField
      label="Circles"
      tokens={circles}
      typed={typed}
      onType={setTyped}
      options={fitting(
        CIRCLES.filter((one) => !circles.includes(one)),
        typed,
      )}
      onAdd={(id) => setCircles([...circles, ...CIRCLES.filter((one) => one.id === id)])}
      onRemove={(id) => setCircles(circles.filter((one) => one.id !== id))}
    />
  );
}

function Organization() {
  const [text, setText] = useState("");
  const options = fitting(ORGANIZATIONS, text).map((one) => ({
    ...one,
    mark: <OrganizationMark initials={one.initials} size={28} />,
  }));
  return (
    <SuggestField
      label="Organization"
      value={text}
      onChange={setText}
      options={text === "" ? [] : options}
      onPick={({ name }) => setText(name)}
      onNew={setText}
    />
  );
}

function NameThatExists() {
  const [text, setText] = useState("");
  const options = fitting(PEOPLE, text).map((one) => ({
    ...one,
    mark: <Initials initials={one.initials} colour={one.colour} size={22} />,
  }));
  return (
    <SuggestField
      label="Name"
      value={text}
      onChange={setText}
      options={text.length < 3 ? [] : options}
      onPick={({ name }) => setText(name)}
      warning="Already in People"
    />
  );
}

export function Fields() {
  const [text, setText] = useState("");
  const [name, setName] = useState("Lea Petit");
  const [channel, setChannel] = useState("email");
  const [kept, setKept] = useState(true);
  const [colour, setColour] = useState<CircleColour>("ochre");
  const [may, setMay] = useState("record");
  return (
    <Section name="Fields" wide>
      <div className="gallery-fields">
        <TextField label="Name" value={name} onChange={setName} />
        <TextField label="Role" optional value={text} onChange={setText} />
        <TextField
          label="Name"
          value={name}
          onChange={setName}
          error="This name is taken. Add a word to it."
        />
        <Select
          label="Best channel"
          value={channel}
          onChange={setChannel}
          options={[
            { id: "email", name: "Email" },
            { id: "call", name: "Call" },
            { id: "message", name: "Message" },
          ]}
        />
        <With />
        <PartOf />
        <Circles />
        <Organization />
        <NameThatExists />
        <How />
        <When />
        <Moment />
        <Months />
        <TextArea
          label="What was said"
          value={text}
          onChange={setText}
          placeholder="A line or two is enough."
        />
        <TextArea label="One line to remember" optional value={text} onChange={setText} lines={2} />
        <ColourField label="Colour" value={colour} onChange={setColour} />
        <Menu
          label="What Notes may do"
          value={may}
          onChange={setMay}
          options={[
            { id: "record", name: "Reads and records" },
            { id: "read", name: "Reads only" },
          ]}
        />
        <Checkbox label="No rhythm" checked={kept} onChange={setKept} />
        <Checkbox
          label="Send the seed list"
          detail="you · by 24 Dec"
          checked={kept}
          onChange={setKept}
        />
      </div>
    </Section>
  );
}
