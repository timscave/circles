//! What day and what time it is here. The rules never ask: they are told.

use std::sync::{PoisonError, RwLock};

use circles_core::{Date, Moment, Time};
use jiff::Zoned;

/// The computer's clock, or one that stands still, for the samples, the tests and the pictures.
#[derive(Debug, Default)]
pub struct Clock {
    fixed: RwLock<Option<Moment>>,
}

impl Clock {
    pub fn system() -> Self {
        Self::default()
    }

    /// Stands still at a moment until it is set again: what `CIRCLES_NOW` asks for.
    pub fn fixed(at: Moment) -> Self {
        Self {
            fixed: RwLock::new(Some(at)),
        }
    }

    /// Sets a clock to stand still at a moment.
    pub fn set(&self, at: Moment) {
        *self.fixed.write().unwrap_or_else(PoisonError::into_inner) = Some(at);
    }

    /// Where a clock that stands still does.
    pub fn stands_at(&self) -> Option<Moment> {
        *self.fixed.read().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn now(&self) -> Moment {
        self.stands_at().unwrap_or_else(here)
    }
}

fn here() -> Moment {
    let now = Zoned::now();
    let part = |part: i8| u8::try_from(part).unwrap_or(0);
    let date = Date::new(now.year().into(), part(now.month()), part(now.day()));
    let time = Time::new(part(now.hour()), part(now.minute()));
    Moment::new(
        date.expect("a date is a date"),
        time.expect("a time is a time"),
    )
}
