//! The time of a day, a moment, and the dates that are not whole: a birthday, the month or the year
//! a role began.

use std::cmp::Ordering;
use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Deserializer, Serialize, Serializer};

use crate::date::{as_text, digits};
use crate::{Date, Month, NotADate};

/// A time of the day, to the minute.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Time(u16);

impl Time {
    pub const MIDNIGHT: Self = Self(0);
    /// 23:59.
    pub const LAST: Self = Self(24 * 60 - 1);

    pub fn new(hour: u8, minute: u8) -> Option<Self> {
        (hour < 24 && minute < 60).then(|| Self(u16::from(hour) * 60 + u16::from(minute)))
    }

    pub fn hour(self) -> u8 {
        u8::try_from(self.0 / 60).expect("an hour of a day")
    }

    pub fn minute(self) -> u8 {
        u8::try_from(self.0 % 60).expect("a minute of an hour")
    }

    /// Minutes since midnight.
    pub fn minutes(self) -> u16 {
        self.0
    }
}

/// `15:00`.
impl fmt::Display for Time {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:02}:{:02}", self.hour(), self.minute())
    }
}

impl FromStr for Time {
    type Err = NotADate;
    fn from_str(text: &str) -> Result<Self, NotADate> {
        text.split_once(':')
            .and_then(|(hour, minute)| {
                Self::new(
                    u8::try_from(digits(hour, 2)?).ok()?,
                    u8::try_from(digits(minute, 2)?).ok()?,
                )
            })
            .ok_or_else(|| NotADate(text.to_owned()))
    }
}

/// A day and a time of it. Now is one of these, and is always given: nothing here reads a clock.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Moment {
    pub date: Date,
    pub time: Time,
}

impl Moment {
    pub const FIRST: Self = Self {
        date: Date::FIRST,
        time: Time::MIDNIGHT,
    };

    pub fn new(date: Date, time: Time) -> Self {
        Self { date, time }
    }

    pub fn plus_minutes(self, minutes: i32) -> Self {
        let all = i32::from(self.time.0) + minutes;
        Self {
            date: self.date.shifted(all.div_euclid(24 * 60)),
            time: Time(u16::try_from(all.rem_euclid(24 * 60)).expect("a minute of a day")),
        }
    }
}

/// `2026-12-15T14:30`.
impl fmt::Display for Moment {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}T{}", self.date, self.time)
    }
}

impl FromStr for Moment {
    type Err = NotADate;
    fn from_str(text: &str) -> Result<Self, NotADate> {
        let (date, time) = text
            .split_once('T')
            .ok_or_else(|| NotADate(text.to_owned()))?;
        Ok(Self {
            date: date.parse()?,
            time: time.parse()?,
        })
    }
}

/// When a role or a study began or ended, as well as he knows it: a year, or a month of one.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Partial {
    Year(Month),
    Month(Month),
}

impl Partial {
    pub fn year(year: i32) -> Option<Self> {
        Month::new(year, 1).map(Self::Year)
    }

    pub fn first_day(self) -> Date {
        match self {
            Self::Year(month) | Self::Month(month) => month.first_day(),
        }
    }

    pub fn last_day(self) -> Date {
        match self {
            Self::Year(january) => january.plus(11).last_day(),
            Self::Month(month) => month.last_day(),
        }
    }
}

/// `2026` or `2026-12`.
impl fmt::Display for Partial {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Year(month) => write!(f, "{:04}", month.year()),
            Self::Month(month) => month.fmt(f),
        }
    }
}

impl FromStr for Partial {
    type Err = NotADate;
    fn from_str(text: &str) -> Result<Self, NotADate> {
        match digits(text, 4) {
            Some(year) => Self::year(year).ok_or_else(|| NotADate(text.to_owned())),
            None => text.parse().map(Self::Month),
        }
    }
}

/// The day someone was born: the year is often not known.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct Birthday {
    month: u8,
    day: u8,
    year: Option<i32>,
}

/// A leap year, where every birthday has its day.
const LEAP: i32 = 2000;

impl Birthday {
    pub fn new(month: u8, day: u8, year: Option<i32>) -> Option<Self> {
        Date::new(year.unwrap_or(LEAP), month, day)?;
        Some(Self { month, day, year })
    }

    pub fn month(self) -> u8 {
        self.month
    }

    pub fn day(self) -> u8 {
        self.day
    }

    pub fn year(self) -> Option<i32> {
        self.year
    }

    /// The day it falls on in a year. 29 February falls on 28 February when there is none.
    pub fn in_year(self, year: i32) -> Option<Date> {
        Month::new(year, self.month).map(|month| month.day(self.day))
    }

    /// The next day it falls on, today included.
    pub fn next(self, today: Date) -> Option<Date> {
        self.in_year(today.year())
            .filter(|&date| date >= today)
            .or_else(|| self.in_year(today.year() + 1))
    }
}

