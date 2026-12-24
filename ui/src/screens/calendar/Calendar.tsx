import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useOver } from "../../frame/useOver";
import { Button, LinkButton } from "../../parts/Button";
import { EmptyState } from "../../parts/EmptyState";
import { PageHeader } from "../../parts/PageHeader";
import { Segmented } from "../../parts/Segmented";
import { type CalendarPage, type CalendarView, useRead } from "../../store";
import { Agenda } from "./Agenda";
import { DayGrid } from "./DayGrid";
import { Week } from "./Week";
import "./Calendar.css";

const VIEWS = [
  { id: "month", name: "Month" },
  { id: "two_weeks", name: "2 weeks" },
  { id: "week", name: "Week" },
  { id: "list", name: "List" },
] as const;

/** Where the page keeps the view he used last. */
const LAST_VIEW = "circles.calendar.view";
const lastView = (): CalendarView =>
  VIEWS.find(({ id }) => id === localStorage.getItem(LAST_VIEW))?.id ?? "two_weeks";

/** When he sees whom. The day it shows is in the address: Back from a page comes to the same one. */
export function Calendar() {
  const { linkTo } = useOver();
  const [view, setView] = useState(lastView);
  const navigate = useNavigate();
  const { search } = useLocation();
  // The list is what is ahead, so it always starts today.
  const on = view === "list" ? null : new URLSearchParams(search).get("on");
  const { data: page } = useRead("get_calendar", { view, on });
  const everyone = useRead("list_people", { limit: 1 }).data?.everyone;
  const show = (day?: string) =>
    navigate({ search: day ? `?on=${day}` : "" }, { replace: true, preventScrollReset: true });

  if (everyone === 0) {
    return (
      <>
        <PageHeader title="Calendar" />
        <EmptyState
          title="There is nobody to meet yet."
          action={
            <LinkButton look="main" icon="plus" {...linkTo("person")}>
              Add a person
            </LinkButton>
          }
        >
          An event is a time you are with one or more of your people.
        </EmptyState>
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Calendar"
        beside={page && view !== "list" && <Period page={page} onShow={show} />}
      >
        <Segmented
          label="View"
          options={VIEWS}
          value={view}
          onChange={(next) => {
            localStorage.setItem(LAST_VIEW, next);
            setView(next);
          }}
        />
        <LinkButton look="main" icon="plus" {...linkTo("event")}>
          Add an event
        </LinkButton>
      </PageHeader>
      {page && <Days page={page} />}
    </>
  );
}

function Days({ page }: { readonly page: CalendarPage }) {
  if (page.view === "list") return <Agenda days={page.days} />;
  return page.view === "week" ? <Week page={page} /> : <DayGrid page={page} />;
}

interface PeriodProps {
  readonly page: CalendarPage;
  /** Shows the period of a day, or of today. */
  readonly onShow: (day?: string) => void;
}

function Period({ page: { title, previous, next }, onShow }: PeriodProps) {
  return (
    <div className="calendar-period">
      <Button aria-label="Earlier" onClick={() => onShow(previous)}>
        ‹
      </Button>
      <b aria-live="polite">{title}</b>
      <Button aria-label="Later" onClick={() => onShow(next)}>
        ›
      </Button>
      <Button onClick={() => onShow()}>Today</Button>
    </div>
  );
}
