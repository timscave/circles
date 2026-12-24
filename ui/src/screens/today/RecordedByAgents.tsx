import { memo } from "react";
import { RemoveButton } from "../../fields/RemoveButton";
import { organizationAt, personAt } from "../../frame/addresses";
import { useOver } from "../../frame/useOver";
import { Button, LinkButton } from "../../parts/Button";
import { Line, LineLink } from "../../parts/Line";
import { List } from "../../parts/List";
import { OrganizationMark } from "../../parts/OrganizationMark";
import { Initials } from "../../parts/Person";
import { Section } from "../../parts/Section";
import { type Recorded, useWrite } from "../../store";

interface RecordedByAgentsProps {
  readonly recorded: readonly Recorded[];
}

/** What agents recorded, until he has seen it. */
export const RecordedByAgents = memo(({ recorded }: RecordedByAgentsProps) => {
  const run = useWrite();
  // Only what he sees: an agent may be recording more at this moment.
  const check = () => run("mark_checked", { records: recorded.map(({ id }) => id) });
  return (
    <Section
      title="Recorded by your agents"
      action={
        <Button small onClick={check}>
          Mark all as checked
        </Button>
      }
    >
      <div className="recorded">
        <List label="Recorded by your agents">
          {recorded.map((one) => (
            <RecordedLine key={one.id} recorded={one} />
          ))}
        </List>
      </div>
    </Section>
  );
});

function RecordedLine({ recorded }: { readonly recorded: Recorded }) {
  const { entity, id, title, people, organization, agent, when, text, news } = recorded;
  const { linkTo } = useOver();
  const run = useWrite();
  const [person] = people;
  const page = organization ? organizationAt(organization.id) : personAt(person?.id ?? id);
  const edit =
    entity === "conversation"
      ? linkTo("log", { edit: id })
      : entity === "event" || entity === "promise"
        ? linkTo(entity, { edit: id })
        : { to: page };
  return (
    <Line
      lead={
        organization ? (
          <OrganizationMark initials={organization.initials} size={28} />
        ) : (
          person && <Initials initials={person.initials} colour={person.colour} size={30} square />
        )
      }
    >
      <div className="recorded-top">
        <LineLink to={page}>
          <b>{title}</b>
        </LineLink>
        <LinkButton small aria-label={`Edit: ${title}`} {...edit}>
          Edit
        </LinkButton>
        <RemoveButton
          look="outline"
          what={title}
          onRemove={() => run("remove_recorded", { record: id })}
        />
      </div>
      <p className="recorded-meta mono">
        {agent} · {when}
      </p>
      {text && <p>{text}</p>}
      {news.map((line) => (
        <p key={line} className="recorded-news">
          {line}
        </p>
      ))}
    </Line>
  );
}
