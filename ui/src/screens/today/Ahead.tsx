import { memo } from "react";
import { personAt } from "../../frame/addresses";
import { useOver } from "../../frame/useOver";
import { Line, LineLink } from "../../parts/Line";
import { List } from "../../parts/List";
import { Initials, PeopleLine, Person } from "../../parts/Person";
import { Section } from "../../parts/Section";
import { ThreadTag } from "../../parts/ThreadTag";
import type { LaterView, PersonLine } from "../../store";

const NAMES = new Intl.ListFormat("en-GB");

/** The events and the birthdays through Sunday. */
export const Later = memo(({ later }: { readonly later: readonly LaterView[] }) => {
  const { linkTo } = useOver();
  return (
    <Section title="Later this week">
      <div className="later">
        <List label="Later this week">
          {later.map(({ day, event, birthday, text }) => (
            <Line
              key={event ? event.id : `birthday ${birthday?.id}`}
              lead={
                <span className="later-when mono">
                  <b>{day}</b>
                  {event?.at && <span>{event.at}</span>}
                </span>
              }
              tail={event?.thread && <ThreadTag>{event.thread.title}</ThreadTag>}
            >
              <span className="later-what">
                {birthday && (
                  <>
                    <Initials initials={birthday.initials} colour={birthday.colour} size={20} />
                    <LineLink to={personAt(birthday.id)}>{text}</LineLink>
                  </>
                )}
                {event && (
                  <>
                    <LineLink {...linkTo("event", { edit: event.id })}>
                      <b>{text}</b>
                    </LineLink>
                    <PeopleLine people={event.people} size={20}>
                      {NAMES.format(event.people.map(({ first_name }) => first_name))}
                    </PeopleLine>
                  </>
                )}
              </span>
            </Line>
          ))}
        </List>
      </div>
    </Section>
  );
});

/** Who comes due next. */
export const ComingUp = memo(({ people }: { readonly people: readonly PersonLine[] }) => {
  return (
    <Section title="Coming up">
      <div className="coming-up">
        <List label="Coming up">
          {people.map(({ id, name, initials, colour, ring, next }) => (
            <Line
              key={id}
              look="cell"
              lead={<Person initials={initials} colour={colour} ring={ring ?? null} size={34} />}
              tail={<span className="coming-up-day mono">{next?.day}</span>}
            >
              <LineLink to={personAt(id)}>
                <b>{name}</b>
              </LineLink>
            </Line>
          ))}
        </List>
      </div>
    </Section>
  );
});
