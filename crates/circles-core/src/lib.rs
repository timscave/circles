//! The rules of Circles. Pure: no file, no clock and no network.

mod date;
mod fold;
pub mod format;
pub mod names;
mod time;

pub use date::{Date, Month, NotADate, Weekday};
pub use fold::fold;
pub use time::{Birthday, Moment, Partial, Time};
