import { useState } from "react";
import { useParams } from "react-router";
import { organizationAt, personAt } from "../../frame/addresses";
import { useOver } from "../../frame/useOver";
import { ConversationLine } from "../../lines/ConversationLine";
import { NextWords } from "../../lines/NextWords";
import { PromiseLine } from "../../lines/PromiseLine";
import { Breadcrumb } from "../../parts/Breadcrumb";
import { Button, LinkButton } from "../../parts/Button";
import { Card } from "../../parts/Card";
import { classes } from "../../parts/classes";
import { EmptyState } from "../../parts/EmptyState";
import { Line, LineLink } from "../../parts/Line";
import { List } from "../../parts/List";
import { OrganizationMark } from "../../parts/OrganizationMark";
import { PageHeader } from "../../parts/PageHeader";
import { PeopleLine, Person } from "../../parts/Person";
import { Section } from "../../parts/Section";
import { ThreadTag } from "../../parts/ThreadTag";
import { VirtualList } from "../../parts/VirtualList";
import {
  type ConversationView,
  type EventView,
  type PersonLine,
  type ThreadView,
  useRead,
  useWrite,
} from "../../store";
import { CloseThread } from "./CloseThread";
import "./ThreadPage.css";

const THREADS = "/threads";

/** One thread: who is in it and where each stands, and all that belongs to it. */
export function ThreadPage() {
  const id = Number(useParams().id);
  const { linkTo } = useOver();
  const run = useWrite();
  const [isClosing, setClosing] = useState(false);
  const { data: thread, problem } = useRead("get_thread", { thread: id });
  if (!thread) {
    return (
      <>
        <PageHeader title="Threads" />
        <EmptyState
          title={problem.message}
          action={<LinkButton to={THREADS}>See the threads</LinkButton>}
        />
      </>
    );
  }

  return (
    <>
      <div className="thread-top">
        <Breadcrumb trail={[{ name: "Threads", to: THREADS }, { name: thread.title }]} />
        <LinkButton aria-label={`Edit ${thread.title}`} {...linkTo("thread", { edit: id })}>
          Edit
        </LinkButton>
        {thread.open ? (
          <>
            <Button onClick={() => setClosing(true)}>Close the thread</Button>
            <LinkButton look="main" icon="plus" {...linkTo("log", { thread: id })}>
              Log a conversation
            </LinkButton>
          </>
        ) : (
          <Button onClick={() => run("reopen_thread", { thread: id })}>Open it again</Button>
        )}
      </div>
      <div className="thread-columns">
        <ThreadCard thread={thread} />
        <div className="thread-main">
          <div className="thread-halves">
            <Section title="What it is about">
              <p className={classes("thread-about", !thread.about && "unsaid")}>
                {thread.about || "Nothing written down."}
              </p>
            </Section>
            <Section title="Promises">
              {thread.promises.length > 0 ? (
                <List label="Promises">
                  {thread.promises.map((promise) => (
                    <PromiseLine key={promise.id} promise={promise} short />
                  ))}
                </List>
              ) : (
                <p className="thread-about unsaid">None in this thread.</p>
              )}
            </Section>
          </div>
          <Events thread={thread} />
          <Conversations thread={thread} />
        </div>
      </div>
      {isClosing && <CloseThread thread={thread} onClose={() => setClosing(false)} />}
    </>
  );
}

function ThreadCard({ thread }: { readonly thread: ThreadView }) {
  const { id, title, line, ended, organization, organization_line, people } = thread;
  const { linkTo } = useOver();
  return (
    <Card label={title}>
      <header className="thread-head">
        {ended ? (
          <span className="thread-ended mono">{ended.text}</span>
        ) : (
          <ThreadTag>open</ThreadTag>
        )}
        <h1>{title}</h1>
        <p className="mono">{line}</p>
      </header>
      {ended?.line && (
        <div>
          <h2 className="label">One line to remember</h2>
          <p className="thread-ending">{ended.line}</p>
        </div>
      )}
      {organization && (
        <div>
          <h2 className="label">Organization</h2>
          <Line look="cell" lead={<OrganizationMark initials={organization.initials} />}>
            <LineLink to={organizationAt(organization.id)}>
              <b>{organization.name}</b>
            </LineLink>
            <span className="thread-who">{organization_line}</span>
          </Line>
        </div>
      )}
      <div>
        <h2 className="label">People</h2>
        <List label="People">
          {people.map((person) => (
            <Someone key={person.id} person={person} />
          ))}
        </List>
        <LinkButton look="quiet" {...linkTo("thread", { edit: id })}>
          + Add someone
        </LinkButton>
      </div>
    </Card>
  );
}

/** Someone in it, and how far their next contact is. */
function Someone({ person }: { readonly person: PersonLine }) {
  const { id, name, role, initials, colour, ring, next } = person;
  return (
    <Line
      look="cell"
      lead={<Person initials={initials} colour={colour} ring={ring ?? null} size={36} />}
      tail={next && <NextWords next={next} />}
    >
      <LineLink to={personAt(id)}>
        <b>{name}</b>
      </LineLink>
      <span className="thread-who">{role}</span>
    </Line>
  );
}

const firstNames = (people: EventView["people"]): string =>
  new Intl.ListFormat("en-GB").format(people.map(({ first_name }) => first_name));

/** The ones still ahead. A closed thread has none to add. */
function Events({ thread: { id, open, events } }: { readonly thread: ThreadView }) {
  const { linkTo } = useOver();
  if (!open && events.length === 0) return null;
  return (
    <Section
      title="Events"
      action={
        open && (
          <LinkButton small aria-label="Add an event" {...linkTo("event", { thread: id })}>
            Add
          </LinkButton>
        )
      }
    >
      {events.length > 0 ? (
        <List label="Events">
          {events.map(({ id: event, day, at, what, people }) => (
            <Line
              key={event}
              lead={
                <span className="conversation-when">
                  <LineLink aria-label={`${day}, ${what}`} {...linkTo("event", { edit: event })}>
                    <b className="mono">{day}</b>
                  </LineLink>
                  <span className="mono">{at}</span>
                </span>
              }
              tail={<PeopleLine people={people}>{firstNames(people)}</PeopleLine>}
            >
              <p className="conversation-said">{what}</p>
            </Line>
          ))}
        </List>
      ) : (
        <p className="thread-about unsaid">None ahead.</p>
      )}
    </Section>
  );
}

const keyOf = ({ id }: ConversationView) => id;
const talk = (conversation: ConversationView) => (
  <ConversationLine conversation={conversation} withPeople />
);

/** From everyone in it, the latest first. */
function Conversations({ thread: { id } }: { readonly thread: ThreadView }) {
  const { data } = useRead("list_conversations", { thread: id, limit: 5000 });
  const { total = 0, conversations = [] } = data ?? {};
  return (
    <Section title="Conversations" count={total}>
      {total > 0 ? (
        <VirtualList
          label="Conversations"
          items={conversations}
          keyOf={keyOf}
          line={talk}
          height={62}
        />
      ) : (
        <p className="thread-about unsaid">Nothing said yet.</p>
      )}
    </Section>
  );
}
