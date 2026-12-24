//! What the book keeps beside its records so that no list needs a walk through all of them.
//!
//! Every entry follows from one record alone, so a record is taken out and put back in the same
//! way, and the whole can be made again from the records to check it.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::hash::{BuildHasherDefault, Hasher};

use crate::{
    Agent, Circle, Conversation, Date, Entity, Event, Fact, Id, InOrder, Letters, Mark, Moment,
    Organization, Person, Promise, Record, Thread, Time, fold,
};

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Index {
    /// Person, day, conversation.
    pub person_conversations: BTreeSet<(Id, Date, InOrder)>,
    /// Thread, day, conversation.
    pub thread_conversations: BTreeSet<(Id, Date, InOrder)>,
    pub event_conversations: BTreeSet<(Id, InOrder)>,
    /// Every conversation by day, with what its text is made of: a search looks at them all.
    pub conversations: BTreeMap<(Date, InOrder), Letters>,
    pub person_promises: BTreeSet<(Id, InOrder)>,
    pub thread_promises: BTreeSet<(Id, InOrder)>,
    pub conversation_promises: BTreeSet<(Id, InOrder)>,
    pub open_promises: BTreeSet<InOrder>,
    /// The open ones that have a day.
    pub dated_promises: BTreeSet<(Date, InOrder)>,
    pub closed_promises: BTreeSet<(Date, InOrder)>,
    pub person_threads: BTreeSet<(Id, InOrder)>,
    pub organization_threads: BTreeSet<(Id, InOrder)>,
    pub person_events: BTreeSet<(Id, Date, Option<Time>, InOrder)>,
    pub events: BTreeSet<(Date, Option<Time>, InOrder)>,
    pub thread_events: BTreeSet<(Id, InOrder)>,
    /// Everyone a role or a study ties to an organization.
    pub organization_people: BTreeSet<(Id, InOrder)>,
    pub circle_people: BTreeSet<(Id, InOrder)>,
    /// Month and day of the birthday, person.
    pub birthdays: BTreeSet<(u8, u8, InOrder)>,
    /// What agents recorded and he has not checked, by record.
    pub unchecked: BTreeSet<(Entity, InOrder)>,
    /// What agents recorded: agent, when, and how many of it in a record.
    pub recorded: BTreeSet<(Id, Moment, InOrder)>,
    /// Names without capitals and accents, in their order.
    pub people_by_name: BTreeSet<(String, InOrder)>,
    pub organizations_by_name: BTreeSet<(String, InOrder)>,
    /// What a record says, folded, for search. The name or the title is the first line.
    pub texts: HashMap<Id, Text, BuildHasherDefault<ById>>,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Text {
    pub letters: Letters,
    pub text: Box<str>,
}

/// Spreads the numbers of records, which are made here and so need no defence. A search asks for
/// every text there is, and the hash of the standard library was half of its time.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct ById(u64);

impl Hasher for ById {
    fn finish(&self) -> u64 {
        self.0
    }

    fn write(&mut self, bytes: &[u8]) {
        for &byte in bytes {
            self.write_u64(u64::from(byte));
        }
    }

    fn write_i64(&mut self, id: i64) {
        self.write_u64(id.cast_unsigned());
    }

    fn write_u64(&mut self, part: u64) {
        let mixed = (self.0 ^ part).wrapping_mul(0x9e37_79b9_7f4a_7c15);
        self.0 = mixed ^ (mixed >> 32);
    }
}

fn set<T: Ord>(entries: &mut BTreeSet<T>, entry: T, on: bool) {
    if on {
        entries.insert(entry);
    } else {
        entries.remove(&entry);
    }
}

/// A record that has entries in the index.
pub(crate) trait Indexed: Record {
    /// Puts its entries in, or takes them out.
    fn index(&self, index: &mut Index, on: bool);
}

impl Index {
    fn text(&mut self, id: Id, on: bool, text: impl FnOnce() -> String) {
        if on {
            let text = text().into_boxed_str();
            let letters = Letters::of(&text);
            self.texts.insert(id, Text { letters, text });
        } else {
            self.texts.remove(&id);
        }
    }

    fn marks<'a>(
        &mut self,
        entity: Entity,
        id: Id,
        marks: impl Iterator<Item = &'a Mark>,
        on: bool,
    ) {
        let mut unchecked = false;
        for mark in marks {
            unchecked |= !mark.checked;
            set(&mut self.recorded, (mark.agent, mark.at, id.into()), on);
        }
        if unchecked {
            set(&mut self.unchecked, (entity, id.into()), on);
        }
    }
}

/// Lines that are searched one by one, each folded.
fn lines<'a>(texts: impl IntoIterator<Item = &'a str>) -> String {
    let mut all = String::new();
    for text in texts {
        if !all.is_empty() {
            all.push('\n');
        }
        all.push_str(&fold(text));
    }
    all
}

