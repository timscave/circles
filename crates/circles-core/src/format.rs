//! The one way dates and delays are written, for the server's sentences and for the page. The page
//! runs this same code.

use std::cmp::Ordering;

use crate::{Birthday, Date, Moment, Month, Partial, Time};

const MONTHS: [&str; 12] = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];
const WEEKDAYS: [&str; 7] = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
];

/// A date this many days away or more is written with its year: without it, 20 December could be
/// last week or last year.
const FAR: i32 = 330;

/// `December`.
pub fn month_name(month: Month) -> &'static str {
    MONTHS[usize::from(month.number() - 1)]
}

/// `Dec`.
pub fn short_month(month: Month) -> &'static str {
    &month_name(month)[..3]
}

/// `December 2026`.
pub fn month_and_year(month: Month) -> String {
    format!("{} {}", month_name(month), month.year())
}

/// `Tue`.
pub fn short_weekday(date: Date) -> &'static str {
    &WEEKDAYS[date.weekday() as usize][..3]
}

/// `24 Dec`, and `24 Dec 2025` when it is far from today.
pub fn day(date: Date, today: Date) -> String {
    if date.since(today).abs() >= FAR {
        full_day(date)
    } else {
        format!("{} {}", date.day(), short_month(date.month()))
    }
}

/// `24 Dec 2026`.
pub fn full_day(date: Date) -> String {
    let month = date.month();
    format!("{} {} {}", date.day(), short_month(month), month.year())
}

/// `Thu 24 Dec`, and with its year when it is far from today.
pub fn weekday(date: Date, today: Date) -> String {
    format!("{} {}", short_weekday(date), day(date, today))
}

/// The date beside the title of Today: `Tue 22 Dec 2026`.
pub fn header(date: Date) -> String {
    format!("{} {}", short_weekday(date), full_day(date))
}

/// A day he picks in a form: `Today`, `Thu 24 Dec`, and with a time `Thu 24 Dec · 10:00`.
pub fn picked(date: Date, time: Option<Time>, today: Date) -> String {
    let day = if date == today {
        "Today".to_owned()
    } else {
        weekday(date, today)
    };
    match time {
        Some(time) => format!("{day} · {time}"),
        None => day,
    }
}

/// How far a day is, in the little room at the end of a line: `today`, `in 2 d`, `3 d late`.
pub fn short_delay(date: Date, today: Date) -> String {
    let days = date.since(today);
    match days.cmp(&0) {
        Ordering::Equal => "today".to_owned(),
        Ordering::Greater => format!("in {days} d"),
        Ordering::Less => format!("{} d late", -days),
    }
}

/// The same in words: `today`, `tomorrow`, `in 2 days`, `1 day late`, `3 days late`.
pub fn delay(date: Date, today: Date) -> String {
    match date.since(today) {
        0 => "today".to_owned(),
        1 => "tomorrow".to_owned(),
        -1 => "1 day late".to_owned(),
        days if days > 0 => format!("in {days} days"),
        days => format!("{} days late", -days),
    }
}

/// The delay of a day that is near, and nothing for one that its date tells better.
pub fn near_delay(date: Date, today: Date) -> Option<String> {
    (1..=7)
        .contains(&date.since(today))
        .then(|| delay(date, today))
}

/// A promise's day: `by 24 Dec`, or `when you next talk`.
pub fn due(date: Option<Date>, today: Date) -> String {
    match date {
        Some(date) => format!("by {}", day(date, today)),
        None => "when you next talk".to_owned(),
    }
}

/// When something was recorded: `today 14:10`, `yesterday 18:45`, `18 Dec 09:05`.
pub fn moment(at: Moment, today: Date) -> String {
    match today.since(at.date) {
        0 => format!("today {}", at.time),
        1 => format!("yesterday {}", at.time),
        _ => format!("{} {}", day(at.date, today), at.time),
    }
}

/// `Nov 2026`, or `2023` when only the year is known.
pub fn partial(date: Partial) -> String {
    match date {
        Partial::Year(month) => month.year().to_string(),
        Partial::Month(month) => format!("{} {}", short_month(month), month.year()),
    }
}

/// The same in full: `November 2026`, `2023`.
pub fn long_partial(date: Partial) -> String {
    match date {
        Partial::Year(month) => month.year().to_string(),
        Partial::Month(month) => month_and_year(month),
    }
}

/// How long a role lasted: `Nov 2026 – now`, `2023 – 2026`, `until 2026`. Nothing when neither end
/// is known. One with no end is still running.
pub fn period(from: Option<Partial>, until: Option<Partial>) -> String {
    match (from.map(partial), until.map(partial)) {
        (Some(from), None) => format!("{from} – now"),
        (Some(from), Some(until)) if from == until => from,
        (Some(from), Some(until)) => format!("{from} – {until}"),
        (None, Some(until)) => format!("until {until}"),
        (None, None) => String::new(),
    }
}

/// `14 March`, and `14 March 1984` when the year is known.
pub fn birthday(born: Birthday) -> String {
    let month = MONTHS[usize::from(born.month() - 1)];
    match born.year() {
        Some(year) => format!("{} {month} {year}", born.day()),
        None => format!("{} {month}", born.day()),
    }
}

