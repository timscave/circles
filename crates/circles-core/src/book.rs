//! The address book in memory: its records, and an [`Index`] kept beside them.
//!
//! The server and the page both hold one and both change it here, by applying [`Change`]s. That is
//! what makes a predicted screen and a saved one the same screen.

use std::collections::BTreeMap;
use std::fmt;
use std::ops::Range;

use serde::ser::SerializeStruct;
use serde::{Deserialize, Serialize, Serializer};

use crate::index::{Index, Indexed, Way};
use crate::{
    Agent, Change, Circle, Conversation, Date, Delta, Entity, Event, Fact, FactKind, Id, InOrder,
    Letters, Moment, Organization, Person, Place, Promise, Record, Thread, fold,
};

/// Every record of an address book at one version, as the page loads it.
#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
pub struct Snapshot {
    pub version: u64,
    /// The highest number a record ever had. A number is never given twice.
    pub last_id: Id,
    #[serde(default)]
    pub circles: Vec<Circle>,
    #[serde(default)]
    pub agents: Vec<Agent>,
    #[serde(default)]
    pub organizations: Vec<Organization>,
    #[serde(default)]
    pub people: Vec<Person>,
    #[serde(default)]
    pub threads: Vec<Thread>,
    #[serde(default)]
    pub events: Vec<Event>,
    #[serde(default)]
    pub conversations: Vec<Conversation>,
    #[serde(default)]
    pub promises: Vec<Promise>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Book {
    pub version: u64,
    last_id: Id,
    circles: BTreeMap<InOrder, Circle>,
    agents: BTreeMap<InOrder, Agent>,
    organizations: BTreeMap<InOrder, Organization>,
    people: BTreeMap<InOrder, Person>,
    threads: BTreeMap<InOrder, Thread>,
    events: BTreeMap<InOrder, Event>,
    conversations: BTreeMap<InOrder, Conversation>,
    promises: BTreeMap<InOrder, Promise>,
    pub(crate) index: Index,
}

/// A change that does not fit the address book. An operation that checks what it is given never
/// causes one, so this is a fault in the program or the file and not in what a person typed.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Broken {
    /// The record is not as it was when the change was made.
    Moved(Entity, Id),
    /// It names a record that is not there.
    Missing(Entity, Id, &'static str),
    /// It is gone and other records still name it.
    InUse(Entity, Id),
    /// The record contradicts itself.
    Shape(Entity, Id, &'static str),
    /// Two records have the same number.
    Twice(Id),
    /// The index is not the one the records give.
    Index,
}

impl fmt::Display for Broken {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Moved(entity, id) => write!(f, "{entity:?} {id} is not as it was"),
            Self::Missing(entity, id, what) => {
                write!(f, "{entity:?} {id} names no {what} that is there")
            }
            Self::InUse(entity, id) => write!(f, "{entity:?} {id} is still named by others"),
            Self::Shape(entity, id, why) => write!(f, "{entity:?} {id}: {why}"),
            Self::Twice(id) => write!(f, "two records have the number {id}"),
            Self::Index => write!(f, "the index does not match the records"),
        }
    }
}

impl std::error::Error for Broken {}

/// Puts the new state of a record in its place, if the old one is there.
fn swap<T: Indexed>(
    records: &mut BTreeMap<InOrder, T>,
    index: &mut Index,
    entity: Entity,
    id: Id,
    delta: &Delta<T>,
) -> Result<(), Broken> {
    if records.get(&InOrder(id)) != delta.before.as_ref() {
        return Err(Broken::Moved(entity, id));
    }
    if let (Some(before), Some(after)) = (&delta.before, &delta.after)
        && before.id() != after.id()
    {
        return Err(Broken::Shape(entity, id, "its number changed"));
    }
    if let Some(before) = &delta.before {
        before.index(index, Way::Out);
    }
    match &delta.after {
        Some(after) => {
            after.index(index, Way::In);
            records.insert(InOrder(id), after.clone());
        }
        None => {
            records.remove(&InOrder(id));
        }
    }
    Ok(())
}

