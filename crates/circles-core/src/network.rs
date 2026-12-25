//! Which of his people are linked, and by what. Nobody writes it down: it follows from the records.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::{Book, Date, Event, EventState, Id, InOrder, Moment, Person};

/// Two people who were together this many times are strongly linked.
pub const OFTEN: u32 = 3;

/// How much the records say of a link.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Weight {
    /// They only share a thread or an organization.
    Faint,
    /// They were together, or he met one of them through the other.
    Plain,
    /// They were together often.
    Strong,
}

/// What two of his people have in common.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Common {
    /// How many times he was with both: a conversation, or an event that took place.
    pub times: u32,
    /// The last of those times.
    pub last: Option<Date>,
    /// Whose text of how they met has the full name of the other.
    pub met: Vec<Id>,
    /// The threads they are both in, open or closed.
    pub threads: Vec<Id>,
    /// The organizations where they both have a role now.
    pub organizations: Vec<Id>,
}

impl Common {
    /// The strongest reason counts. Nothing when they share an organization alone and those are left
    /// out, since each of the two is then linked to the organization itself.
    pub fn weight(&self, with_organizations: bool) -> Option<Weight> {
        if self.times >= OFTEN {
            Some(Weight::Strong)
        } else if self.times > 0 || !self.met.is_empty() {
            Some(Weight::Plain)
        } else if !self.threads.is_empty() || with_organizations && !self.organizations.is_empty() {
            Some(Weight::Faint)
        } else {
            None
        }
    }
}

/// Two people, the one who was added first before the other.
pub type Pair = (InOrder, InOrder);

/// Every two of these people.
pub(crate) fn pairs(people: &[Id]) -> impl Iterator<Item = Pair> {
    people.iter().enumerate().flat_map(|(at, &one)| {
        let others = people[at + 1..].iter().filter(move |&&other| other != one);
        others.map(move |&other| {
            let (one, other) = (InOrder(one), InOrder(other));
            (one.min(other), one.max(other))
        })
    })
}

/// One reason of a link, as the walk through all of them notes it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Reason {
    Together,
    Met,
    /// A thread, or an organization.
    Shared,
}

/// Everyone someone is linked to, as the walk through their records finds them.
struct Links {
    of: Id,
    found: BTreeMap<InOrder, Common>,
}

impl Links {
    /// They are among these people, and have this in common with each of the others.
    fn tie(&mut self, people: &[Id], mut add: impl FnMut(&mut Common)) {
        if people.contains(&self.of) {
            for &other in people.iter().filter(|&&other| other != self.of) {
                add(self.found.entry(InOrder(other)).or_default());
            }
        }
    }

    fn together(&mut self, people: &[Id], on: Date) {
        self.tie(people, |common| {
            common.times += 1;
            common.last = common.last.max(Some(on));
        });
    }
}

impl Book {
    /// Every two of his people who are linked, and how much. It notes every reason and puts them in
    /// order, which takes a fifth of the time of keeping what each two have in common.
    pub fn network(&self, now: Moment, with_organizations: bool) -> Vec<(Pair, Weight)> {
        let together = self.index.together.iter();
        let mut reasons: Vec<(Pair, Reason)> = together
            .map(|&(one, other, _)| ((one, other), Reason::Together))
            .collect();
        let mut tie =
            |people: &[Id], reason| reasons.extend(pairs(people).map(|pair| (pair, reason)));
        for one in self.took_place(self.events(), now) {
            tie(&one.people, Reason::Together);
        }
        for (one, other) in self.met_through() {
            tie(&[one, other], Reason::Met);
        }
        for one in self.threads() {
            tie(&one.people, Reason::Shared);
        }
        if with_organizations {
            let mut here: Vec<(Id, Id)> = Vec::new();
            for one in self.people() {
                here.extend(one.running_at().map(|organization| (organization, one.id)));
            }
            here.sort_unstable();
            here.dedup();
            for those in here.chunk_by(|one, other| one.0 == other.0) {
                let people: Vec<Id> = those.iter().map(|&(_, person)| person).collect();
                tie(&people, Reason::Shared);
            }
        }
        // Those of the conversations are in order already, and this sort makes use of it.
        reasons.sort();
        let links = reasons.chunk_by(|(one, _), (other, _)| one == other);
        links
            .map(|link| {
                let (pair, strongest) = link[0];
                let times = link.partition_point(|&(_, reason)| reason == Reason::Together);
                let weight = match strongest {
                    Reason::Together if times >= OFTEN as usize => Weight::Strong,
                    Reason::Together | Reason::Met => Weight::Plain,
                    Reason::Shared => Weight::Faint,
                };
                (pair, weight)
            })
            .collect()
    }

    /// Everyone a person is linked to, and what they have in common.
    pub fn links_of(&self, person: &Person, now: Moment) -> BTreeMap<InOrder, Common> {
        let (of, found) = (person.id, BTreeMap::new());
        let mut links = Links { of, found };
        for one in self.person_conversations(of) {
            links.together(&one.people, one.on);
        }
        for one in self.took_place(self.person_events(of), now) {
            links.together(&one.people, one.on);
        }
        for (one, other) in self.met_through() {
            links.tie(&[one, other], |common| {
                if !common.met.contains(&one) {
                    common.met.push(one);
                }
            });
        }
        for one in self.person_threads(of) {
            links.tie(&one.people, |common| common.threads.push(one.id));
        }
        for organization in person.organizations_now() {
            let here: Vec<Id> = self.here_now(organization).map(|(one, _)| one.id).collect();
            links.tie(&here, |common| common.organizations.push(organization));
        }
        links.found
    }

    /// The events with several people that took place. One that a conversation tells about is that
    /// conversation.
    fn took_place<'a>(
        &self,
        events: impl Iterator<Item = &'a Event>,
        now: Moment,
    ) -> impl Iterator<Item = &'a Event> {
        events.filter(move |one| {
            one.people.len() > 1 && self.event_state(one, now) == EventState::Over
        })
    }

    /// Each whose text of how they met has the full name of another, and that other.
    fn met_through(&self) -> impl Iterator<Item = (Id, Id)> {
        let told = self.people().filter(|one| !one.how_met.is_empty());
        told.flat_map(|one| {
            let named = self.people_in(&one.how_met).into_iter();
            named.map(|(_, other)| (one.id, other.id))
        })
    }
}

impl Person {
    /// The organizations where they have a role now, each once.
    pub fn organizations_now(&self) -> Vec<Id> {
        each_once(self.running_at())
    }

    /// Where each role they have now is, the same one as often as they have roles there.
    fn running_at(&self) -> impl Iterator<Item = Id> {
        let running = self.roles.iter().filter(|role| role.is_running());
        running.filter_map(|role| role.at.as_ref()?.organization())
    }

    /// Every organization a role or a study ties them to, each once, and how much that says: a role
    /// they have now more than one that ended, or a study.
    pub fn organization_links(&self) -> Vec<(Id, Weight)> {
        let now = self.organizations_now();
        let weight = |id: &Id| match now.contains(id) {
            true => Weight::Plain,
            false => Weight::Faint,
        };
        let all = each_once(self.organizations()).into_iter();
        all.map(|id| (id, weight(&id))).collect()
    }
}

fn each_once(ids: impl Iterator<Item = Id>) -> Vec<Id> {
    let mut all = Vec::new();
    for id in ids {
        if !all.contains(&id) {
            all.push(id);
        }
    }
    all
}
