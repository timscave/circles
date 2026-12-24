import { memo, useCallback, useState } from "react";
import { useOver } from "../../frame/useOver";
import { namesOf } from "../../lines/namesOf";
import { PromiseLine } from "../../lines/PromiseLine";
import { LinkButton } from "../../parts/Button";
import { EmptyState } from "../../parts/EmptyState";
import { List } from "../../parts/List";
import { PageHeader } from "../../parts/PageHeader";
import { Section } from "../../parts/Section";
import { type CountsView, type PromiseView, useRead } from "../../store";
import { ComingUp, Later } from "./Ahead";
import { RecordedByAgents } from "./RecordedByAgents";
import { ToContactList, ToMeetList } from "./Talks";
import "./Today.css";

const figuresOf = (counts: CountsView) => [
  { count: counts.to_meet, words: "to meet" },
  { count: counts.to_contact, words: "to contact" },
  {
    count: counts.promises_to_keep,
    words: counts.promises_to_keep === 1 ? "promise to keep" : "promises to keep",
  },
  { count: counts.promised_to_you, words: "promised to you" },
];

/** How many people to contact are asked for and drawn, and how many more each time. */
const SOME = 50;

/**
 * The screen the app opens on: who to meet, who to contact, and what is due this week. Each part is
 * drawn again only when it is another one.
 */
export function Today() {
  const [limit, setLimit] = useState(SOME);
  const { data } = useRead("get_today", { limit });
  const more = useCallback(() => setLimit((before) => before + SOME), []);
  if (!data) return null;
  const { day, counts, to_meet, to_contact, later, coming_up, promises, recorded } = data;

  return (
    <>
      <PageHeader title="Today" note={day} figures={figuresOf(counts)} />
      <div className="today-columns">
        <div className="today-lists">
          {to_meet.length > 0 && <ToMeetList meetings={to_meet} />}
          {to_contact.length > 0 && (
            <ToContactList people={to_contact} total={counts.to_contact} onMore={more} />
          )}
          {counts.beside_today === 0 && <NobodyToday />}
          {later.length > 0 && <Later later={later} />}
          {coming_up.length > 0 && <ComingUp people={coming_up} />}
        </div>
        <div className="today-side">
          {promises.length > 0 && <DueThisWeek promises={promises} />}
          {recorded.length > 0 && <RecordedByAgents recorded={recorded} />}
        </div>
      </div>
    </>
  );
}

function NobodyToday() {
  const everyone = useRead("list_people", { limit: 0 }).data?.everyone;
  const { linkTo } = useOver();
  if (everyone) return <EmptyState title="Nobody to meet or to contact today." />;
  return (
    <EmptyState
      title="You know nobody here yet."
      action={
        <LinkButton look="main" icon="plus" {...linkTo("person")}>
          Add a person
        </LinkButton>
      }
    >
      Today says who to contact and what you promised them.
    </EmptyState>
  );
}

interface DueThisWeekProps {
  readonly promises: readonly PromiseView[];
}

const DueThisWeek = memo(({ promises }: DueThisWeekProps) => {
  return (
    <Section title="Promises due this week">
      <div className="due-this-week">
        <List label="Promises due this week">
          {promises.map((promise) => {
            const names = namesOf(promise.people);
            return (
              <PromiseLine key={promise.id} promise={promise}>
                {promise.owes === "you" ? `You, for ${names}` : `${names}, for you`}
              </PromiseLine>
            );
          })}
        </List>
      </div>
    </Section>
  );
});
