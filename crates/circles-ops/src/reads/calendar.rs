use circles_core::{CalendarView, Date, Day, Id, calendar, format, names as words};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::define_read;
use crate::names;
use crate::views::{ConversationView, EventView, PersonRef, PromiseView};
use crate::{Context, Problem};

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetCalendarInput {
    /// `month`, `two_weeks`, `week`, or `list` for only the days that hold something.
    #[serde(default)]
    pub view: CalendarView,
    /// A day of the period. Today when it is not said.
    #[serde(default)]
    pub on: Option<Date>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct CalendarPage {
    pub view: CalendarView,
    /// `21 Dec – 3 Jan`.
    pub title: String,
    pub today: Date,
    pub from: Date,
    pub to: Date,
    /// The day to ask for to see the period before, and the one after.
    pub previous: Date,
    pub next: Date,
    /// The first and the last hour the week shows.
    pub first_hour: u8,
    pub last_hour: u8,
    /// How far down the hours now is, from 0 to 1, when it is within them.
    pub now: Option<f64>,
    pub days: Vec<DayView>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct DayView {
    pub on: Date,
    /// `21`, or `1 Jan` on the first of a month.
    pub number: String,
    /// `Tue 22 Dec`.
    pub day: String,
    /// `tomorrow`, `in 2 days`, within a week.
    pub away: Option<String>,
    pub past: bool,
    pub today: bool,
    /// Whether it is outside the month that is shown.
    pub outside: bool,
    pub events: Vec<EventView>,
    pub promises: Vec<PromiseView>,
    pub birthdays: Vec<BirthdayLine>,
    /// In a week, where each event with a time stands in the hours.
    pub slots: Vec<SlotView>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct SlotView {
    pub event: Id,
    /// How far down the hours it starts, from 0 to 1.
    pub top: f64,
    /// Which of the `lanes` beside each other it stands in, from 0.
    pub lane: usize,
    pub lanes: usize,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct BirthdayLine {
    pub person: PersonRef,
    /// `Yasmine Tazi’s birthday`.
    pub text: String,
    /// `Yasmine’s birthday`.
    pub short: String,
}

define_read! {
    GET_CALENDAR = get_calendar(GetCalendarInput) -> CalendarPage, "/calendar",
    "Calendar",
    "What the days hold: events, promises with a date, and birthdays. A month, two weeks, a week, \
     or a list of the days that hold something."
}

fn slots(day: &Day<'_>, hours: (u8, u8)) -> Vec<SlotView> {
    calendar::slots(day, hours)
        .into_iter()
        .map(|slot| SlotView {
            event: slot.event.id,
            top: slot.top,
            lane: slot.lane,
            lanes: slot.lanes,
        })
        .collect()
}

fn get_calendar(input: GetCalendarInput, context: &Context<'_>) -> Result<CalendarPage, Problem> {
    let today = context.today();
    let view = input.view;
    let on = input.on.unwrap_or(today);
    let (from, to) = view.span(on);
    let days = context.book.calendar(view, on);
    let hours = calendar::hours(&days);
    Ok(CalendarPage {
        view,
        title: view.title(on, today),
        today,
        from,
        to,
        previous: view.previous(on),
        next: view.next(on),
        first_hour: hours.0,
        last_hour: hours.1,
        now: calendar::place_of(context.now, hours),
        days: days
            .into_iter()
            .map(|day| DayView {
                on: day.on,
                number: calendar::day_number(day.on),
                day: format::weekday(day.on, today),
                away: format::near_delay(day.on, today),
                past: day.on < today,
                today: day.on == today,
                outside: view == CalendarView::Month && day.on.month() != on.month(),
                slots: if view == CalendarView::Week {
                    slots(&day, hours)
                } else {
                    Vec::new()
                },
                events: day
                    .events
                    .iter()
                    .map(|one| context.event_view(one))
                    .collect(),
                promises: day
                    .promises
                    .iter()
                    .map(|one| context.promise_due_on(one, one.due))
                    .collect(),
                birthdays: day
                    .birthdays
                    .iter()
                    .map(|person| BirthdayLine {
                        person: context.person_ref(person),
                        text: format!("{} birthday", words::possessive(&person.name)),
                        short: format!(
                            "{} birthday",
                            words::possessive(words::first_name(&person.name))
                        ),
                    })
                    .collect(),
            })
            .collect(),
    })
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetEventInput {
    pub event: Id,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct EventDetail {
    #[serde(flatten)]
    pub event: EventView,
    /// How it went.
    pub told: Option<ConversationView>,
}

define_read! {
    GET_EVENT = get_event(GetEventInput) -> EventDetail, "/events/{event}",
    "One event",
    "An event, with the conversation that tells how it went."
}

fn get_event(input: GetEventInput, context: &Context<'_>) -> Result<EventDetail, Problem> {
    let one = names::event(context.book, input.event)?;
    let told = context.book.event_conversation(one.id);
    Ok(EventDetail {
        event: context.event_view(one),
        told: told.map(|one| context.conversation_view(one)),
    })
}