/// `every 30 days`, `every day`, `no rhythm`.
pub fn rhythm(every: Option<u16>) -> String {
    match every {
        None => "no rhythm".to_owned(),
        Some(1) => "every day".to_owned(),
        Some(days) => format!("every {days} days"),
    }
}

/// `1 promise`, `4 promises`.
pub fn count(number: usize, one: &str, several: &str) -> String {
    format!("{number} {}", if number == 1 { one } else { several })
}

/// The first letter in upper case, as at the start of a line.
pub fn capital(text: &str) -> String {
    let mut letters = text.chars();
    match letters.next() {
        Some(first) => first.to_uppercase().chain(letters).collect(),
        None => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    fn date(text: &str) -> Date {
        text.parse().unwrap()
    }

    const TODAY: &str = "2026-12-22";

    #[test]
    fn a_picked_day_says_when_it_is_today() {
        let today = date(TODAY);
        let time = "10:00".parse().ok();
        assert_eq!(picked(today, None, today), "Today");
        assert_eq!(picked(date("2026-12-24"), None, today), "Thu 24 Dec");
        let picked = picked(date("2026-12-24"), time, today);
        assert_eq!(picked, "Thu 24 Dec · 10:00");
    }

    /// Every date and delay in the mocks, which are drawn on Tuesday 22 December 2026.
    #[test]
    fn dates_as_the_mocks_write_them() {
        let today = date(TODAY);
        assert_eq!(header(today), "Tue 22 Dec 2026");
        for (on, short, long) in [
            ("2026-12-22", "today", "today"),
            ("2026-12-23", "in 1 d", "tomorrow"),
            ("2026-12-24", "in 2 d", "in 2 days"),
            ("2027-02-02", "in 42 d", "in 42 days"),
            ("2026-12-21", "1 d late", "1 day late"),
            ("2026-12-19", "3 d late", "3 days late"),
        ] {
            assert_eq!(short_delay(date(on), today), short);
            assert_eq!(delay(date(on), today), long);
        }
        assert_eq!(day(date("2026-11-10"), today), "10 Nov");
        assert_eq!(day(date("2027-02-01"), today), "1 Feb");
        assert_eq!(weekday(date("2026-12-24"), today), "Thu 24 Dec");
        assert_eq!(weekday(date("2027-01-05"), today), "Tue 5 Jan");
        assert_eq!(due(Some(date("2026-12-24")), today), "by 24 Dec");
        assert_eq!(due(None, today), "when you next talk");
        assert_eq!(near_delay(date("2026-12-26"), today).unwrap(), "in 4 days");
        assert_eq!(near_delay(date("2027-01-05"), today), None);
        assert_eq!(near_delay(today, today), None);
    }

    #[test]
    fn a_date_far_away_has_its_year() {
        let today = date(TODAY);
        assert_eq!(day(date("2025-12-24"), today), "24 Dec 2025");
        assert_eq!(day(date("2026-02-01"), today), "1 Feb");
        assert_eq!(weekday(date("2027-12-24"), today), "Fri 24 Dec 2027");
    }

    #[test]
    fn moments_as_the_mocks_write_them() {
        let today = date(TODAY);
        let at = |text: &str| moment(text.parse().unwrap(), today);
        assert_eq!(at("2026-12-22T14:10"), "today 14:10");
        assert_eq!(at("2026-12-21T18:45"), "yesterday 18:45");
        assert_eq!(at("2026-12-18T09:05"), "18 Dec 09:05");
    }

    #[test]
    fn periods_as_the_mocks_write_them() {
        let at = |text: &str| Some(text.parse().unwrap());
        assert_eq!(period(at("2026-11"), None), "Nov 2026 – now");
        assert_eq!(period(at("2023"), at("2026")), "2023 – 2026");
        assert_eq!(period(at("2023"), at("2023")), "2023");
        assert_eq!(period(None, at("2026-10")), "until Oct 2026");
        assert_eq!(period(None, None), "");
        assert_eq!(long_partial("2026-10".parse().unwrap()), "October 2026");
        assert_eq!(birthday("03-14".parse().unwrap()), "14 March");
        assert_eq!(birthday("1984-03-14".parse().unwrap()), "14 March 1984");
    }

    #[test]
    fn small_words() {
        assert_eq!(rhythm(Some(30)), "every 30 days");
        assert_eq!(rhythm(Some(1)), "every day");
        assert_eq!(rhythm(None), "no rhythm");
        assert_eq!(count(1, "promise", "promises"), "1 promise");
        assert_eq!(count(0, "promise", "promises"), "0 promises");
        assert_eq!(capital("every 30 days"), "Every 30 days");
        assert_eq!(capital("éva"), "Éva");
    }

    proptest! {
        /// A delay is late exactly when the day is past, in both ways of writing it.
        #[test]
        fn late_is_past(days in -4000i32..4000) {
            let today = date(TODAY);
            let on = today.shifted(days);
            prop_assert_eq!(short_delay(on, today).ends_with("late"), days < 0);
            prop_assert_eq!(delay(on, today).ends_with("late"), days < 0);
        }

        /// No two days a list can hold together are written the same way.
        #[test]
        fn a_day_is_told_from_another(one in -700i32..700, other in -700i32..700) {
            let today = date(TODAY);
            prop_assume!(one != other);
            prop_assert_ne!(
                weekday(today.shifted(one), today),
                weekday(today.shifted(other), today)
            );
        }
    }
}
