import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import { useOver } from "../../frame/useOver";
import { CircleSquare } from "../../parts/CircleName";
import { classes } from "../../parts/classes";
import { PeopleLine } from "../../parts/Person";
import { ThreadTag } from "../../parts/ThreadTag";
import { firstNames, type Item, linkOf, namesOf, wordsOf } from "./dayItems";

/** How many a day shows before it is opened. */
const SHOWN = 3;

interface ItemsProps {
  readonly items: readonly Item[];
  /** One short line for each, or all there is to tell. */
  readonly short?: boolean;
}

/** What a day holds: the first three, and a count that opens the rest. */
export function Items({ items, short }: ItemsProps) {
  const { linkTo } = useOver();
  const [isOpen, setOpen] = useState(false);
  if (items.length === 0) return null;
  const more = items.length - SHOWN;
  return (
    <ul className={classes("calendar-items", short && "short")}>
      {(isOpen ? items : items.slice(0, SHOWN)).map((item) => {
        const link = linkOf(item, linkTo);
        return (
          <li key={item.key}>
            {short ? <Short item={item} link={link} /> : <Full item={item} link={link} />}
          </li>
        );
      })}
      {more > 0 && (
        <li>
          <button
            type="button"
            className="calendar-more mono"
            aria-expanded={isOpen}
            onClick={() => setOpen(!isOpen)}
          >
            {isOpen ? "Show fewer" : `${more} more`}
          </button>
        </li>
      )}
    </ul>
  );
}

interface ItemProps {
  readonly item: Item;
  readonly link: ReturnType<typeof linkOf>;
}

function Short({ item, link }: ItemProps) {
  const draw = (words: string, look: string, children: ReactNode) => (
    <Link {...link} className={`calendar-short ${look}`} title={words}>
      {children}
    </Link>
  );
  switch (item.kind) {
    case "event": {
      const { event } = item;
      return draw(
        wordsOf(event),
        event.state === "ahead" ? "" : "done",
        <>
          <CircleSquare colour={event.people[0]?.colour} size={7} />
          {event.at && <time>{event.at}</time>} <b>{firstNames(event.people)}</b>{" "}
          <span className="unseen">{event.what}</span>
        </>,
      );
    }
    case "promise":
      return draw(
        `${item.promise.what}. ${item.promise.who}`,
        "promise",
        <b>{item.promise.what}</b>,
      );
    case "birthday":
      return draw(
        item.birthday.text,
        "birthday",
        <>
          <CircleSquare colour={item.birthday.person.colour} size={7} />
          <b>{item.birthday.short}</b>
        </>,
      );
  }
}

function Full({ item, link }: ItemProps) {
  switch (item.kind) {
    case "event": {
      const { at, what, people, thread, state } = item.event;
      return (
        <Link {...link} className={classes("calendar-item", state !== "ahead" && "done")}>
          {at && <time>{at}</time>}
          <b>{what}</b>
          <PeopleLine people={people}>{namesOf(people, firstNames)}</PeopleLine>
          {thread && <ThreadTag>{thread.title}</ThreadTag>}
        </Link>
      );
    }
    case "promise":
      return (
        <Link {...link} className="calendar-item promise">
          <b>{item.promise.what}</b>
          <span>{item.promise.who}</span>
        </Link>
      );
    case "birthday":
      return (
        <Link {...link} className="calendar-item birthday">
          <PeopleLine people={[item.birthday.person]}>{item.birthday.short}</PeopleLine>
        </Link>
      );
  }
}
