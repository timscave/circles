//! The calendar's four views.

mod common;

use circles_core::calendar::{HOURS, LIST_DAYS, Slot, day_number, hours, place_of, slots};
use circles_core::{CalendarView, Date, Owes, Weekday};
use common::{Desk, at, date, seeds, today};
use proptest::prelude::*;

#[test]
fn the_titles_and_the_days_of_the_mocks() {
    let on = today();
    let title = |view: CalendarView| view.title(on, today());
    assert_eq!(title(CalendarView::Month), "December 2026");
    assert_eq!(title(CalendarView::TwoWeeks), "21 Dec – 3 Jan");
    assert_eq!(title(CalendarView::Week), "21 – 27 Dec");
    assert_eq!(
        CalendarView::Month.span(on),
        (date("2026-11-30"), date("2027-01-03"))
    );
    assert_eq!(
        CalendarView::TwoWeeks.span(on),
        (date("2026-12-21"), date("2027-01-03"))
    );
    assert_eq!(day_number(date("2027-01-01")), "1 Jan");
    assert_eq!(day_number(date("2026-11-30")), "30");
}

#[test]
fn what_a_day_holds() {
    let mut desk = Desk::default();
    let lea = desk.person("Lea Petit", &[], "2026-12-01");
    desk.edit_person(lea, |lea| lea.birthday = Some("12-24".parse().unwrap()));
    let late = desk.event(&[lea], "2026-12-24", Some("20:15"));
    let early = desk.event(&[lea], "2026-12-24", Some("07:45"));
    let any_time = desk.event(&[lea], "2026-12-24", None);
    let missed = desk.event(&[lea], "2026-12-23", Some("10:00"));
    desk.edit_event(missed, |event| event.missed = true);
    let promise = desk.promise(&[lea], Owes::You, Some(date("2026-12-24")));
    desk.promise(&[lea], Owes::You, None);

    let list = desk.book.calendar(CalendarView::List, today());
    let days: Vec<_> = list.iter().map(|day| day.on).collect();
    assert_eq!(days, [date("2026-12-24")]);
    let day = &list[0];
    let events: Vec<_> = day.events.iter().map(|event| event.id).collect();
    assert_eq!(events, [any_time, early, late]);
    assert_eq!(day.promises[0].id, promise);
    assert_eq!(day.birthdays[0].id, lea);
    // The hours grow to hold them.
    assert_eq!(hours(&list), (7, 20));
    assert_eq!(hours(&[]), HOURS);
    let week = desk.book.calendar(CalendarView::Week, today());
    assert_eq!(week.len(), 7);
    assert!(week[2].is_empty());
}

#[test]
fn the_line_of_now() {
    assert_eq!(place_of(at("2026-12-22T14:00"), (8, 19)), Some(0.5));
    assert_eq!(place_of(at("2026-12-22T07:59"), (8, 19)), None);
    assert_eq!(place_of(at("2026-12-22T20:00"), (8, 19)), None);
}

#[test]
fn events_of_the_same_hour_stand_beside_each_other() {
    let mut desk = Desk::default();
    let lea = desk.person("Lea Petit", &[], "2026-12-01");
    desk.event(&[lea], "2026-12-24", None);
    for time in ["09:00", "09:30", "10:00", "10:59", "14:00"] {
        desk.event(&[lea], "2026-12-24", Some(time));
    }
    let list = desk.book.calendar(CalendarView::List, today());
    let slots = slots(&list[0], HOURS);
    let places: Vec<_> = slots.iter().map(|one| (one.lane, one.lanes)).collect();
    // The third stands under the first, which is over by then.
    assert_eq!(places, [(0, 2), (1, 2), (0, 2), (1, 2), (0, 1)]);
    assert_eq!(slots[4].top, 0.5);
}

proptest! {
    #[test]
    fn no_event_of_a_week_covers_another(times in prop::collection::vec(0u16..24 * 60, 0..12)) {
        let mut desk = Desk::default();
        let lea = desk.person("Lea Petit", &[], "2026-12-01");
        for minutes in &times {
            let time = format!("{:02}:{:02}", minutes / 60, minutes % 60);
            desk.event(&[lea], "2026-12-24", Some(&time));
        }
        let week = desk.book.calendar(CalendarView::Week, today());
        let slots = slots(&week[3], hours(&week));
        prop_assert_eq!(slots.len(), times.len());
        for (at, one) in slots.iter().enumerate() {
            prop_assert!(one.lane < one.lanes && (0.0..1.0).contains(&one.top));
            for other in &slots[at + 1..] {
                let start = |slot: &Slot<'_>| slot.event.at.unwrap().minutes();
                if start(other) - start(one) < 60 {
                    prop_assert_ne!(one.lane, other.lane);
                    prop_assert_eq!(one.lanes, other.lanes);
                }
            }
        }
    }

    #[test]
    fn a_grid_holds_whole_weeks_and_each_day_once(days in 0i32..60_000) {
        let on = date("1950-01-01").shifted(days);
        for view in [CalendarView::Month, CalendarView::TwoWeeks, CalendarView::Week] {
            let (from, to) = view.span(on);
            prop_assert_eq!(from.weekday(), Weekday::Monday);
            prop_assert_eq!(to.weekday(), Weekday::Sunday);
            prop_assert!(from <= on && on <= to);
            // The arrows go through the days with no gap, and come back.
            let next = view.next(on);
            let previous = view.previous(on);
            prop_assert!(view.span(next).0 <= to.shifted(1) && view.span(next).1 > to);
            prop_assert!(view.span(previous).1 >= from.shifted(-1) && view.span(previous).0 < from);
            prop_assert_eq!(view.span(view.previous(next)), (from, to));
        }
        let (from, to) = CalendarView::Month.span(on);
        prop_assert!(from <= on.month().first_day() && on.month().last_day() <= to);
        prop_assert_eq!(CalendarView::List.span(on), (on, on.shifted(LIST_DAYS)));
    }

    #[test]
    fn nothing_is_lost_and_nothing_is_there_twice(seeds in seeds(), day in -30i32..30) {
        let desk = seeds.desk();
        let on = today().shifted(day);
        for view in CalendarView::ALL {
            let (from, to) = view.span(on);
            let days = desk.book.calendar(view, on);
            let shown: usize = days.iter().map(|day| day.events.len()).sum();
            let within = |date: Date| from <= date && date <= to;
            let events = desk.book.events().filter(|one| within(one.on) && !one.missed);
            prop_assert_eq!(shown, events.count());
            let shown: usize = days.iter().map(|day| day.promises.len()).sum();
            let due = desk.book.open_promises().filter(|one| one.due.is_some_and(within));
            prop_assert_eq!(shown, due.count());
            prop_assert!(days.is_sorted_by_key(|day| day.on));
        }
    }
}
