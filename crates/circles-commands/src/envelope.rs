//! What every write takes beside its own fields, and what every write answers.

use circles_core::{Change, Id};
use circles_ops::{NextContact, Problem};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// The fields every write takes.
#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
pub struct Envelope {
    /// Say what it would do and change nothing.
    #[serde(default)]
    pub dry_run: bool,
    /// A text you choose, for a write you may send again. The same key a second time answers with
    /// the first result and changes nothing.
    #[serde(default)]
    pub idempotency_key: Option<String>,
    /// Why, in a few words. It is kept with the change.
    #[serde(default)]
    pub reason: Option<String>,
    /// The version you had seen. The write is refused when what it touches has changed since.
    #[serde(default)]
    pub based_on: Option<u64>,
    /// Answer with the records it changed too, for a client that holds the address book.
    #[serde(default)]
    pub patch: bool,
}

const FIELDS: [&str; 5] = ["dry_run", "idempotency_key", "reason", "based_on", "patch"];

impl Envelope {
    /// Takes the fields of the envelope out of an input.
    pub fn take(input: &mut Value) -> Result<Self, Problem> {
        let Some(fields) = input.as_object_mut() else {
            return Ok(Self::default());
        };
        let own: Map<_, _> = FIELDS
            .iter()
            .filter_map(|&field| Some((field.to_owned(), fields.remove(field)?)))
            .collect();
        let mut envelope: Self = circles_ops::read_input(Value::Object(own))?;
        for text in [&mut envelope.idempotency_key, &mut envelope.reason] {
            *text = text
                .take()
                .map(|text| text.trim().to_owned())
                .filter(|text| !text.is_empty());
        }
        Ok(envelope)
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct WriteResult {
    /// What it did, in a sentence.
    pub did: String,
    /// The version of the address book after it.
    pub version: u64,
    pub dry_run: bool,
    /// The record it made or changed. Nothing for one that a dry run would make.
    pub record: Option<Id>,
    /// The next contact of each person it concerned, before and after.
    pub next_contacts: Vec<NextContact>,
    /// What to know beside the sentence.
    pub notes: Vec<String>,
    /// The key of an agent that was just added. It is never shown again.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key: Option<String>,
    /// What it did to each record, when it was asked for.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schemars(with = "Option<Vec<Value>>")]
    pub patch: Option<Vec<Change>>,
}
