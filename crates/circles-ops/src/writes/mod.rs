//! Every write: what it asks for, what it checks, what it changes and what it says.

use circles_core::{Date, Id};

use crate::{Context, Problem, Write};

mod agents;
mod circles;
mod conversations;
mod events;
mod organizations;
mod people;
mod profile;
mod promises;
mod recorded;
mod threads;

pub use agents::*;
pub use circles::*;
pub use conversations::*;
pub use events::*;
pub use organizations::*;
pub use people::*;
pub use profile::*;
pub use promises::*;
pub use recorded::*;
pub use threads::*;

pub static ALL: &[Write] = &[
    people::ADD_PERSON,
    people::EDIT_PERSON,
    people::SET_RHYTHM,
    people::WAIT_A_WEEK,
    people::DELETE_PERSON,
    profile::ADD_ROLE,
    profile::EDIT_ROLE,
    profile::ADD_STUDY,
    profile::EDIT_STUDY,
    profile::ADD_FACT,
    profile::EDIT_FACT,
    profile::REMOVE_ENTRY,
    profile::SET_BIRTHDAY,
    organizations::ADD_ORGANIZATION,
    organizations::EDIT_ORGANIZATION,
    organizations::DELETE_ORGANIZATION,
    conversations::LOG_CONVERSATION,
    conversations::EDIT_CONVERSATION,
    conversations::REMOVE_CONVERSATION,
    promises::ADD_PROMISE,
    promises::EDIT_PROMISE,
    promises::KEEP_PROMISE,
    promises::LET_GO_PROMISE,
    promises::REOPEN_PROMISE,
    promises::REMOVE_PROMISE,
    threads::START_THREAD,
    threads::EDIT_THREAD,
    threads::CLOSE_THREAD,
    threads::REOPEN_THREAD,
    events::ADD_EVENT,
    events::EDIT_EVENT,
    events::EVENT_DID_NOT_HAPPEN,
    events::REMOVE_EVENT,
    circles::ADD_CIRCLE,
    circles::EDIT_CIRCLE,
    circles::DELETE_CIRCLE,
    agents::ADD_AGENT,
    agents::EDIT_AGENT,
    agents::PAUSE_AGENT,
    agents::RESUME_AGENT,
    agents::REMOVE_AGENT,
    recorded::MARK_CHECKED,
    recorded::REMOVE_RECORDED,
];

/// Defines a write from its input type and its function.
macro_rules! define_write {
    ($name:ident = $function:ident($input:ty), $method:ident $path:literal, $kind:ident,
     $title:literal, $description:literal) => {
        pub const $name: crate::Write = crate::Write {
            definition: crate::Definition {
                name: stringify!($function),
                method: crate::Method::$method,
                path: $path,
                kind: crate::Kind::$kind,
                title: $title,
                description: $description,
                #[cfg(feature = "schema")]
                input: || schemars::schema_for!($input),
                #[cfg(feature = "schema")]
                output: None,
            },
            plan: |input, context| $function(crate::read_input::<$input>(input)?, context),
        };
    };
}
use define_write;

/// The longest name, title or label.
const LINE: usize = 200;
/// The longest text.
const TEXT: usize = 20_000;

fn within(text: String, most: usize, what: &str) -> Result<String, Problem> {
    if text.chars().count() > most {
        return Err(Problem::invalid(format!(
            "{what} is longer than {most} characters."
        )));
    }
    Ok(text)
}

/// A text of one line, with single spaces. It may be empty.
fn line(text: &str, what: &str) -> Result<String, Problem> {
    let words: Vec<_> = text.split_whitespace().collect();
    within(words.join(" "), LINE, what)
}

/// One that may not be empty.
fn named(text: &str, what: &str) -> Result<String, Problem> {
    let text = line(text, what)?;
    if text.is_empty() {
        return Err(Problem::invalid(format!("{what} is empty.")));
    }
    Ok(text)
}

/// A longer text. Its lines stay, and what is around it goes.
fn long(text: &str, what: &str) -> Result<String, Problem> {
    let lines: Vec<_> = text.trim().lines().map(str::trim_end).collect();
    within(lines.join("\n"), TEXT, what)
}

fn written(text: &str, what: &str) -> Result<String, Problem> {
    let text = long(text, what)?;
    if text.is_empty() {
        return Err(Problem::invalid(format!("{what} is empty.")));
    }
    Ok(text)
}

/// A rhythm in days, within reason.
fn days(every: u16) -> Result<u16, Problem> {
    if (1..=1000).contains(&every) {
        Ok(every)
    } else {
        Err(Problem::invalid("A rhythm is between 1 and 1000 days."))
    }
}

/// A day that is not still to come.
fn past_or_today(on: Date, context: &Context<'_>) -> Result<Date, Problem> {
    if on > context.today() {
        return Err(
            Problem::invalid(format!("{} is still to come.", context.day(on)))
                .next("Something planned is an event: use add_event."),
        );
    }
    Ok(on)
}

/// Refuses a list with nobody in it.
fn somebody(people: &[Id], what: &str) -> Result<(), Problem> {
    if people.is_empty() {
        return Err(Problem::invalid(format!(
            "{what} needs at least one person."
        )));
    }
    Ok(())
}

/// Nothing would change: said, and not written down.
fn nothing_to_do(why: impl Into<String>) -> Problem {
    Problem::refused(why)
}
