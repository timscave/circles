//! The records of the address book, and what a change to one is.

use std::cmp::Ordering;

use serde::{Deserialize, Serialize};

use crate::{Birthday, Date, Moment, Partial};

/// The number of a record. No two records share one, whatever their kinds. The page gives numbers
/// below zero to the ones it has not saved yet.
pub type Id = i64;

/// A number in the order the records were made. Those of the page come after all the others, so
/// that a record stays in its place when the server has numbered it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct InOrder(pub Id);

impl InOrder {
    pub(crate) const FIRST: Self = Self(0);
    pub(crate) const LAST: Self = Self(Id::MIN);

    fn place(self) -> u64 {
        // The first bit is kept, and the rest of a number below zero is how far below it is.
        (self.0 ^ (self.0 >> 63 & Id::MAX)).cast_unsigned()
    }
}

impl Ord for InOrder {
    fn cmp(&self, other: &Self) -> Ordering {
        self.place().cmp(&other.place())
    }
}

impl PartialOrd for InOrder {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl From<Id> for InOrder {
    fn from(id: Id) -> Self {
        Self(id)
    }
}

/// A small choice, written as a word.
macro_rules! choice {
    ($(#[$meta:meta])* $name:ident { $($(#[$one:meta])* $variant:ident),* $(,)? }) => {
        $(#[$meta])*
        #[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
        #[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
        #[serde(rename_all = "snake_case")]
        pub enum $name { $($(#[$one])* $variant),* }

        impl $name {
            pub const ALL: &[Self] = &[$(Self::$variant),*];
        }
    };
}

choice! {
    /// How to reach someone best.
    Channel { Email, Phone, Whatsapp, Linkedin, Telegram, Signal }
}

choice! {
    OrganizationKind { Company, School, Association, PublicBody }
}

choice! {
    /// The eight colours a circle can have.
    Colour { Blue, Teal, Ochre, Violet, Rust, Green, Rose, Slate }
}

choice! {
    /// How they talked.
    How { Call, InPerson, Message, Email }
}

choice! {
    /// How they will meet.
    EventHow { InPerson, Call, Video }
}

choice! {
    /// Who owes a promise: he does, or the person.
    Owes { You, Them }
}

choice! {
    /// How a thread ended.
    Outcome { Landed, NotLanded, Dropped }
}

choice! {
    /// What an agent may do.
    Access { ReadAndRecord, ReadOnly }
}

choice! {
    /// What a line of a profile is about.
    FactKind {
        /// A paragraph about them. One at most.
        About,
        /// What to have in mind before the next conversation.
        KeepInMind,
        Skill,
        Language,
        Family,
        Interest,
        GoodToKnow,
    }
}

/// An agent recorded it, and whether he has checked it since.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct Mark {
    pub agent: Id,
    pub at: Moment,
    #[serde(default, skip_serializing_if = "is_false")]
    pub checked: bool,
}

// Serde asks for a reference.
#[expect(clippy::trivially_copy_pass_by_ref)]
fn is_false(value: &bool) -> bool {
    !value
}

/// Where a role or a study was: one of his organizations, or a name kept as text after the
/// organization was deleted.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Place {
    Organization(Id),
    Name(String),
}

impl Place {
    pub fn organization(&self) -> Option<Id> {
        match self {
            Self::Organization(id) => Some(*id),
            Self::Name(_) => None,
        }
    }
}

/// What someone does, or did: `Operations Director` at an organization, or `Cousin` with none.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Role {
    /// Its number among the entries of this profile.
    pub entry: u32,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<Place>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub from: Option<Partial>,
    /// A role with no end is still running.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub until: Option<Partial>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mark: Option<Mark>,
}

impl Role {
    pub fn is_running(&self) -> bool {
        self.until.is_none()
    }

    /// Whether the role was running on a day. An end that is not known is no limit.
    pub fn was_running_on(&self, date: Date) -> bool {
        self.from.is_none_or(|from| from.first_day() <= date)
            && self.until.is_none_or(|until| date <= until.last_day())
    }
}

/// The page numbers the entries it has not saved yet from here on, far above those of the server:
/// an agent may add one at the same time, and it takes the very number this one was about to have.
pub const UNSAVED_ENTRIES: u32 = 1_000_000_000;

/// The number after the last one that was given. Those of the page were not.
fn after_last(last: Option<u32>, entries: impl Iterator<Item = u32>) -> u32 {
    let given = entries.filter(|&entry| entry < UNSAVED_ENTRIES);
    given.fold(last.unwrap_or(0), u32::max) + 1
}

/// The next number of a profile never goes down.
fn keep_last(last: &mut Option<u32>, before: u32, now: u32) {
    if now < before {
        *last = Some(before - 1);
    }
}

/// What someone studied, and where.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Study {
    pub entry: u32,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<Place>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub from: Option<Partial>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub until: Option<Partial>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mark: Option<Mark>,
}

/// One line of a profile.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Fact {
    pub entry: u32,
    pub kind: FactKind,
    /// What the line is about, as in `How they buy`. Empty for most.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub label: String,
    pub text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mark: Option<Mark>,
}

/// A rhythm of someone's own, which wins over every other.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OwnRhythm {
    /// Never on Today, whatever the circles say.
    Never,
    Days(u16),
}

