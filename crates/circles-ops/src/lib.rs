//! What an address book can be asked and told, without a file.
//!
//! Each operation is its input and one function: a read answers from the [`Book`], and a write
//! plans the changes it makes to it and says what it did. The server and the page run the same
//! ones, so the page can show a change the moment it is asked for, and the server's answer agrees.

use circles_core::{Book, Change, Date, Id, Mark, Moment};
use schemars::JsonSchema;
#[cfg(feature = "schema")]
use schemars::Schema;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

mod draft;
mod effect;
mod envelope;
mod links;
mod names;
mod problem;
pub mod reads;
pub mod views;
pub mod writes;

pub use effect::{NextContact, next_contacts, next_days};
pub use envelope::{Envelope, WriteResult};
pub use names::{Ref, organization, person, thread};
pub use problem::{Candidate, Code, Problem};

/// What an operation works from.
#[derive(Clone, Copy)]
pub struct Context<'a> {
    pub book: &'a Book,
    pub now: Moment,
    /// The number the next record gets. The page takes numbers below zero.
    pub next_id: Id,
    /// The agent that asks. None is him.
    pub agent: Option<Id>,
}

impl<'a> Context<'a> {
    /// To read, as him. A read makes no record, so it needs no number.
    pub fn reading(book: &'a Book, now: Moment) -> Self {
        Self {
            book,
            now,
            next_id: 0,
            agent: None,
        }
    }
}

impl Context<'_> {
    pub fn today(&self) -> Date {
        self.now.date
    }

    /// What is put on a record made now: the agent's name when one makes it.
    pub fn mark(&self) -> Option<Mark> {
        self.agent.map(|agent| Mark {
            agent,
            at: self.now,
            checked: false,
        })
    }

    /// The number for the record after `made` others.
    pub(crate) fn id_after(&self, made: usize) -> Id {
        let made = Id::try_from(made).unwrap_or(Id::MAX);
        if self.next_id < 0 {
            self.next_id - made
        } else {
            self.next_id + made
        }
    }
}

/// What a write does.
#[derive(Clone, Debug, PartialEq)]
pub struct Plan {
    pub changes: Vec<Change>,
    /// What it did, in a sentence. The list of changes, the notice and the result show this one.
    pub did: String,
    /// The record it made or changed.
    pub record: Option<Id>,
    /// Whose next contact tells its effect.
    pub people: Vec<Id>,
    /// What a caller should know beside the sentence.
    pub notes: Vec<String>,
}

/// What an operation may do.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    Read,
    /// Adds something, which an agent that may record can do.
    Add,
    /// Changes something. Only he does.
    Edit,
    /// Takes something away. Only he does.
    Remove,
}

impl Kind {
    pub fn writes(self) -> bool {
        self != Self::Read
    }

    pub fn is_for_agents(self) -> bool {
        matches!(self, Self::Read | Self::Add)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Method {
    Get,
    Post,
    Put,
    Patch,
    Delete,
}

impl Method {
    pub fn word(self) -> &'static str {
        match self {
            Self::Get => "GET",
            Self::Post => "POST",
            Self::Put => "PUT",
            Self::Patch => "PATCH",
            Self::Delete => "DELETE",
        }
    }
}

/// An operation as every door presents it.
#[derive(Clone, Copy, Debug)]
pub struct Definition {
    /// The MCP tool, the operation id in OpenAPI and the command.
    pub name: &'static str,
    pub method: Method,
    /// Under `/v1`. A part in braces is a field of the input.
    pub path: &'static str,
    pub kind: Kind,
    /// A few words, as a title.
    pub title: &'static str,
    /// What it does and what to give it, for an agent and for the documentation.
    pub description: &'static str,
    #[cfg(feature = "schema")]
    pub input: fn() -> Schema,
    /// The result of a read. A write answers with the result all writes share.
    #[cfg(feature = "schema")]
    pub output: Option<fn() -> Schema>,
}

pub struct Read {
    pub definition: Definition,
    pub answer: fn(Value, &Context<'_>) -> Result<Value, Problem>,
    /// The same, written as JSON at once. A long list takes a third of the time.
    pub write_answer: fn(Value, &Context<'_>, &mut Vec<u8>) -> Result<(), Problem>,
}

pub struct Write {
    pub definition: Definition,
    pub plan: fn(Value, &Context<'_>) -> Result<Plan, Problem>,
}

/// Reads the input of an operation, and says what is wrong with it in words.
pub fn read_input<T: DeserializeOwned>(input: Value) -> Result<T, Problem> {
    let input = if input.is_null() {
        Value::Object(serde_json::Map::new())
    } else {
        input
    };
    serde_json::from_value(input).map_err(|error| {
        let message = error.to_string();
        let message = match message
            .strip_prefix("missing field `")
            .and_then(|m| m.split('`').next())
        {
            Some(field) => format!("\"{field}\" is missing."),
            None => format!("The input cannot be read: {message}."),
        };
        Problem::invalid(message)
    })
}

/// A field that can be left alone (not there), emptied (null) or set.
pub(crate) fn given<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: Deserializer<'de>,
{
    Option::deserialize(deserializer).map(Some)
}

/// The input of an operation that asks for nothing.
#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Nothing {}

pub fn read(name: &str) -> Option<&'static Read> {
    reads::ALL.iter().find(|read| read.definition.name == name)
}

pub fn write(name: &str) -> Option<&'static Write> {
    writes::ALL
        .iter()
        .find(|write| write.definition.name == name)
}