/// By its place in a year, whatever the year of birth.
impl Ord for Birthday {
    fn cmp(&self, other: &Self) -> Ordering {
        (self.month, self.day, self.year).cmp(&(other.month, other.day, other.year))
    }
}

impl PartialOrd for Birthday {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

/// `03-14`, or `1984-03-14` when the year is known.
impl fmt::Display for Birthday {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if let Some(year) = self.year {
            write!(f, "{year:04}-")?;
        }
        write!(f, "{:02}-{:02}", self.month, self.day)
    }
}

impl FromStr for Birthday {
    type Err = NotADate;
    fn from_str(text: &str) -> Result<Self, NotADate> {
        let no = || NotADate(text.to_owned());
        if let Ok(date) = text.parse::<Date>() {
            return Self::new(date.month().number(), date.day(), Some(date.year())).ok_or_else(no);
        }
        text.split_once('-')
            .and_then(|(month, day)| {
                Self::new(
                    u8::try_from(digits(month, 2)?).ok()?,
                    u8::try_from(digits(day, 2)?).ok()?,
                    None,
                )
            })
            .ok_or_else(no)
    }
}

as_text!(Time, Moment, Partial, Birthday);

#[cfg(feature = "schema")]
crate::date::text_schema! {
    Time, "Time", r"^\d{2}:\d{2}$", "A time of the day, as 15:00.";
    Moment, "Moment", r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$", "A day and a time, as 2026-12-15T14:30.";
    Partial, "Partial", r"^\d{4}(-\d{2})?$", "A year, as 2023, or a month, as 2026-11.";
    Birthday, "Birthday", r"^(\d{4}-)?\d{2}-\d{2}$",
        "A birthday, as 03-14, or as 1984-03-14 when the year is known.";
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    fn date(text: &str) -> Date {
        text.parse().unwrap()
    }

    #[test]
    fn a_time_passes_midnight() {
        let late: Moment = "2026-12-31T23:45".parse().unwrap();
        assert_eq!(late.plus_minutes(30).to_string(), "2027-01-01T00:15");
        assert_eq!(late.plus_minutes(30).plus_minutes(-30), late);
    }

    #[test]
    fn what_is_not_a_time_is_refused() {
        for text in ["", "24:00", "12:60", "9:30", "09.30", "09:30:00", "+9:30"] {
            assert!(text.parse::<Time>().is_err(), "{text}");
        }
        for text in ["26", "2026-13", "20265"] {
            assert!(text.parse::<Partial>().is_err(), "{text}");
        }
        for text in ["02-30", "13-01", "2027-02-29", "3-14"] {
            assert!(text.parse::<Birthday>().is_err(), "{text}");
        }
    }

    #[test]
    fn a_year_and_a_month_have_their_days() {
        let year: Partial = "2023".parse().unwrap();
        assert_eq!(
            (year.first_day(), year.last_day()),
            (date("2023-01-01"), date("2023-12-31"))
        );
        let month: Partial = "2024-02".parse().unwrap();
        assert_eq!(
            (month.first_day(), month.last_day()),
            (date("2024-02-01"), date("2024-02-29"))
        );
    }

    #[test]
    fn a_birthday_on_a_leap_day_never_skips_a_year() {
        let leap: Birthday = "02-29".parse().unwrap();
        assert_eq!(leap.next(date("2027-02-01")), Some(date("2027-02-28")));
        assert_eq!(leap.next(date("2027-03-01")), Some(date("2028-02-29")));
    }

    proptest! {
        #[test]
        fn what_is_written_reads_back(
            minutes in 0i32..24 * 60,
            days in 0i32..60_000,
            known in any::<bool>(),
        ) {
            let start = Moment::new(date("1950-01-01"), Time::MIDNIGHT);
            let at = Moment::new(start.date.shifted(days), start.time).plus_minutes(minutes);
            prop_assert_eq!(at.to_string().parse::<Moment>().unwrap(), at);
            prop_assert_eq!(at.time.to_string().parse::<Time>().unwrap(), at.time);
            let year = known.then(|| at.date.year());
            let born = Birthday::new(at.date.month().number(), at.date.day(), year).unwrap();
            prop_assert_eq!(born.to_string().parse::<Birthday>().unwrap(), born);
        }

        #[test]
        fn a_birthday_comes_within_a_year(days in 0i32..60_000, month in 1u8..=12, day in 1u8..=28) {
            let today = date("1950-01-01").shifted(days);
            let next = Birthday::new(month, day, None).unwrap().next(today).unwrap();
            prop_assert!((0..=366).contains(&next.since(today)));
            prop_assert_eq!((next.month().number(), next.day()), (month, day));
        }
    }
}
