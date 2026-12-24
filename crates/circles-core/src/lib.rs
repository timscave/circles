//! The rules of Circles. Pure: no file, no clock and no network.

mod book;
mod date;
mod fold;
pub mod format;
mod index;
pub mod names;
mod records;
mod standing;
mod time;

pub use book::{Book, Broken, Snapshot};
pub use date::{Date, Month, NotADate, Weekday};
pub use fold::fold;
pub use records::{
    Access, Agent, Change, Channel, Circle, Closed, Colour, Conversation, Delta, Ending, Entity,
    Event, EventHow, Fact, FactKind, How, Id, Mark, Organization, OrganizationKind, Outcome, Owes,
    OwnRhythm, Person, Place, Promise, Record, Role, Study, Thread, Wait,
};
pub use standing::{
    ASKED_FOR, EVENT_MINUTES, EventState, Next, Rhythm, Ring, Source, Standing, WAIT,
};
pub use time::{Birthday, Moment, Partial, Time};