macro_rules! accessors {
    ($($one:ident $all:ident $kind:ty, $entity:ident;)*) => {
        impl Book {
            $(
                pub fn $one(&self, id: Id) -> Option<&$kind> {
                    self.$all.get(&InOrder(id))
                }

                pub fn $all(&self) -> impl DoubleEndedIterator<Item = &$kind> + ExactSizeIterator {
                    self.$all.values()
                }
            )*

            /// Whether a record is there, and what it is.
            pub fn entity(&self, id: Id) -> Option<Entity> {
                $(if self.$all.contains_key(&InOrder(id)) { return Some(Entity::$entity); })*
                None
            }

            fn swap(&mut self, change: &Change) -> Result<(), Broken> {
                let id = change.id();
                match change {
                    $(Change::$entity(delta) => {
                        swap(&mut self.$all, &mut self.index, Entity::$entity, id, delta)
                    })*
                }
            }

            fn check_record(&self, entity: Entity, id: Id) -> Result<(), Broken> {
                match entity {
                    $(Entity::$entity => match self.$all.get(&InOrder(id)) {
                        Some(record) => record.check(self),
                        None if self.is_named(id) => Err(Broken::InUse(entity, id)),
                        None => Ok(()),
                    })*
                }
            }

            /// The book a snapshot holds.
            pub fn load(snapshot: Snapshot) -> Result<Self, Broken> {
                let mut book = Self { version: snapshot.version, ..Self::default() };
                book.last_id = snapshot.last_id;
                $(
                    let all = snapshot.$all.len();
                    for record in &snapshot.$all {
                        record.index(&mut book.index, Way::Pile);
                        book.last_id = book.last_id.max(record.id);
                    }
                    // At once: they come in their order.
                    let records = snapshot.$all.into_iter();
                    book.$all = records.map(|record| (InOrder(record.id), record)).collect();
                    if book.$all.len() < all {
                        return Err(Broken::Twice(book.last_id));
                    }
                )*
                book.index.order();
                Ok(book)
            }

            /// How many records there are.
            pub fn len(&self) -> usize {
                0 $(+ self.$all.len())*
            }

            /// Everything in it, record by record: each fits the others, no two share a number, and
            /// the index is the one the records give.
            pub fn check(&self) -> Result<(), Broken> {
                let mut index = Index::default();
                let mut seen = std::collections::HashSet::new();
                $(
                    for record in self.$all.values() {
                        if !seen.insert(record.id) {
                            return Err(Broken::Twice(record.id));
                        }
                        record.check(self)?;
                        record.index(&mut index, Way::In);
                    }
                )*
                if index == self.index { Ok(()) } else { Err(Broken::Index) }
            }
        }

        impl Serialize for Book {
            fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
                struct All<'a, T>(&'a BTreeMap<InOrder, T>);
                impl<T: Serialize> Serialize for All<'_, T> {
                    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
                        serializer.collect_seq(self.0.values())
                    }
                }
                let mut all = serializer.serialize_struct("Snapshot", 10)?;
                all.serialize_field("version", &self.version)?;
                all.serialize_field("last_id", &self.last_id)?;
                $(all.serialize_field(stringify!($all), &All(&self.$all))?;)*
                all.end()
            }
        }
    };
}
accessors! {
    circle circles Circle, Circle;
    agent agents Agent, Agent;
    organization organizations Organization, Organization;
    person people Person, Person;
    thread threads Thread, Thread;
    event events Event, Event;
    conversation conversations Conversation, Conversation;
    promise promises Promise, Promise;
}

