import { useMemo } from "react";
import { useOver } from "../../frame/useOver";
import { EmptyState } from "../../parts/EmptyState";
import { Line, LineLink } from "../../parts/Line";
import { Initials, PeopleLine } from "../../parts/Person";
import { ThreadTag } from "../../parts/ThreadTag";
import { VirtualList } from "../../parts/VirtualList";
import type { DayView, PersonRef } from "../../store";
import { type Item, itemsOf, linkOf, namesOf } from "./dayItems";

interface Row {
  readonly key: string;
  readonly item: Item;
  /** Its day, above the first thing of it. */
  readonly day: DayView | undefined;
}

/** An event he told about already is behind him: the list is what is ahead. */
const isToCome = (item: Item) => item.kind !== "event" || item.event.state !== "logged";

const rowsOf = (day: DayView): Row[] =>
  itemsOf(day)
    .filter(isToCome)
    .map((item, at) => ({
      key: `${day.on} ${item.key}`,
      item,
      day: at === 0 ? day : undefined,
    }));

const keyOf = ({ key }: Row) => key;
const line = (row: Row) => <Entry row={row} />;

/** The days from today on that hold something. */
export function Agenda({ days }: { readonly days: readonly DayView[] }) {
  const rows = useMemo(() => days.flatMap(rowsOf), [days]);
  if (rows.length === 0) return <EmptyState title="Nothing is ahead." />;
  return (
    <div className="agenda">
      <VirtualList label="What is ahead" items={rows} keyOf={keyOf} line={line} height={62} />
    </div>
  );
}

function Entry({ row: { item, day } }: { readonly row: Row }) {
  const { linkTo } = useOver();
  const link = linkOf(item, linkTo);
  const event = item.kind === "event" ? item.event : undefined;
  return (
    <>
      {day && (
        <h2 className="agenda-day">
          {day.today ? "Today" : day.day} <span>{day.today ? day.day : day.away}</span>
        </h2>
      )}
      <Line
        lead={
          <span className={`agenda-time mono ${item.kind}`}>
            {item.kind === "promise" ? "due" : event?.at}
          </span>
        }
        tail={event?.thread && <ThreadTag>{event.thread.title}</ThreadTag>}
      >
        <div className={`agenda-line ${item.kind}`}>
          <About item={item} link={link} />
        </div>
      </Line>
    </>
  );
}

const together = (people: readonly PersonRef[]) =>
  new Intl.ListFormat("en-GB").format(people.map(({ first_name }) => first_name));

function About({ item, link }: { readonly item: Item; readonly link: ReturnType<typeof linkOf> }) {
  switch (item.kind) {
    case "event": {
      const { what, people } = item.event;
      return (
        <>
          <LineLink {...link}>{what}</LineLink>
          <PeopleLine people={people} size={20}>
            {namesOf(people, together)}
          </PeopleLine>
        </>
      );
    }
    case "promise":
      return (
        <>
          <LineLink {...link}>{item.promise.what}</LineLink>
          <span className="people-line">{item.promise.who}</span>
        </>
      );
    case "birthday": {
      const { person, text } = item.birthday;
      return (
        <>
          <Initials initials={person.initials} colour={person.colour} size={20} />
          <LineLink {...link}>{text}</LineLink>
        </>
      );
    }
  }
}
