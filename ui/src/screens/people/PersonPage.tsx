import { useParams } from "react-router";
import { circleAt, personAt } from "../../frame/addresses";
import { useOver } from "../../frame/useOver";
import { LinkButton, OutsideButton } from "../../parts/Button";
import { CardPage } from "../../parts/CardPage";
import { EmptyState } from "../../parts/EmptyState";
import { Tabs } from "../../parts/Tabs";
import { useRead } from "../../store";
import { BetweenYou } from "./BetweenYou";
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
  if (!person) {
    return (
      <EmptyState
        title="This person is not in your address book."
        action={<LinkButton to={PEOPLE.to}>See everyone</LinkButton>}
      />
    );
  }
  const { name, circles, channel } = person;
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
      card={<PersonCard person={person} />}
    >
      <Tabs
        label="Sections"
        tabs={[{ name: "Between you", to: personAt(id) }]}
        current={personAt(id)}
      />
      <BetweenYou person={person} />
    </CardPage>
  );
}