/// "Wait a week": the next contact is no sooner than a day, until they talk again.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Wait {
    pub until: Date,
    /// The last conversation when it was asked for. A later one ends the wait.
    pub after: Option<Id>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Person {
    pub id: Id,
    pub name: String,
    /// The first gives the colour of the initials.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub circles: Vec<Id>,
    /// The day the rhythm counts from before a first conversation.
    pub added_on: Date,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rhythm: Option<OwnRhythm>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wait: Option<Wait>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub how_met: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub channel: Option<Channel>,
    /// Where to reach them on their best channel.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub address: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub city: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub linkedin: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub roles: Vec<Role>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub studies: Vec<Study>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub facts: Vec<Fact>,
    /// The highest number an entry had, once that entry is removed. It is never given again.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_entry: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub birthday: Option<Birthday>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub birthday_mark: Option<Mark>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mark: Option<Mark>,
}

impl Person {
    pub fn new(id: Id, name: impl Into<String>, added_on: Date) -> Self {
        Self {
            id,
            name: name.into(),
            circles: Vec::new(),
            added_on,
            rhythm: None,
            wait: None,
            how_met: String::new(),
            channel: None,
            address: String::new(),
            city: String::new(),
            linkedin: String::new(),
            roles: Vec::new(),
            studies: Vec::new(),
            facts: Vec::new(),
            last_entry: None,
            birthday: None,
            birthday_mark: None,
            mark: None,
        }
    }

    /// The role that says who they are: the one running, and the latest when there are several.
    pub fn role(&self) -> Option<&Role> {
        let running = self.roles.iter().filter(|role| role.is_running());
        // The first of equals: `max_by_key` would take the last.
        running
            .rev()
            .max_by_key(|role| role.from.map(Partial::first_day))
    }

    /// The number of every entry of the profile.
    pub fn entries_mut(&mut self) -> Vec<&mut u32> {
        let roles = self.roles.iter_mut().map(|one| &mut one.entry);
        let studies = self.studies.iter_mut().map(|one| &mut one.entry);
        let facts = self.facts.iter_mut().map(|one| &mut one.entry);
        roles.chain(studies).chain(facts).collect()
    }

    /// The number for a new entry of the profile.
    pub fn next_entry(&self) -> u32 {
        let roles = self.roles.iter().map(|one| one.entry);
        let studies = self.studies.iter().map(|one| one.entry);
        let facts = self.facts.iter().map(|one| one.entry);
        after_last(self.last_entry, roles.chain(studies).chain(facts))
    }

    /// Every organization a role or a study names.
    pub fn organizations(&self) -> impl Iterator<Item = Id> {
        let roles = self.roles.iter().filter_map(|one| one.at.as_ref());
        let studies = self.studies.iter().filter_map(|one| one.at.as_ref());
        roles.chain(studies).filter_map(Place::organization)
    }

    /// What agents recorded here: the person, and each entry of the profile.
    pub fn marks(&self) -> impl Iterator<Item = &Mark> {
        let roles = self.roles.iter().filter_map(|one| one.mark.as_ref());
        let studies = self.studies.iter().filter_map(|one| one.mark.as_ref());
        let facts = self.facts.iter().filter_map(|one| one.mark.as_ref());
        self.mark
            .iter()
            .chain(self.birthday_mark.iter())
            .chain(roles)
            .chain(studies)
            .chain(facts)
    }

