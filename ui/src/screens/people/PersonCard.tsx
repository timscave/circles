import { organizationAt, personAt, threadAt } from "../../frame/addresses";
import { Button, OutsideLink, TextLink } from "../../parts/Button";
import { Card, CardDates, CardHead, type Fact, Facts } from "../../parts/Card";
import { CircleName } from "../../parts/CircleName";
import { useInPlace } from "../../parts/InPlace";
import { Person } from "../../parts/Person";
import { Via } from "../../profile/Via";
import { type PersonView, type PlaceView, useDay, useWrite } from "../../store";
import { RhythmForm } from "./RhythmForm";

/** Someone on their page: who they are, when they talked and talk next, and how to reach them. */
export function PersonCard({ person }: { readonly person: PersonView }) {
  const { name, initials, colour, ring, circles, via } = person;
  return (
    <Card label={name}>
      <CardHead
        mark={<Person initials={initials} colour={colour} ring={ring ?? null} size={76} />}
        name={name}
      >
        <Works person={person} />
        {circles.map((circle) => (
          <CircleName key={circle.id} colour={circle.colour} name={circle.name} />
        ))}
        <Via agent={via} />
      </CardHead>
      <Dates person={person} />
      <Facts facts={factsOf(person)} />
    </Card>
  );
}

function Works({ person: { works } }: { readonly person: PersonView }) {
  if (!works) return null;
  const { title, at } = works;
  return (
    <span>
      {title}
      {title && at && ", "}
      {at && <Place at={at} />}
    </span>
  );
}

/** An organization, as a link while it is there. */
function Place({ at: { name, organization } }: { readonly at: PlaceView }) {
  return organization ? <TextLink to={organizationAt(organization)}>{name}</TextLink> : name;
}

function Dates({ person }: { readonly person: PersonView }) {
  const { id, last, next, ring, rhythm, a_week_later } = person;
  const run = useWrite();
  const { isOpen, opener, close } = useInPlace();
  const event = next?.event;
  const eventDay = useDay(event ? next.on : "");
  return (
    <CardDates
      dates={[
        last
          ? { label: "Last talked", value: last.day, detail: last.how_text.toLowerCase() }
          : { label: "Last talked", value: "Not yet" },
        ...(next
          ? [
              {
                label: "Next contact",
                value: eventDay || next.day,
                detail: event?.at ?? next.delay,
                ...(event
                  ? { note: event.with ? `${event.what}, with ${event.with}` : event.what }
                  : ring && ring.state !== "ahead" && { tone: ring.state }),
                action: a_week_later && (
                  <Button small onClick={() => run("wait_a_week", { person: id })}>
                    Wait a week
                  </Button>
                ),
              },
            ]
          : []),
        {
          label: "Rhythm",
          value: rhythm.text,
          detail: rhythm.from || undefined,
          action: (
            <Button small aria-label="Change the rhythm" {...opener}>
              Change
            </Button>
          ),
          form: isOpen && <RhythmForm person={person} onClose={close} />,
        },
      ]}
    />
  );
}

/** What is known of them, and nothing for what is not. */
function factsOf(person: PersonView): readonly Fact[] {
  const { threads, channel, address, city, linkedin, linkedin_link, how_met, how_met_parts } =
    person;
  const all: readonly (Fact | false)[] = [
    threads.length > 0 && {
      label: threads.length > 1 ? "Threads" : "Thread",
      value: threads.map(({ id, title }) => (
        <div key={id}>
          <TextLink to={threadAt(id)}>{title}</TextLink>
        </div>
      )),
    },
    !!channel && { label: "Best channel", value: channel.name },
    address !== "" && { label: "Address", value: address },
    city !== "" && { label: "City", value: city },
    linkedin !== "" && {
      label: "LinkedIn",
      value: linkedin_link ? <OutsideLink href={linkedin_link}>{linkedin}</OutsideLink> : linkedin,
    },
    how_met !== "" && {
      label: "How you met",
      value: how_met_parts.map(({ text, person: someone }, at) =>
        someone ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: a part has nothing else, and none moves
          <TextLink key={at} to={personAt(someone)}>
            {text}
          </TextLink>
        ) : (
          text
        ),
      ),
    },
  ];
  return all.filter((fact) => fact !== false);
}