impl Book {
    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }

    /// The highest number a record ever had.
    pub fn last_id(&self) -> Id {
        self.last_id
    }

    /// Applies changes, all of them or none.
    pub fn apply(&mut self, changes: &[Change]) -> Result<(), Broken> {
        let last_id = self.last_id;
        for (at, change) in changes.iter().enumerate() {
            if let Err(broken) = self.swap(change) {
                self.take_back(&changes[..at]);
                self.last_id = last_id;
                return Err(broken);
            }
            self.last_id = self.last_id.max(change.id());
        }
        // Each record is looked at once all are in place: a new conversation may name a person who
        // comes with it.
        for change in changes {
            if let Err(broken) = self.check_record(change.entity(), change.id()) {
                self.take_back(changes);
                self.last_id = last_id;
                return Err(broken);
            }
        }
        Ok(())
    }

    /// Takes changes back that were applied, the last one first.
    pub fn take_back(&mut self, changes: &[Change]) {
        for change in changes.iter().rev() {
            self.swap(&change.clone().inverse())
                .expect("a change that was applied can be taken back");
        }
    }

    /// Looks at the book as these changes would leave it, and leaves it as it was.
    pub fn trial<T>(
        &mut self,
        changes: &[Change],
        look: impl FnOnce(&Self) -> T,
    ) -> Result<T, Broken> {
        let last_id = self.last_id;
        self.apply(changes)?;
        let seen = look(self);
        self.take_back(changes);
        self.last_id = last_id;
        Ok(seen)
    }

    /// Whether another record names this one.
    fn is_named(&self, id: Id) -> bool {
        fn pairs(set: &std::collections::BTreeSet<(Id, InOrder)>, id: Id) -> bool {
            set.range((id, InOrder::FIRST)..=(id, InOrder::LAST))
                .next()
                .is_some()
        }
        let index = &self.index;
        let from = (id, Date::FIRST, InOrder::FIRST);
        let to = (id, Date::LAST, InOrder::LAST);
        index.person_conversations.range(from..=to).next().is_some()
            || index.thread_conversations.range(from..=to).next().is_some()
            || [
                &index.event_conversations,
                &index.person_promises,
                &index.thread_promises,
                &index.conversation_promises,
                &index.person_threads,
                &index.organization_threads,
                &index.thread_events,
                &index.organization_people,
                &index.circle_people,
            ]
            .into_iter()
            .any(|set| pairs(set, id))
            || self.person_events(id).next().is_some()
            || index
                .recorded
                .range((id, Moment::FIRST, InOrder::FIRST)..)
                .next()
                .is_some_and(|&(agent, ..)| agent == id)
    }

    /// The person with exactly this name, whatever its capitals and accents.
    pub fn people_named(&self, name: &str) -> impl Iterator<Item = &Person> {
        named(&self.index.people_by_name, fold(name)).filter_map(|id| self.person(id))
    }

    /// The full names of his people that stand in a text, each with where it is and whose it is. A name
    /// is two words or more, and one that several people have is nobody's.
    pub fn people_in(&self, text: &str) -> Vec<(Range<usize>, &Person)> {
        let mut found = Vec::new();
        let mut at = 0;
        while at < text.len() {
            let begins = text[at..].starts_with(char::is_alphabetic)
                && !text[..at].ends_with(char::is_alphanumeric);
            if let Some((end, person)) = begins.then(|| self.name_at(text, at)).flatten() {
                found.push((at..end, person));
                at = end;
            } else {
                at += text[at..].chars().next().map_or(1, char::len_utf8);
            }
        }
        found
    }

    /// The person whose full name stands at a place in a text.
    fn name_at(&self, text: &str, at: usize) -> Option<(usize, &Person)> {
        let mut found = None;
        let mut words = 0;
        let mut end = at;
        // No name in an address book is longer than this many words.
        for word in text[at..].split_inclusive(char::is_whitespace).take(6) {
            let bare = word
                .trim_end()
                .trim_end_matches([',', '.', ';', ':', ')', '’']);
            words += 1;
            let stop = end + bare.len();
            let named = fold(&text[at..stop]);
            if words > 1 {
                let mut people = self.people_named(&named);
                if let Some(person) = people.next()
                    && people.next().is_none()
                {
                    found = Some((stop, person));
                }
            }
            if bare.len() < word.trim_end().len() || !self.begins_a_name(&named) {
                break;
            }
            end += word.len();
        }
        found
    }

    /// Whether the name of someone begins with these folded words. Most words of a text begin none.
    fn begins_a_name(&self, folded: &str) -> bool {
        let from = (folded.to_owned(), InOrder::FIRST);
        let next = self.index.people_by_name.range(from..).next();
        next.is_some_and(|(name, _)| name.starts_with(folded))
    }

    pub fn organizations_named(&self, name: &str) -> impl Iterator<Item = &Organization> {
        named(&self.index.organizations_by_name, fold(name)).filter_map(|id| self.organization(id))
    }

    /// Everyone, by name.
    pub fn people_by_name(&self) -> impl Iterator<Item = &Person> {
        let names = self.index.people_by_name.iter();
        names.filter_map(|&(_, InOrder(id))| self.person(id))
    }

    /// Every organization, by name.
    pub fn organizations_by_name(&self) -> impl Iterator<Item = &Organization> {
        let names = self.index.organizations_by_name.iter();
        names.filter_map(|&(_, InOrder(id))| self.organization(id))
    }

    /// What a record says, without capitals and accents, for search.
    pub fn text(&self, id: Id) -> &str {
        self.index.texts.get(&id).map_or("", |text| &text.text)
    }

    /// What the text of a record is made of.
    pub fn letters(&self, id: Id) -> Letters {
        let text = self.index.texts.get(&id);
        text.map_or_else(Letters::default, |text| text.letters)
    }

    /// The people of a circle, in the order they were added.
    pub fn circle_people(&self, circle: Id) -> impl Iterator<Item = &Person> {
        second(&self.index.circle_people, circle).filter_map(|id| self.person(id))
    }

    /// The conversations with a person, the latest first.
    pub fn person_conversations(
        &self,
        person: Id,
    ) -> impl DoubleEndedIterator<Item = &Conversation> {
        dated(&self.index.person_conversations, person).filter_map(|id| self.conversation(id))
    }

    /// The conversations that are part of a thread, the latest first.
    pub fn thread_conversations(
        &self,
        thread: Id,
    ) -> impl DoubleEndedIterator<Item = &Conversation> {
        dated(&self.index.thread_conversations, thread).filter_map(|id| self.conversation(id))
    }

    /// The conversations whose text may hold words made of these letters, the latest first.
    pub fn conversations_with(&self, letters: Letters) -> impl Iterator<Item = Id> {
        let all = self.index.conversations.iter().rev();
        all.filter(move |(.., text)| text.hold(letters))
            .map(|&(_, InOrder(id), _)| id)
    }

    /// Every conversation, the latest first.
    pub fn latest_conversations(&self) -> impl Iterator<Item = &Conversation> {
        let all = self.index.conversations.iter().rev();
        all.filter_map(|&(_, InOrder(id), _)| self.conversation(id))
    }

    /// The conversation that tells how an event went.
    pub fn event_conversation(&self, event: Id) -> Option<&Conversation> {
        second(&self.index.event_conversations, event).find_map(|id| self.conversation(id))
    }

    /// The promises between him and a person, open or not.
    pub fn person_promises(&self, person: Id) -> impl Iterator<Item = &Promise> {
        second(&self.index.person_promises, person).filter_map(|id| self.promise(id))
    }

    pub fn thread_promises(&self, thread: Id) -> impl Iterator<Item = &Promise> {
        second(&self.index.thread_promises, thread).filter_map(|id| self.promise(id))
    }

    /// The promises made in a conversation, or found kept in it.
    pub fn conversation_promises(&self, conversation: Id) -> impl Iterator<Item = &Promise> {
        second(&self.index.conversation_promises, conversation).filter_map(|id| self.promise(id))
    }

    pub fn open_promises(&self) -> impl Iterator<Item = &Promise> {
        let open = self.index.open_promises.iter();
        open.filter_map(|&InOrder(id)| self.promise(id))
    }

    /// The open promises that have a day, in a range of days, the soonest first.
    pub fn dated_promises(&self, from: Date, to: Date) -> impl Iterator<Item = &Promise> {
        let days = self.index.dated_promises.range((from, InOrder::FIRST)..);
        days.take_while(move |&&(on, _)| on <= to)
            .filter_map(|&(_, InOrder(id))| self.promise(id))
    }

    /// The promises that were kept or let go, the latest first.
    pub fn closed_promises(&self) -> impl Iterator<Item = &Promise> {
        let closed = self.index.closed_promises.iter().rev();
        closed.filter_map(|&(_, InOrder(id))| self.promise(id))
    }

    /// The threads a person is in, open or not.
    pub fn person_threads(&self, person: Id) -> impl Iterator<Item = &Thread> {
        second(&self.index.person_threads, person).filter_map(|id| self.thread(id))
    }

    pub fn organization_threads(&self, organization: Id) -> impl Iterator<Item = &Thread> {
        second(&self.index.organization_threads, organization).filter_map(|id| self.thread(id))
    }

    /// Every event with a person, the earliest first.
    pub fn person_events(&self, person: Id) -> impl DoubleEndedIterator<Item = &Event> {
        self.person_events_from(person, Date::FIRST)
    }

    /// The events with a person from a day on, the earliest first.
    pub fn person_events_from(
        &self,
        person: Id,
        from: Date,
    ) -> impl DoubleEndedIterator<Item = &Event> {
        let first = (person, from, None, InOrder::FIRST);
        let last = (person, Date::LAST, Some(crate::Time::LAST), InOrder::LAST);
        let events = self.index.person_events.range(first..=last);
        events.filter_map(|&(.., InOrder(id))| self.event(id))
    }

    pub fn thread_events(&self, thread: Id) -> impl Iterator<Item = &Event> {
        second(&self.index.thread_events, thread).filter_map(|id| self.event(id))
    }

    /// The events of a range of days, the earliest first. One without a time comes before the
    /// others of its day.
    pub fn events_between(&self, from: Date, to: Date) -> impl Iterator<Item = &Event> {
        let days = self.index.events.range((from, None, InOrder::FIRST)..);
        days.take_while(move |&&(on, ..)| on <= to)
            .filter_map(|&(.., InOrder(id))| self.event(id))
    }

    /// Everyone tied to an organization by a role or a study, now or before.
    pub fn organization_people(&self, organization: Id) -> impl Iterator<Item = &Person> {
        second(&self.index.organization_people, organization).filter_map(|id| self.person(id))
    }

    /// Whose birthday falls on a day.
    pub fn birthdays(&self, on: Date) -> impl Iterator<Item = &Person> {
        let born = |month: u8, day: u8| {
            let days = &self.index.birthdays;
            days.range((month, day, InOrder::FIRST)..=(month, day, InOrder::LAST))
        };
        let (month, day) = (on.month().number(), on.day());
        // Someone born on 29 February has theirs on 28 February when there is no 29th.
        let leap = month == 2 && day == 28 && on.month().days() == 28;
        born(month, day)
            .chain(leap.then(|| born(2, 29)).into_iter().flatten())
            .filter_map(|&(.., InOrder(id))| self.person(id))
    }

    /// The records with something an agent recorded that he has not checked.
    pub fn unchecked(&self) -> impl Iterator<Item = (Entity, Id)> {
        let all = self.index.unchecked.iter();
        all.map(|&(entity, InOrder(id))| (entity, id))
    }

    /// How much an agent recorded that is still there, and when it last did.
    pub fn recorded_by(&self, agent: Id) -> (usize, Option<Moment>) {
        let all = self
            .index
            .recorded
            .range((agent, Moment::FIRST, InOrder::FIRST)..);
        let mut all = all.take_while(|&&(one, ..)| one == agent);
        let first = all.next();
        let (count, last) = all.fold((usize::from(first.is_some()), first), |(count, _), one| {
            (count + 1, Some(one))
        });
        (count, last.map(|&(_, at, _)| at))
    }
}