    pub fn marks_mut(&mut self) -> impl Iterator<Item = &mut Mark> {
        let roles = self.roles.iter_mut().filter_map(|one| one.mark.as_mut());
        let studies = self.studies.iter_mut().filter_map(|one| one.mark.as_mut());
        let facts = self.facts.iter_mut().filter_map(|one| one.mark.as_mut());
        self.mark
            .iter_mut()
            .chain(self.birthday_mark.iter_mut())
            .chain(roles)
            .chain(studies)
            .chain(facts)
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Organization {
    pub id: Id,
    pub name: String,
    pub kind: OrganizationKind,
    pub added_on: Date,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub sector: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub city: String,
    /// As he would say it: `About 300 people`.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub size: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub website: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub linkedin: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub address: String,
    /// About it, what to keep in mind, and what is good to know.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub facts: Vec<Fact>,
    /// The highest number an entry had, once that entry is removed. It is never given again.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_entry: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mark: Option<Mark>,
}

impl Organization {
    pub fn new(id: Id, name: impl Into<String>, added_on: Date) -> Self {
        Self {
            id,
            name: name.into(),
            kind: OrganizationKind::Company,
            added_on,
            sector: String::new(),
            city: String::new(),
            size: String::new(),
            website: String::new(),
            linkedin: String::new(),
            address: String::new(),
            facts: Vec::new(),
            last_entry: None,
            mark: None,
        }
    }

    /// The number of every entry of the profile.
    pub fn entries_mut(&mut self) -> Vec<&mut u32> {
        self.facts.iter_mut().map(|one| &mut one.entry).collect()
    }

    pub fn next_entry(&self) -> u32 {
        after_last(self.last_entry, self.facts.iter().map(|one| one.entry))
    }

    pub fn marks(&self) -> impl Iterator<Item = &Mark> {
        let facts = self.facts.iter().filter_map(|one| one.mark.as_ref());
        self.mark.iter().chain(facts)
    }

    pub fn marks_mut(&mut self) -> impl Iterator<Item = &mut Mark> {
        let facts = self.facts.iter_mut().filter_map(|one| one.mark.as_mut());
        self.mark.iter_mut().chain(facts)
    }
}

/// People of one kind, with a rhythm.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Circle {
    pub id: Id,
    pub name: String,
    pub colour: Colour,
    /// Contact every so many days. None is no rhythm.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub every: Option<u16>,
}

/// One time they talked.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Conversation {
    pub id: Id,
    pub people: Vec<Id>,
    pub how: How,
    pub on: Date,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub said: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thread: Option<Id>,
    /// The event it tells about.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub event: Option<Id>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mark: Option<Mark>,
}

/// How a promise was closed.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Closed {
    pub on: Date,
    /// False when it was let go.
    pub kept: bool,
    /// The conversation in which it turned out to be kept.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub conversation: Option<Id>,
}

/// One thing owed, in either direction.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Promise {
    pub id: Id,
    pub what: String,
    pub owes: Owes,
    /// One person as a rule.
    pub people: Vec<Id>,
    pub made_on: Date,
    /// None is "when you next talk".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub due: Option<Date>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thread: Option<Id>,
    /// The conversation it was made in, when it was logged with it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub conversation: Option<Id>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub closed: Option<Closed>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mark: Option<Mark>,
}

/// How a thread ended.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Ending {
    pub on: Date,
    pub outcome: Outcome,
    /// One line to remember.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub line: String,
}

/// One thing he is trying to land that takes several people.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Thread {
    pub id: Id,
    /// What he is trying to land.
    pub title: String,
    pub people: Vec<Id>,
    pub since: Date,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub about: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub organization: Option<Id>,
    /// A rhythm for its people while it is open, in days.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub every: Option<u16>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ended: Option<Ending>,
}

impl Thread {
    pub fn is_open(&self) -> bool {
        self.ended.is_none()
    }
}

