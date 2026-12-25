//! What the book keeps beside its records so that no list needs a walk through all of them.
//!
//! Every entry follows from one record alone, so a record is taken out and put back in the same
//! way, and the whole can be made again from the records to check it.

use std::collections::{BTreeSet, HashMap};
use std::hash::{BuildHasherDefault, Hasher};
use std::ops::Deref;

use crate::{
    Agent, Circle, Conversation, Date, Entity, Event, Fact, Id, InOrder, Letters, Mark, Moment,
    Organization, Person, Promise, Record, Thread, Time, fold, network::pairs,
};

/// What becomes of the entries of a record.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Way {
    In,
    Out,
    /// In once [`Index::order`] is called.
    Pile,
}

/// Entries in their order. Those of a whole address book pile up and are put in order at once, which
/// takes half the time of finding the place of each.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Entries<T> {
    in_order: BTreeSet<T>,
    pile: Vec<T>,
}

impl<T> Default for Entries<T> {
    fn default() -> Self {
        Self {
            in_order: BTreeSet::new(),
            pile: Vec::new(),
        }
    }
}

impl<T> Deref for Entries<T> {
    type Target = BTreeSet<T>;

    fn deref(&self) -> &BTreeSet<T> {
        &self.in_order
    }
}

impl<T: Ord> Entries<T> {
    fn put(&mut self, entry: T, way: Way) {
        match way {
            Way::In => {
                self.in_order.insert(entry);
            }
            Way::Out => {
                self.in_order.remove(&entry);
            }
            Way::Pile => self.pile.push(entry),
        }
    }

