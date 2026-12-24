import { useState } from "react";
import { wordsOf } from "../../fields/wordsOf";
import { threadAt } from "../../frame/addresses";
import { Button, OutsideLink, TextLink } from "../../parts/Button";
import { Card, CardDates, CardHead, type Fact, Facts } from "../../parts/Card";
import { InPlaceForm, useInPlace } from "../../parts/InPlace";
import { OrganizationMark } from "../../parts/OrganizationMark";
import { TextField } from "../../parts/TextField";
import { NamedText } from "../../profile/NamedText";
import { Via } from "../../profile/Via";
import { type OrganizationView, type Problem, useOpened, useWrite } from "../../store";

interface OrganizationProps {
  readonly organization: OrganizationView;
}

/** An organization on its page: what it is, and when he talked with its people and talks next. */
export function OrganizationCard({ organization }: OrganizationProps) {
  const { name, initials, line, via } = organization;
  const { isOpen, opener, close } = useInPlace();
  return (
    <Card label={name}>
      <CardHead mark={<OrganizationMark initials={initials} size={62} />} name={name}>
        {line}
        <Via agent={via} />
      </CardHead>
      {!isOpen && (
        <div className="organization-details">
          <Button small {...opener}>
            Edit details
          </Button>
        </div>
      )}
      <Dates organization={organization} />
      <Facts facts={factsOf(organization, isOpen)} />
      {isOpen && <DetailsForm organization={organization} onClose={close} />}
    </Card>
  );
}

function Dates({ organization: { last_talked, next_contact } }: OrganizationProps) {
  return (
    <CardDates
      dates={[
        last_talked
          ? {
              label: "Last talked",
              value: last_talked.day,
              detail: `with ${last_talked.with.first_name}`,
            }
          : { label: "Last talked", value: "Never" },
        ...(next_contact
          ? [
              {
                label: "Next contact",
                value: next_contact.day,
                detail: [next_contact.with.first_name, next_contact.at].filter(Boolean).join(", "),
              },
            ]
          : []),
      ]}
    />
  );
}

/** What is known of it, and nothing for what is not. The form stands for the ones it changes. */
function factsOf(organization: OrganizationView, isEditing: boolean): readonly Fact[] {
  const { threads, kind_text, size, website, website_link, address, why_here } = organization;
  const { linkedin, linkedin_link } = organization;
  const all: readonly (Fact | false)[] = [
    threads.length > 0 && {
      label: threads.length > 1 ? "Threads" : "Thread",
      value: threads.map(({ id, title }) => (
        <div key={id}>
          <TextLink to={threadAt(id)}>{title}</TextLink>
        </div>
      )),
    },
    { label: "Kind", value: kind_text },
    !isEditing && size !== "" && { label: "Size", value: size },
    website !== "" && {
      label: "Website",
      value: website_link ? <OutsideLink href={website_link}>{website}</OutsideLink> : website,
    },
    !isEditing &&
      linkedin !== "" && {
        label: "LinkedIn",
        value: linkedin_link ? (
          <OutsideLink href={linkedin_link}>{linkedin}</OutsideLink>
        ) : (
          linkedin
        ),
      },
    !isEditing && address !== "" && { label: "Address", value: address },
    why_here.length > 0 && {
      label: "Why it is here",
      value: (
        <span className="organization-why">
          <NamedText parts={why_here} />
        </span>
      ),
    },
  ];
  return all.filter((fact) => fact !== false);
}

interface DetailsFormProps extends OrganizationProps {
  readonly onClose: () => void;
}

/** What the short panel does not ask. */
function DetailsForm({ organization, onClose }: DetailsFormProps) {
  const run = useWrite();
  const seen = useOpened();
  const [there] = useState(organization);
  const [size, setSize] = useState(there.size);
  const [linkedin, setLinkedin] = useState(there.linkedin);
  const [address, setAddress] = useState(there.address);
  const [problem, setProblem] = useState<Problem>();

  const save = () => {
    const isSame = size === there.size && linkedin === there.linkedin && address === there.address;
    if (isSame) return onClose();
    const input = { organization: there.id, size, linkedin, address };
    const sent = run("edit_organization", input, { basedOn: seen, quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };
  return (
    <InPlaceForm label="Edit details" error={wordsOf(problem)} onClose={onClose} onSubmit={save}>
      <TextField label="Size" value={size} onChange={setSize} placeholder="About 300 people" />
      <TextField label="LinkedIn" value={linkedin} onChange={setLinkedin} />
      <TextField label="Address" value={address} onChange={setAddress} />
    </InPlaceForm>
  );
}
