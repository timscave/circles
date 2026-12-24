import { memo, type ReactNode } from "react";
import { Link } from "react-router";
import { personAt } from "../../frame/addresses";
import { useOver } from "../../frame/useOver";
import { MoreButton } from "../../lines/MoreButton";
import { Button, LinkButton, TextLink } from "../../parts/Button";
import { PromiseBox } from "../../parts/Checkbox";
import { Line, LineLink } from "../../parts/Line";
import { List } from "../../parts/List";
import { Person } from "../../parts/Person";
import { Section } from "../../parts/Section";
import { ThreadTag } from "../../parts/ThreadTag";
import { VirtualList } from "../../parts/VirtualList";
import {
  type ConversationView,
  type Meeting,
  type PersonLine,
  type ThreadRef,
  type ToBringUp,
  type ToContact,
  useWrite,
} from "../../store";

interface TalkLineProps {
  /** Who it is with: one person, or all who come to an event. */
  readonly people: readonly PersonLine[];
  readonly last?: ConversationView | null | undefined;
  readonly promises: readonly ToBringUp[];
  readonly threads: readonly ThreadRef[];
  readonly tail: ReactNode;
  /** Under the pointer. */
  readonly actions?: ReactNode;
  /** At the end of the text. */
  readonly children?: ReactNode;
}

const between = (index: number, count: number) =>
  index === 0 ? "" : index === count - 1 ? " and " : ", ";

/** Somebody he is about to talk to: what was last said, and what he promised. */
function TalkLine(props: TalkLineProps) {
  const { people, last, promises, threads, tail, actions, children } = props;
  const run = useWrite();
  const [first] = people;
  if (!first) return null;
  return (
    <Line
      look="page"
      lead={
        <Person
          initials={first.initials}
          colour={first.colour}
          ring={first.ring ?? null}
          size={50}
        />
      }
      tail={tail}
      actions={actions}
    >
      <p className="talk-who">
        <b>
          {people.map(({ id, name }, index) => (
            <span key={id}>
              {between(index, people.length)}
              {index === 0 ? (
                <LineLink to={personAt(id)}>{name}</LineLink>
              ) : (
                <TextLink to={personAt(id)}>{name}</TextLink>
              )}
            </span>
          ))}
        </b>
        {people.length === 1 && first.role && <span className="talk-role">{first.role}</span>}
        {threads.map(({ id, title }) => (
          <ThreadTag key={id}>{title}</ThreadTag>
        ))}
      </p>
      <p className="talk-last">
        {last ? (
          <>
            <span className="mono">{last.day}</span>
            {last.said || <span className="unsaid">Nothing written down.</span>}
          </>
        ) : (
          <span className="unsaid">You have not talked yet.</span>
        )}
      </p>
      {promises.map(({ id, line }) => (
        <p key={id} className="talk-promise">
          <PromiseBox
            label={line}
            state="open"
            onChange={() => run("keep_promise", { promise: id })}
          />
          {line}
        </p>
      ))}
      {children}
    </Line>
  );
}

export const ToMeetList = memo(({ meetings }: { readonly meetings: readonly Meeting[] }) => {
  const { linkTo } = useOver();
  const run = useWrite();
  return (
    <Section title="Today you meet">
      <List label="Today you meet">
        {meetings.map(({ event, ...talk }) => {
          const { id, what, at, ended } = event;
          return (
            <TalkLine
              key={id}
              {...talk}
              tail={
                <span className="talk-when">
                  <b className={ended ? undefined : "today"}>{ended ?? at ?? "Today"}</b>
                  <Link {...linkTo("event", { edit: id })} className="mono">
                    {what}
                  </Link>
                </span>
              }
            >
              {ended && (
                <p className="talk-after">
                  <LinkButton
                    small
                    look="main"
                    aria-label={`Log how it went: ${what}`}
                    {...linkTo("log", { event: id })}
                  >
                    Log how it went
                  </LinkButton>
                  <Button
                    small
                    aria-label={`It did not happen: ${what}`}
                    onClick={() => run("event_did_not_happen", { event: id })}
                  >
                    It did not happen
                  </Button>
                </p>
              )}
            </TalkLine>
          );
        })}
      </List>
    </Section>
  );
});

interface ToContactListProps {
  /** The most late first. */
  readonly people: readonly ToContact[];
  /** How many there are with the ones that were not asked for. */
  readonly total: number;
  readonly onMore: () => void;
}

const idOf = ({ id }: ToContact) => id;
const contactLine = (person: ToContact) => <ContactLine person={person} />;

export const ToContactList = memo(({ people, total, onMore }: ToContactListProps) => {
  return (
    <Section title="To contact">
      <VirtualList label="To contact" items={people} keyOf={idOf} line={contactLine} height={90} />
      {total > people.length && (
        <MoreButton onMore={onMore}>{`Show more of the ${total} people`}</MoreButton>
      )}
    </Section>
  );
});

function ContactLine({ person }: { readonly person: ToContact }) {
  const { linkTo } = useOver();
  const run = useWrite();
  const { id, name, next, last, promises, threads } = person;
  return (
    <TalkLine
      people={[person]}
      last={last}
      promises={promises}
      threads={threads}
      tail={
        next && (
          <span className="talk-when">
            <b className={next.late > 0 ? "late" : "today"}>{next.delay}</b>
            <span className="mono">due {next.day}</span>
          </span>
        )
      }
      actions={
        <>
          <LinkButton
            small
            look="main"
            aria-label={`Log a conversation with ${name}`}
            {...linkTo("log", { with: [id] })}
          >
            Log a conversation
          </LinkButton>
          <Button
            small
            aria-label={`Wait a week: ${name}`}
            onClick={() => run("wait_a_week", { person: id })}
          >
            Wait a week
          </Button>
        </>
      }
    />
  );
}
