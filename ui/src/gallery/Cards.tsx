import { Button, TextLink } from "../parts/Button";
import { Card, CardDates, CardHead, Facts } from "../parts/Card";
import { CircleName } from "../parts/CircleName";
import { CardForm, InPlaceForm, useInPlace } from "../parts/InPlace";
import { OrganizationMark } from "../parts/OrganizationMark";
import { Person } from "../parts/Person";
import { Select } from "../parts/Select";
import { TextArea, TextField } from "../parts/TextField";
import { Section } from "./Section";

const nothing = () => {};

/** The card, which a button turns into fields. */
function Editing() {
  const { isOpen, opener, close } = useInPlace();
  if (!isOpen) return <Button {...opener}>Edit the card</Button>;
  return (
    <CardForm
      label="Editing Lea"
      onClose={close}
      onSubmit={close}
      remove={<Button look="delete">Delete</Button>}
    >
      <TextField label="Name" value="Lea Petit" onChange={nothing} />
      <Select
        label="Best channel"
        value="email"
        onChange={nothing}
        options={[{ id: "email", name: "Email" }]}
      />
    </CardForm>
  );
}

/** One text, which becomes a form where it stands. */
function KeepInMind() {
  const { isOpen, opener, close } = useInPlace();
  if (!isOpen) return <Button {...opener}>Edit in place</Button>;
  return (
    <InPlaceForm
      label="Keep in mind"
      note={
        <>
          Next contact stays <b>5 Jan</b>
        </>
      }
      error="That is on the profile already."
      onClose={close}
      onSubmit={close}
      remove={<Button look="quiet">Remove</Button>}
    >
      <TextArea label="Keep in mind" value="She bakes at night." onChange={nothing} />
    </InPlaceForm>
  );
}

export function Cards() {
  return (
    <Section name="Card" top>
      <Card label="Lea Petit">
        <CardHead
          mark={
            <Person initials="LP" colour="blue" ring={{ state: "ahead", share: 0.93 }} size={76} />
          }
          name="Lea Petit"
        >
          <span>
            Baker, <TextLink to="/gallery">Corner Bakery</TextLink>
          </span>
          <CircleName colour="blue" name="Work" />
        </CardHead>
        <CardDates
          dates={[
            { label: "Last talked", value: "24 Nov", detail: "in person" },
            {
              label: "Next contact",
              value: "Thu 24 Dec",
              detail: "10:00",
              note: "Tasting, with Tom",
            },
            {
              label: "Rhythm",
              value: "Every 30 days",
              detail: "from Work",
              action: <Button small>Change</Button>,
            },
          ]}
        />
        <Facts
          facts={[
            { label: "Best channel", value: "Email" },
            { label: "City", value: "Ghent" },
            { label: "How you met", value: "Introduced by Tom Weiss at the summer market, 2026" },
          ]}
        />
      </Card>
      <Card label="Corner Bakery">
        <CardHead mark={<OrganizationMark initials="CB" size={62} />} name="Corner Bakery">
          Bakery · Ghent
        </CardHead>
        <CardDates dates={[{ label: "Last talked", value: "2 Dec", detail: "with Lea" }]} />
        <Facts facts={[{ label: "Kind", value: "Company" }]} />
      </Card>
      <Editing />
      <KeepInMind />
    </Section>
  );
}