/// A time he is with one or more of his people.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Event {
    pub id: Id,
    pub what: String,
    pub people: Vec<Id>,
    pub how: EventHow,
    pub on: Date,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<crate::Time>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thread: Option<Id>,
    /// "It did not happen".
    #[serde(default, skip_serializing_if = "is_false")]
    pub missed: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mark: Option<Mark>,
}

/// A program that reads and records for him. One that was removed stays, so that what it recorded
/// keeps its name.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Agent {
    pub id: Id,
    pub name: String,
    pub may: Access,
    pub added_on: Date,
    #[serde(default, skip_serializing_if = "is_false")]
    pub paused: bool,
    #[serde(default, skip_serializing_if = "is_false")]
    pub removed: bool,
}

/// A record before and after it changed. Without a before it is new, without an after it is gone.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Delta<T> {
    pub before: Option<T>,
    pub after: Option<T>,
}

/// A kind of record.
pub trait Record: Clone + PartialEq {
    fn id(&self) -> Id;
    fn change(delta: Delta<Self>) -> Change;
}

macro_rules! records {
    ($($name:ident;)*) => {
        /// The kinds of record.
        #[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
        #[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
        #[serde(rename_all = "snake_case")]
        pub enum Entity { $($name),* }

        impl Entity {
            pub const ALL: &[Self] = &[$(Self::$name),*];
        }

        /// One record that changed.
        #[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
        #[serde(tag = "entity", rename_all = "snake_case")]
        pub enum Change { $($name(Delta<$name>)),* }

        impl Change {
            pub fn entity(&self) -> Entity {
                match self { $(Self::$name(_) => Entity::$name),* }
            }

            /// The number of the record.
            pub fn id(&self) -> Id {
                match self {
                    $(Self::$name(delta) => {
                        delta.after.as_ref().or(delta.before.as_ref()).map_or(0, Record::id)
                    })*
                }
            }

            /// The change that takes this one back.
            #[must_use]
            pub fn inverse(self) -> Self {
                match self {
                    $(Self::$name(Delta { before, after }) => {
                        Self::$name(Delta { before: after, after: before })
                    })*
                }
            }

            /// Whether it makes the record.
            pub fn is_new(&self) -> bool {
                match self { $(Self::$name(delta) => delta.before.is_none()),* }
            }

            pub fn changes_nothing(&self) -> bool {
                match self { $(Self::$name(delta) => delta.before == delta.after),* }
            }

            /// A profile that loses its last entry keeps the number of it.
            #[must_use]
            pub fn keeping_last_entry(mut self) -> Self {
                match &mut self {
                    Self::Person(Delta { before: Some(before), after: Some(after) }) => {
                        let (before, now) = (before.next_entry(), after.next_entry());
                        keep_last(&mut after.last_entry, before, now);
                    }
                    Self::Organization(Delta { before: Some(before), after: Some(after) }) => {
                        let (before, now) = (before.next_entry(), after.next_entry());
                        keep_last(&mut after.last_entry, before, now);
                    }
                    _ => {}
                }
                self
            }
        }

        $(impl Record for $name {
            fn id(&self) -> Id {
                self.id
            }
            fn change(delta: Delta<Self>) -> Change {
                Change::$name(delta)
            }
        })*
    };
}
records! {
    Circle;
    Agent;
    Organization;
    Person;
    Thread;
    Event;
    Conversation;
    Promise;
}

impl Change {
    pub fn new<T: Record>(record: T) -> Self {
        T::change(Delta {
            before: None,
            after: Some(record),
        })
    }

    pub fn replace<T: Record>(before: T, after: T) -> Self {
        T::change(Delta {
            before: Some(before),
            after: Some(after),
        })
    }

    pub fn remove<T: Record>(record: T) -> Self {
        T::change(Delta {
            before: Some(record),
            after: None,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::{Id, InOrder};

    #[test]
    fn a_record_of_the_page_comes_after_the_numbered_ones_in_the_order_it_was_made() {
        let made: [Id; 6] = [1, 2, 900, -1_000_000, -1_000_001, -2_000_000];
        assert!(made.is_sorted_by_key(|&id| InOrder(id)));
        assert!(made.iter().all(|&id| InOrder(id) > InOrder::FIRST));
        assert!(made.iter().all(|&id| InOrder(id) < InOrder::LAST));
    }
}
