import type { CSSProperties } from "react";
import { Link } from "react-router";
import { useOver } from "../../frame/useOver";
import { classes } from "../../parts/classes";
import { List } from "../../parts/List";
import type { CalendarPage, DayView, EventView, SlotView } from "../../store";
import { DayNumber, lookOf, weekdayOf } from "./DayGrid";
import { eventItem, firstNames, itemsOf, linkOf, wordsOf } from "./dayItems";
import { Items } from "./Items";

/** A week by the hour. What has no time stands in a row above the hours. */
export function Week({ page }: { readonly page: CalendarPage }) {
  const { title, days, first_hour, last_hour, now } = page;
  const hours = Array.from({ length: last_hour - first_hour + 1 }, (_, at) => first_hour + at);
  return (
    <div className="calendar-week" style={{ "--hours": hours.length } as CSSProperties}>
      <div className="calendar-hours mono" aria-hidden="true">
        <span className="calendar-all-day">all day</span>
        <div>
          {hours.map((hour) => (
            <span key={hour}>{String(hour).padStart(2, "0")}:00</span>
          ))}
        </div>
      </div>
      <List label={title} columns={7}>
        {days.map((day) => (
          <div key={day.on} data-line="" className={classes("calendar-column", lookOf(day))}>
            <p className="calendar-weekday">
              {weekdayOf(day.day)} <DayNumber day={day} />
            </p>
            <div className="calendar-untimed">
              <Items
                short
                items={itemsOf({ ...day, events: day.events.filter(({ at }) => !at) })}
              />
            </div>
            <Hours day={day} now={day.today ? now : undefined} />
          </div>
        ))}
      </List>
    </div>
  );
}

interface HoursProps {
  readonly day: DayView;
  /** How far down the hours now is, on the day it is. */
  readonly now: number | null | undefined;
}

/** The events of a day, each at its time and beside those of the same hour. */
function Hours({ day: { events, slots }, now }: HoursProps) {
  const byId = new Map(events.map((event) => [event.id, event]));
  return (
    <div className="calendar-timed">
      {now != null && (
        <span
          className="calendar-now"
          style={{ "--top": now } as CSSProperties}
          aria-hidden="true"
        />
      )}
      {slots.length > 0 && (
        <ul>
          {slots.map((slot) => {
            const event = byId.get(slot.event);
            return event && <Block key={event.id} event={event} slot={slot} />;
          })}
        </ul>
      )}
    </div>
  );
}

function Block({ event, slot }: { readonly event: EventView; readonly slot: SlotView }) {
  const { linkTo } = useOver();
  const { top, lane, lanes } = slot;
  const words = wordsOf(event);
  return (
    <li
      className="calendar-block"
      data-colour={event.people[0]?.colour ?? undefined}
      style={{ "--top": top, "--lane": lane, "--lanes": lanes } as CSSProperties}
    >
      <Link
        {...linkOf(eventItem(event), linkTo)}
        className={classes(event.state !== "ahead" && "done")}
        title={words}
        aria-label={words}
      >
        <b>{event.what}</b>
        <span>{firstNames(event.people)}</span>
      </Link>
    </li>
  );
}