fn second(
    pairs: &std::collections::BTreeSet<(Id, InOrder)>,
    first: Id,
) -> impl DoubleEndedIterator<Item = Id> {
    pairs
        .range((first, InOrder::FIRST)..=(first, InOrder::LAST))
        .map(|&(_, InOrder(id))| id)
}

/// The numbers under one record, the latest day first.
fn dated(
    days: &std::collections::BTreeSet<(Id, Date, InOrder)>,
    of: Id,
) -> impl DoubleEndedIterator<Item = Id> {
    days.range((of, Date::FIRST, InOrder::FIRST)..=(of, Date::LAST, InOrder::LAST))
        .rev()
        .map(|&(.., InOrder(id))| id)
}

fn named(
    names: &std::collections::BTreeSet<(String, InOrder)>,
    name: String,
) -> impl Iterator<Item = Id> {
    let from = (name.clone(), InOrder::FIRST);
    names
        .range(from..)
        .take_while(move |(one, _)| *one == name)
        .map(|&(_, InOrder(id))| id)
}

/// A record that knows what it needs to be sound.
trait Sound: Record {
    fn check(&self, book: &Book) -> Result<(), Broken>;
}

struct Check<'a> {
    book: &'a Book,
    entity: Entity,
    id: Id,
}

impl Check<'_> {
    fn that(&self, sound: bool, why: &'static str) -> Result<(), Broken> {
        if sound {
            Ok(())
        } else {
            Err(Broken::Shape(self.entity, self.id, why))
        }
    }

    fn there(&self, there: bool, what: &'static str) -> Result<(), Broken> {
        if there {
            Ok(())
        } else {
            Err(Broken::Missing(self.entity, self.id, what))
        }
    }

    /// Everything belongs to a person.
    fn people(&self, people: &[Id]) -> Result<(), Broken> {
        self.that(!people.is_empty(), "it has nobody")?;
        self.once(people)?;
        let all = people
            .iter()
            .all(|id| self.book.people.contains_key(&InOrder(*id)));
        self.there(all, "person")
    }

    fn once(&self, ids: &[Id]) -> Result<(), Broken> {
        let twice = ids
            .iter()
            .enumerate()
            .any(|(at, id)| ids[..at].contains(id));
        self.that(!twice, "it names the same one twice")
    }

    fn thread(&self, thread: Option<Id>) -> Result<(), Broken> {
        let there = thread.is_none_or(|id| self.book.threads.contains_key(&InOrder(id)));
        self.there(there, "thread")
    }

    fn mark(&self, mark: Option<&crate::Mark>) -> Result<(), Broken> {
        let there = mark.is_none_or(|mark| self.book.agents.contains_key(&InOrder(mark.agent)));
        self.there(there, "agent")
    }

    fn place(&self, place: Option<&Place>) -> Result<(), Broken> {
        let there = place
            .and_then(Place::organization)
            .is_none_or(|id| self.book.organizations.contains_key(&InOrder(id)));
        self.there(there, "organization")
    }

    fn facts(&self, facts: &[Fact]) -> Result<(), Broken> {
        let about = facts.iter().filter(|one| one.kind == FactKind::About);
        self.that(about.count() <= 1, "it has two texts about it")?;
        for fact in facts {
            self.that(!fact.text.is_empty(), "a line of the profile is empty")?;
            self.mark(fact.mark.as_ref())?;
        }
        Ok(())
    }

    fn entries(&self, mut entries: Vec<u32>) -> Result<(), Broken> {
        entries.sort_unstable();
        let twice = entries.windows(2).any(|two| two[0] == two[1]);
        self.that(!twice, "two entries of the profile share a number")
    }

    fn days(&self, every: Option<u16>) -> Result<(), Broken> {
        self.that(every != Some(0), "a rhythm of no days")
    }
}

