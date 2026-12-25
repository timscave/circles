//! Every read.

use serde::{Deserialize, Serialize};

use crate::{Code, Problem, Read};

mod calendar;
mod network;
mod organizations;
mod people;
mod promises;
mod search;
mod setup;
mod threads;
mod today;

pub use calendar::*;
pub use network::*;
pub use organizations::*;
pub use people::*;
pub use promises::*;
pub use search::*;
pub use setup::*;
pub use threads::*;
pub use today::*;

pub static ALL: &[Read] = &[
    today::GET_TODAY,
    people::LIST_PEOPLE,
    people::GET_PERSON,
    people::LIST_CONVERSATIONS,
    people::GET_CONVERSATION,
    organizations::LIST_ORGANIZATIONS,
    organizations::GET_ORGANIZATION,
    network::GET_NETWORK,
    network::LIST_FORCES,
    network::LIST_LINKS,
    promises::LIST_PROMISES,
    promises::GET_PROMISE,
    threads::LIST_THREADS,
    threads::GET_THREAD,
    calendar::GET_CALENDAR,
    calendar::GET_EVENT,
    search::SEARCH,
    search::FIND_NAMES,
    setup::LIST_CIRCLES,
    setup::LIST_AGENTS,
];

/// Defines a read from its input type, its output type and its function.
macro_rules! define_read {
    ($name:ident = $function:ident($input:ty) -> $output:ty, $path:literal,
     $title:literal, $description:literal) => {
        pub const $name: crate::Read = crate::Read {
            definition: crate::Definition {
                name: stringify!($function),
                method: crate::Method::Get,
                path: $path,
                kind: crate::Kind::Read,
                title: $title,
                description: $description,
                #[cfg(feature = "schema")]
                input: || schemars::schema_for!($input),
                #[cfg(feature = "schema")]
                output: Some(|| schemars::schema_for!($output)),
            },
            answer: |input, context| {
                let answer: $output = $function(crate::read_input::<$input>(input)?, context)?;
                serde_json::to_value(answer).map_err(crate::reads::unwritten)
            },
            write_answer: |input, context, to| {
                let answer: $output = $function(crate::read_input::<$input>(input)?, context)?;
                serde_json::to_writer(to, &answer).map_err(crate::reads::unwritten)
            },
        };
    };
}
use define_read;

// `map_err` hands it over.
#[expect(clippy::needless_pass_by_value)]
fn unwritten(error: serde_json::Error) -> Problem {
    Problem::new(Code::Internal, error.to_string())
}

/// The lines a list gives when nobody says how many.
pub(crate) const LINES: usize = 50;
/// The most lines a list gives at once. The page draws from memory and asks for them all.
const MOST: usize = 5000;

/// The part of a list to answer with.
#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, schemars::JsonSchema)]
pub struct Page {
    /// How many lines, 50 when it is not said, 5000 at most.
    #[serde(default)]
    pub limit: Option<usize>,
    /// How many lines to pass over.
    #[serde(default)]
    pub offset: Option<usize>,
}

impl Page {
    fn of<T>(self, all: impl Iterator<Item = T>) -> impl Iterator<Item = T> {
        all.skip(self.offset.unwrap_or(0))
            .take(self.limit.unwrap_or(LINES).min(MOST))
    }
}
