import { useLocation, useParams } from "react-router";
import { circleAt, personAt, profileAt } from "../../frame/addresses";
import { useOver } from "../../frame/useOver";
import { Button, LinkButton, OutsideButton } from "../../parts/Button";
import { CardPage } from "../../parts/CardPage";
import { EmptyState } from "../../parts/EmptyState";
import { useInPlace } from "../../parts/InPlace";
import { PageHeader } from "../../parts/PageHeader";
import { Tabs } from "../../parts/Tabs";
import { useRead } from "../../store";
import { AboutTab } from "./AboutTab";
import { BetweenYou } from "./BetweenYou";
import { EditCard } from "./EditCard";
import { PersonCard } from "./PersonCard";

const PEOPLE = { name: "People", to: "/people" };

/** Someone: a card, and what is between them and him. */
export function PersonPage() {
  const { id } = useParams();
  // Another person is another page: a form that was open does not stay.
  return <Page key={id} id={Number(id)} />;
}

function Page({ id }: { readonly id: number }) {
  const { data: person } = useRead("get_person", { person: id });
  const { linkTo } = useOver();
  const { search } = useLocation();
  const { isOpen, opener, close } = useInPlace();
  if (!person) {
    return (
      <>
        <PageHeader title={PEOPLE.name} />
        <EmptyState
          title="This person is not in your address book."
          action={<LinkButton to={PEOPLE.to}>See everyone</LinkButton>}
        />
      </>
    );
  }
  const { name, first_name, circles, channel } = person;
  const isAbout = new URLSearchParams(search).get("tab") === "about";
  const [circle] = circles;
  return (
    <CardPage
      trail={[
        PEOPLE,
        ...(circle ? [{ name: circle.name, to: circleAt(circle.id) }] : []),
        { name },
      ]}
      actions={
        <>
          <Button aria-label={`Edit ${name}`} {...opener}>
            Edit
          </Button>
          {channel?.link && (
            <OutsideButton icon="open-link" href={channel.link}>
              Open {channel.name}
            </OutsideButton>
          )}
          <LinkButton look="main" icon="plus" {...linkTo("log", { with: [id] })}>
            Log a conversation
          </LinkButton>
        </>
      }
      card={isOpen ? <EditCard person={person} onClose={close} /> : <PersonCard person={person} />}
    >
      <Tabs
        label="Sections"
        tabs={[
          { name: "Between you", to: personAt(id) },
          { name: `About ${first_name}`, to: profileAt(id) },
        ]}
        current={isAbout ? profileAt(id) : personAt(id)}
      />
      {isAbout ? <AboutTab person={person} /> : <BetweenYou person={person} />}
    </CardPage>
  );
}
