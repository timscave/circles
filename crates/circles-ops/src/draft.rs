//! Changes being put together: records are edited in a draft, which knows how each was before.

use std::collections::BTreeMap;

use circles_core::{
    Agent, Book, Change, Circle, Conversation, Delta, Event, Id, Organization, Person, Promise,
    Record, Thread,
};

use crate::{Context, Plan};

type Staged<T> = BTreeMap<Id, Option<T>>;

/// What a write is about to do. A record that is touched twice changes once.
pub(crate) struct Draft<'a> {
    pub context: &'a Context<'a>,
    made: usize,
    circles: Staged<Circle>,
    agents: Staged<Agent>,
    organizations: Staged<Organization>,
    people: Staged<Person>,
    threads: Staged<Thread>,
    events: Staged<Event>,
    conversations: Staged<Conversation>,
    promises: Staged<Promise>,
}

/// A kind of record a draft can hold.
pub(crate) trait Drafted: Record {
    fn find(book: &Book, id: Id) -> Option<&Self>;
    fn staged<'a>(draft: &'a mut Draft<'_>) -> &'a mut Staged<Self>;
}

macro_rules! drafted {
    ($($kind:ident $one:ident $all:ident;)*) => {
        $(impl Drafted for $kind {
            fn find(book: &Book, id: Id) -> Option<&Self> {
                book.$one(id)
            }
            fn staged<'a>(draft: &'a mut Draft<'_>) -> &'a mut Staged<Self> {
                &mut draft.$all
            }
        })*

        impl<'a> Draft<'a> {
            pub fn new(context: &'a Context<'a>) -> Self {
                Self { context, made: 0, $($all: BTreeMap::new()),* }
            }

            fn changes(self) -> Vec<Change> {
                let book = self.context.book;
                let mut changes = Vec::new();
                $(
                    for (id, after) in self.$all {
                        let before = book.$one(id).cloned();
                        if before != after {
                            let change = $kind::change(Delta { before, after });
                            changes.push(change.keeping_last_entry());
                        }
                    }
                )*
                changes
            }
        }
    };
}
drafted! {
    Circle circle circles;
    Agent agent agents;
    Organization organization organizations;
    Person person people;
    Thread thread threads;
    Event event events;
    Conversation conversation conversations;
    Promise promise promises;
}

impl Draft<'_> {
    /// The number for a new record.
    pub fn id(&mut self) -> Id {
        let id = self.context.id_after(self.made);
        self.made += 1;
        id
    }

    pub fn add<T: Drafted>(&mut self, record: T) -> Id {
        let id = record.id();
        T::staged(self).insert(id, Some(record));
        id
    }

    /// The record as the draft has it.
    pub fn get<T: Drafted>(&mut self, id: Id) -> Option<&T> {
        let book = self.context.book;
        match T::staged(self).get(&id) {
            Some(staged) => staged.as_ref(),
            None => T::find(book, id),
        }
    }

    /// Changes a record that is there. One that the draft removed stays gone.
    pub fn edit<T: Drafted>(&mut self, id: Id, edit: impl FnOnce(&mut T)) {
        let book = self.context.book;
        let staged = T::staged(self)
            .entry(id)
            .or_insert_with(|| T::find(book, id).cloned());
        if let Some(record) = staged {
            edit(record);
        }
    }

    pub fn remove<T: Drafted>(&mut self, id: Id) {
        T::staged(self).insert(id, None);
    }

    pub fn plan(self, did: impl Into<String>, record: impl Into<Option<Id>>) -> Plan {
        Plan {
            changes: self.changes(),
            did: did.into(),
            record: record.into(),
            people: Vec::new(),
            notes: Vec::new(),
        }
    }
}

impl Plan {
    /// Whose next contact it moves.
    #[must_use]
    pub fn about(mut self, people: impl IntoIterator<Item = Id>) -> Self {
        for id in people {
            if !self.people.contains(&id) {
                self.people.push(id);
            }
        }
        self
    }

    #[must_use]
    pub fn noting(mut self, notes: impl IntoIterator<Item = String>) -> Self {
        self.notes.extend(notes);
        self
    }
}
