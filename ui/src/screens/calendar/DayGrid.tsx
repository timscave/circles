import { Link } from "react-router";
import { useOver } from "../../frame/useOver";
import { classes } from "../../parts/classes";
import { List } from "../../parts/List";
import type { CalendarPage, DayView } from "../../store";
import { itemsOf } from "./dayItems";
import { Items } from "./Items";

/** A month or two weeks: a week to a row, and in each day what it holds. */
export function DayGrid({ page: { view, title, days } }: { readonly page: CalendarPage }) {
  return (
    <div className={classes("calendar-grid", view === "month" ? "month" : "two-weeks")}>
      <div className="calendar-weekdays" aria-hidden="true">
        {days.slice(0, 7).map(({ on, day }) => (
          <span key={on}>{weekdayOf(day)}</span>
        ))}
      </div>
      <List label={title} columns={7}>
        {days.map((day) => (
          <div key={day.on} data-line="" className={classes("calendar-day", lookOf(day))}>
            <DayNumber day={day} />
            <Items items={itemsOf(day)} short={view === "month"} />
          </div>
        ))}
      </List>
    </div>
  );
}

/** `Tue 22 Dec` begins with it. */
export const weekdayOf = (day: string) => day.split(" ")[0];

export const lookOf = ({ past, today, outside }: DayView) =>
  classes(past && "past", today && "today", outside && "outside");

/** The number of a day. It takes the whole of the day that is free, and adds an event on it. */
export function DayNumber({ day: { on, day, number, today } }: { readonly day: DayView }) {
  const { linkTo } = useOver();
  return (
    <Link
      {...linkTo("event", { on })}
      className="calendar-number mono"
      data-line-link=""
      aria-current={today ? "date" : undefined}
      aria-label={`${day}, add an event`}
    >
      {number}
    </Link>
  );
}