macro_rules! sound {
    ($($kind:ident |$record:ident, $check:ident| $body:block)*) => {$(
        impl Sound for $kind {
            fn check(&self, book: &Book) -> Result<(), Broken> {
                let $record = self;
                let $check = Check { book, entity: Entity::$kind, id: self.id };
                $body
            }
        }
    )*};
}
sound! {
    Circle |circle, check| {
        check.that(!circle.name.is_empty(), "it has no name")?;
        check.days(circle.every)
    }
    Agent |agent, check| {
        check.that(!agent.name.is_empty(), "it has no name")
    }
    Organization |organization, check| {
        check.that(!organization.name.is_empty(), "it has no name")?;
        check.entries(organization.facts.iter().map(|one| one.entry).collect())?;
        check.mark(organization.mark.as_ref())?;
        check.facts(&organization.facts)
    }
    Person |person, check| {
        check.that(!person.name.is_empty(), "it has no name")?;
        check.once(&person.circles)?;
        let circles = person.circles.iter().all(|id| check.book.circles.contains_key(&InOrder(*id)));
        check.there(circles, "circle")?;
        check.that(person.rhythm != Some(crate::OwnRhythm::Days(0)), "a rhythm of no days")?;
        let roles = person.roles.iter().map(|one| one.entry);
        let studies = person.studies.iter().map(|one| one.entry);
        let facts = person.facts.iter().map(|one| one.entry);
        check.entries(roles.chain(studies).chain(facts).collect())?;
        for role in &person.roles {
            check.place(role.at.as_ref())?;
            check.mark(role.mark.as_ref())?;
        }
        for study in &person.studies {
            check.place(study.at.as_ref())?;
            check.mark(study.mark.as_ref())?;
        }
        check.mark(person.mark.as_ref())?;
        check.mark(person.birthday_mark.as_ref())?;
        check.facts(&person.facts)
    }
    Thread |thread, check| {
        check.that(!thread.title.is_empty(), "it has no title")?;
        check.days(thread.every)?;
        let there = thread.organization.is_none_or(|id| check.book.organizations.contains_key(&InOrder(id)));
        check.there(there, "organization")?;
        check.people(&thread.people)
    }
    Event |event, check| {
        check.that(!event.what.is_empty(), "it does not say what")?;
        check.thread(event.thread)?;
        check.mark(event.mark.as_ref())?;
        check.people(&event.people)
    }
    Conversation |conversation, check| {
        check.thread(conversation.thread)?;
        check.mark(conversation.mark.as_ref())?;
        if let Some(id) = conversation.event {
            let event = check.book.events.get(&InOrder(id));
            check.there(event.is_some(), "event")?;
            check.that(event.is_some_and(|one| !one.missed), "its event did not happen")?;
        }
        check.people(&conversation.people)
    }
    Promise |promise, check| {
        check.that(!promise.what.is_empty(), "it does not say what")?;
        check.thread(promise.thread)?;
        check.mark(promise.mark.as_ref())?;
        let closed = promise.closed.and_then(|closed| closed.conversation);
        for id in [promise.conversation, closed].into_iter().flatten() {
            check.there(check.book.conversations.contains_key(&InOrder(id)), "conversation")?;
        }
        check.people(&promise.people)
    }
}