fn facts(facts: &[Fact]) -> impl Iterator<Item = &str> {
    facts.iter().map(|fact| fact.text.as_str())
}

impl Indexed for Person {
    fn index(&self, index: &mut Index, on: bool) {
        for organization in self.organizations() {
            set(
                &mut index.organization_people,
                (organization, self.id.into()),
                on,
            );
        }
        for &circle in &self.circles {
            set(&mut index.circle_people, (circle, self.id.into()), on);
        }
        if let Some(born) = self.birthday {
            set(
                &mut index.birthdays,
                (born.month(), born.day(), self.id.into()),
                on,
            );
        }
        index.marks(Entity::Person, self.id, self.marks(), on);
        set(
            &mut index.people_by_name,
            (fold(&self.name), self.id.into()),
            on,
        );
        index.text(self.id, on, || {
            lines(
                [self.name.as_str()]
                    .into_iter()
                    .chain(facts(&self.facts))
                    .chain([self.how_met.as_str(), self.city.as_str()])
                    .chain(self.roles.iter().map(|role| role.title.as_str()))
                    .chain(self.studies.iter().map(|study| study.title.as_str())),
            )
        });
    }
}

impl Indexed for Organization {
    fn index(&self, index: &mut Index, on: bool) {
        index.marks(Entity::Organization, self.id, self.marks(), on);
        set(
            &mut index.organizations_by_name,
            (fold(&self.name), self.id.into()),
            on,
        );
        index.text(self.id, on, || {
            lines(
                [self.name.as_str(), self.sector.as_str(), self.city.as_str()]
                    .into_iter()
                    .chain(facts(&self.facts)),
            )
        });
    }
}

impl Indexed for Circle {
    fn index(&self, _: &mut Index, _: bool) {}
}

impl Indexed for Agent {
    fn index(&self, _: &mut Index, _: bool) {}
}

impl Indexed for Conversation {
    fn index(&self, index: &mut Index, on: bool) {
        for &person in &self.people {
            set(
                &mut index.person_conversations,
                (person, self.on, self.id.into()),
                on,
            );
        }
        if let Some(thread) = self.thread {
            set(
                &mut index.thread_conversations,
                (thread, self.on, self.id.into()),
                on,
            );
        }
        if let Some(event) = self.event {
            set(&mut index.event_conversations, (event, self.id.into()), on);
        }
        index.marks(Entity::Conversation, self.id, self.mark.iter(), on);
        index.text(self.id, on, || fold(&self.said));
        let day = (self.on, self.id.into());
        if on {
            let letters = index.texts[&self.id].letters;
            index.conversations.insert(day, letters);
        } else {
            index.conversations.remove(&day);
        }
    }
}

impl Indexed for Promise {
    fn index(&self, index: &mut Index, on: bool) {
        for &person in &self.people {
            set(&mut index.person_promises, (person, self.id.into()), on);
        }
        if let Some(thread) = self.thread {
            set(&mut index.thread_promises, (thread, self.id.into()), on);
        }
        if let Some(conversation) = self.conversation {
            set(
                &mut index.conversation_promises,
                (conversation, self.id.into()),
                on,
            );
        }
        match (self.closed, self.due) {
            (Some(closed), _) => {
                set(&mut index.closed_promises, (closed.on, self.id.into()), on);
                if let Some(conversation) = closed.conversation {
                    set(
                        &mut index.conversation_promises,
                        (conversation, self.id.into()),
                        on,
                    );
                }
            }
            (None, due) => {
                set(&mut index.open_promises, self.id.into(), on);
                if let Some(due) = due {
                    set(&mut index.dated_promises, (due, self.id.into()), on);
                }
            }
        }
        index.marks(Entity::Promise, self.id, self.mark.iter(), on);
        index.text(self.id, on, || fold(&self.what));
    }
}

impl Indexed for Thread {
    fn index(&self, index: &mut Index, on: bool) {
        for &person in &self.people {
            set(&mut index.person_threads, (person, self.id.into()), on);
        }
        if let Some(organization) = self.organization {
            set(
                &mut index.organization_threads,
                (organization, self.id.into()),
                on,
            );
        }
        index.text(self.id, on, || {
            let line = self.ended.as_ref().map_or("", |ended| &ended.line);
            lines([self.title.as_str(), self.about.as_str(), line])
        });
    }
}

impl Indexed for Event {
    fn index(&self, index: &mut Index, on: bool) {
        for &person in &self.people {
            set(
                &mut index.person_events,
                (person, self.on, self.at, self.id.into()),
                on,
            );
        }
        if let Some(thread) = self.thread {
            set(&mut index.thread_events, (thread, self.id.into()), on);
        }
        set(&mut index.events, (self.on, self.at, self.id.into()), on);
        index.marks(Entity::Event, self.id, self.mark.iter(), on);
    }
}
