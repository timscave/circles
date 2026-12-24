//! A record as a row: its kind and its fields as JSON.

use circles_core::{
    Agent, Change, Circle, Conversation, Delta, Entity, Event, Id, Organization, Person, Promise,
    Snapshot, Thread,
};
use serde::de::DeserializeOwned;

use crate::{Result, StoreError};

/// The word of a kind in the file.
pub(crate) fn word(entity: Entity) -> &'static str {
    match entity {
        Entity::Circle => "circle",
        Entity::Agent => "agent",
        Entity::Organization => "organization",
        Entity::Person => "person",
        Entity::Thread => "thread",
        Entity::Event => "event",
        Entity::Conversation => "conversation",
        Entity::Promise => "promise",
    }
}

pub(crate) fn entity(text: &str) -> Result<Entity> {
    Entity::ALL
        .iter()
        .copied()
        .find(|&one| word(one) == text)
        .ok_or_else(|| StoreError::Unreadable(format!("a record of the kind {text}")))
}

fn read<T: DeserializeOwned>(id: Id, text: &str) -> Result<T> {
    serde_json::from_str(text)
        .map_err(|error| StoreError::Unreadable(format!("record {id}: {error}")))
}

macro_rules! rows {
    ($($name:ident $all:ident;)*) => {
        /// What a change leaves of its record, as the file keeps it.
        pub(crate) fn after(change: &Change) -> Result<Option<String>> {
            match change {
                $(Change::$name(delta) => {
                    Ok(delta.after.as_ref().map(serde_json::to_string).transpose()?)
                })*
            }
        }

        /// A change, from what the file had of the record before it and after it.
        pub(crate) fn change(
            entity: Entity,
            id: Id,
            before: Option<&str>,
            after: Option<&str>,
        ) -> Result<Change> {
            match entity {
                $(Entity::$name => Ok(Change::$name(Delta {
                    before: before.map(|text| read::<$name>(id, text)).transpose()?,
                    after: after.map(|text| read::<$name>(id, text)).transpose()?,
                })),)*
            }
        }

        /// Puts a row among the records of its kind.
        pub(crate) fn put(
            snapshot: &mut Snapshot,
            entity: Entity,
            id: Id,
            text: &str,
        ) -> Result<()> {
            match entity {
                $(Entity::$name => snapshot.$all.push(read(id, text)?),)*
            }
            Ok(())
        }
    };
}
rows! {
    Circle circles;
    Agent agents;
    Organization organizations;
    Person people;
    Thread threads;
    Event events;
    Conversation conversations;
    Promise promises;
}
