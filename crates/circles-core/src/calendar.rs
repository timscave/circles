//! The calendar's four views as data: which days each shows, and what a day holds.

use serde::{Deserialize, Serialize};

use crate::format::{day, month_and_year, short_month};
use crate::{Book, Date, Event, Moment, Person, Promise};

/// How far ahead the list looks, in days.
pub const LIST_DAYS: i32 = 365;
/// The hours the week shows at least.
pub const HOURS: (u8, u8) = (8, 19);

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum CalendarView {
    Month,
    #[default]
    TwoWeeks,
    Week,
    /// Only the days that hold something, from a day on.
    List,
}

impl CalendarView {
    pub const ALL: [Self; 4] = [Self::Month, Self::TwoWeeks, Self::Week, Self::List];

    /// The first and the last day it shows around a day. A grid holds whole weeks, from Monday.
    pub fn span(self, on: Date) -> (Date, Date) {
        match self {
            Self::Month => (
                on.month().first_day().monday(),
                on.month().last_day().sunday(),
            ),
            Self::TwoWeeks => (on.monday(), on.sunday().shifted(7)),
            Self::Week => (on.monday(), on.sunday()),
            Self::List => (on, on.shifted(LIST_DAYS)),
        }
    }

    /// The day to show for the period before.
    pub fn previous(self, on: Date) -> Date {
        match self {
            Self::Month => on.month().previous().first_day(),
            Self::TwoWeeks => on.monday().shifted(-14),
            Self::Week => on.monday().shifted(-7),
            Self::List => on.shifted(-LIST_DAYS),
        }
    }

    /// The day to show for the period after.
    pub fn next(self, on: Date) -> Date {
        match self {
            Self::Month => on.month().next().first_day(),
            Self::TwoWeeks => on.monday().shifted(14),
            Self::Week => on.monday().shifted(7),
            Self::List => on.shifted(LIST_DAYS),
        }
    }

    /// `December 2026`, `21 Dec – 3 Jan`, `21 – 27 Dec`.
    pub fn title(self, on: Date, today: Date) -> String {
        let (first, last) = self.span(on);
        match self {
            Self::Month => month_and_year(on.month()),
            _ if first.month() == last.month() => {
                format!("{} – {}", first.day(), day(last, today))
            }
            _ => format!("{} – {}", day(first, today), day(last, today)),
        }
    }
}

/// The number in a day's corner: `21`, and `1 Jan` on the first of a month.
pub fn day_number(date: Date) -> String {
    if date.day() == 1 {
        format!("1 {}", short_month(date.month()))
    } else {
        date.day().to_string()
    }
}

/// What one day holds.
#[derive(Clone, Debug, PartialEq)]
pub struct Day<'a> {
    pub on: Date,
    /// The earliest first. One that did not happen is not there.
    pub events: Vec<&'a Event>,
    /// The open promises due on it.
    pub promises: Vec<&'a Promise>,
    pub birthdays: Vec<&'a Person>,
}

impl Day<'_> {
    pub fn is_empty(&self) -> bool {
        self.events.is_empty() && self.promises.is_empty() && self.birthdays.is_empty()
    }
}

impl Book {
    /// Every day of a range, with what it holds.
    pub fn days(&self, from: Date, to: Date) -> Vec<Day<'_>> {
        let mut days: Vec<Day<'_>> = (0..=to.since(from))
            .map(|ahead| from.shifted(ahead))
            .map(|on| Day {
                on,
                events: Vec::new(),
                promises: Vec::new(),
                birthdays: self.birthdays(on).collect(),
            })
            .collect();
        let at = |on: Date| usize::try_from(on.since(from)).expect("a day of the range");
        for event in self.events_between(from, to).filter(|event| !event.missed) {
            days[at(event.on)].events.push(event);
        }
        for promise in self.dated_promises(from, to) {
            let on = promise.due.expect("a promise with a day");
            days[at(on)].promises.push(promise);
        }
        days
    }

    /// The days a view shows around a day.
    pub fn calendar(&self, view: CalendarView, on: Date) -> Vec<Day<'_>> {
        let (from, to) = view.span(on);
        let mut days = self.days(from, to);
        if view == CalendarView::List {
            days.retain(|day| !day.is_empty());
        }
        days
    }
}

/// The first and the last hour the week shows: 8 to 19, and more when an event is outside.
pub fn hours(days: &[Day<'_>]) -> (u8, u8) {
    let times = days.iter().flat_map(|day| &day.events);
    times
        .filter_map(|event| event.at)
        .fold(HOURS, |(first, last), at| {
            (first.min(at.hour()), last.max(at.hour()))
        })
}

/// Where an event with a time stands in the hours of a week.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Slot<'a> {
    pub event: &'a Event,
    /// How far down the hours it starts, from 0 to 1.
    pub top: f64,
    /// Which of the `lanes` beside each other it stands in, from 0.
    pub lane: usize,
    pub lanes: usize,
}

/// An event has no end: it is drawn as an hour long.
const DRAWN_MINUTES: u16 = 60;

/// The events of a day with a time, those that would cover each other side by side.
pub fn slots<'a>(day: &Day<'a>, hours: (u8, u8)) -> Vec<Slot<'a>> {
    let mut slots: Vec<Slot<'a>> = Vec::new();
    // The events that touch each other, and when each of their lanes is free again.
    let mut group = 0;
    let mut free: Vec<u16> = Vec::new();
    for event in &day.events {
        let Some(at) = event.at else { continue };
        let Some(top) = place_of(Moment::new(day.on, at), hours) else {
            continue;
        };
        let start = at.minutes();
        if free.iter().all(|end| *end <= start) {
            group = slots.len();
            free.clear();
        }
        let lane = free.iter().position(|end| *end <= start);
        let lane = lane.unwrap_or(free.len());
        free.resize(free.len().max(lane + 1), 0);
        free[lane] = start + DRAWN_MINUTES;
        slots.push(Slot {
            event,
            top,
            lane,
            lanes: 0,
        });
        for slot in &mut slots[group..] {
            slot.lanes = free.len();
        }
    }
    slots
}

/// How far into the shown hours a moment is, from 0 to 1. Nothing outside them.
pub fn place_of(now: Moment, hours: (u8, u8)) -> Option<f64> {
    let start = f64::from(hours.0) * 60.0;
    let end = (f64::from(hours.1) + 1.0) * 60.0;
    let at = f64::from(now.time.minutes());
    (start..end)
        .contains(&at)
        .then(|| (at - start) / (end - start))
}