    fn order(&mut self) {
        self.in_order = std::mem::take(&mut self.pile).into_iter().collect();
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Index {
    /// Person, day, conversation.
    pub person_conversations: Entries<(Id, Date, InOrder)>,
    /// Two people, the one added first before the other, and a conversation that had both.
    pub together: Entries<(InOrder, InOrder, InOrder)>,
    /// Thread, day, conversation.
    pub thread_conversations: Entries<(Id, Date, InOrder)>,
    pub event_conversations: Entries<(Id, InOrder)>,
    /// Every conversation by day, with what its text is made of: a search looks at them all.
    pub conversations: Entries<(Date, InOrder, Letters)>,
    pub person_promises: Entries<(Id, InOrder)>,
    pub thread_promises: Entries<(Id, InOrder)>,
    pub conversation_promises: Entries<(Id, InOrder)>,
    pub open_promises: Entries<InOrder>,
    /// The open ones that have a day.
    pub dated_promises: Entries<(Date, InOrder)>,
    pub closed_promises: Entries<(Date, InOrder)>,
    pub person_threads: Entries<(Id, InOrder)>,
    pub organization_threads: Entries<(Id, InOrder)>,
    pub person_events: Entries<(Id, Date, Option<Time>, InOrder)>,
    pub events: Entries<(Date, Option<Time>, InOrder)>,
    pub thread_events: Entries<(Id, InOrder)>,
    /// Everyone a role or a study ties to an organization.
    pub organization_people: Entries<(Id, InOrder)>,
    pub circle_people: Entries<(Id, InOrder)>,
    /// Month and day of the birthday, person.
    pub birthdays: Entries<(u8, u8, InOrder)>,
    /// What agents recorded and he has not checked, by record.
    pub unchecked: Entries<(Entity, InOrder)>,
    /// What agents recorded: agent, when, and how many of it in a record.
    pub recorded: Entries<(Id, Moment, InOrder)>,
    /// Names without capitals and accents, in their order.
    pub people_by_name: Entries<(String, InOrder)>,
    pub organizations_by_name: Entries<(String, InOrder)>,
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

/// A record that has entries in the index.
pub(crate) trait Indexed: Record {
    fn index(&self, index: &mut Index, way: Way);
}

impl Index {
    /// Puts what was piled up in its place.
    pub fn order(&mut self) {
        self.person_conversations.order();
        self.together.order();
        self.thread_conversations.order();
        self.event_conversations.order();
        self.conversations.order();
        self.person_promises.order();
        self.thread_promises.order();
        self.conversation_promises.order();
        self.open_promises.order();
        self.dated_promises.order();
        self.closed_promises.order();
        self.person_threads.order();
        self.organization_threads.order();
        self.person_events.order();
        self.events.order();
        self.thread_events.order();
        self.organization_people.order();
        self.circle_people.order();
        self.birthdays.order();
        self.unchecked.order();
        self.recorded.order();
        self.people_by_name.order();
        self.organizations_by_name.order();
    }

    /// Gives what the text is made of, also when it is taken out.
    fn text(&mut self, id: Id, way: Way, text: impl FnOnce() -> String) -> Letters {
        if way == Way::Out {
            let text = self.texts.remove(&id);
            return text.map_or_else(Letters::default, |text| text.letters);
        }
        let text = text().into_boxed_str();
        let letters = Letters::of(&text);
        self.texts.insert(id, Text { letters, text });
        letters
    }

    fn marks<'a>(
        &mut self,
        entity: Entity,
        id: Id,
        marks: impl Iterator<Item = &'a Mark>,
        way: Way,
    ) {
        let mut unchecked = false;
        for mark in marks {
            unchecked |= !mark.checked;
            self.recorded.put((mark.agent, mark.at, id.into()), way);
        }
        if unchecked {
            self.unchecked.put((entity, id.into()), way);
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
    fn index(&self, index: &mut Index, way: Way) {
        for organization in self.organizations() {
            index
                .organization_people
                .put((organization, self.id.into()), way);
        }
        for &circle in &self.circles {
            index.circle_people.put((circle, self.id.into()), way);
        }
        if let Some(born) = self.birthday {
            index
                .birthdays
                .put((born.month(), born.day(), self.id.into()), way);
        }
        index.marks(Entity::Person, self.id, self.marks(), way);
        index
            .people_by_name
            .put((fold(&self.name), self.id.into()), way);
        index.text(self.id, way, || {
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
    fn index(&self, index: &mut Index, way: Way) {
        index.marks(Entity::Organization, self.id, self.marks(), way);
        index
            .organizations_by_name
            .put((fold(&self.name), self.id.into()), way);
        index.text(self.id, way, || {
            lines(
                [self.name.as_str(), self.sector.as_str(), self.city.as_str()]
                    .into_iter()
                    .chain(facts(&self.facts)),
            )
        });
    }
}

impl Indexed for Circle {
    fn index(&self, _: &mut Index, _: Way) {}
}

impl Indexed for Agent {
    fn index(&self, _: &mut Index, _: Way) {}
}

impl Indexed for Conversation {
    fn index(&self, index: &mut Index, way: Way) {
        for &person in &self.people {
            index
                .person_conversations
                .put((person, self.on, self.id.into()), way);
        }
        for (one, other) in pairs(&self.people) {
            index.together.put((one, other, self.id.into()), way);
        }
        if let Some(thread) = self.thread {
            index
                .thread_conversations
                .put((thread, self.on, self.id.into()), way);
        }
        if let Some(event) = self.event {
            index.event_conversations.put((event, self.id.into()), way);
        }
        index.marks(Entity::Conversation, self.id, self.mark.iter(), way);
        let letters = index.text(self.id, way, || fold(&self.said));
        let day = (self.on, self.id.into(), letters);
        index.conversations.put(day, way);
    }
}

impl Indexed for Promise {
    fn index(&self, index: &mut Index, way: Way) {
        for &person in &self.people {
            index.person_promises.put((person, self.id.into()), way);
        }
        if let Some(thread) = self.thread {
            index.thread_promises.put((thread, self.id.into()), way);
        }
        if let Some(conversation) = self.conversation {
            index
                .conversation_promises
                .put((conversation, self.id.into()), way);
        }
        match (self.closed, self.due) {
            (Some(closed), _) => {
                index.closed_promises.put((closed.on, self.id.into()), way);
                if let Some(conversation) = closed.conversation {
                    index
                        .conversation_promises
                        .put((conversation, self.id.into()), way);
                }
            }
            (None, due) => {
                index.open_promises.put(self.id.into(), way);
                if let Some(due) = due {
                    index.dated_promises.put((due, self.id.into()), way);
                }
            }
        }
        index.marks(Entity::Promise, self.id, self.mark.iter(), way);
        index.text(self.id, way, || fold(&self.what));
    }
}

impl Indexed for Thread {
    fn index(&self, index: &mut Index, way: Way) {
        for &person in &self.people {
            index.person_threads.put((person, self.id.into()), way);
        }
        if let Some(organization) = self.organization {
            index
                .organization_threads
                .put((organization, self.id.into()), way);
        }
        index.text(self.id, way, || {
            let line = self.ended.as_ref().map_or("", |ended| &ended.line);
            lines([self.title.as_str(), self.about.as_str(), line])
        });
    }
}

impl Indexed for Event {
    fn index(&self, index: &mut Index, way: Way) {
        for &person in &self.people {
            index
                .person_events
                .put((person, self.on, self.at, self.id.into()), way);
        }
        if let Some(thread) = self.thread {
            index.thread_events.put((thread, self.id.into()), way);
        }
        index.events.put((self.on, self.at, self.id.into()), way);
        index.marks(Entity::Event, self.id, self.mark.iter(), way);
    }
}
