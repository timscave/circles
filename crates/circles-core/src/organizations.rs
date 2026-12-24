//! What an organization's page holds. It has nothing of its own: everything comes from the people.

use std::collections::BTreeMap;

use crate::{Book, Conversation, Date, Id, InOrder, Moment, Next, Person, Promise, Role, Study};

/// What ties someone to an organization.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tie<'a> {
    Role(&'a Role),
    Study(&'a Study),
}

impl Role {
    fn is_at(&self, organization: Id) -> bool {
        self.at.as_ref().and_then(crate::Place::organization) == Some(organization)
    }
}

impl Study {
    fn is_at(&self, organization: Id) -> bool {
        self.at.as_ref().and_then(crate::Place::organization) == Some(organization)
    }
}

impl Person {
    /// The role they have at an organization now.
    pub fn role_now(&self, organization: Id) -> Option<&Role> {
        let there = |role: &&Role| role.is_at(organization) && role.is_running();
        self.roles.iter().find(there)
    }

    /// What tied them to an organization where they have no role now: the last role that ended,
    /// else a study.
    pub fn tie_before(&self, organization: Id) -> Option<Tie<'_>> {
        if self.role_now(organization).is_some() {
            return None;
        }
        let roles = self.roles.iter().filter(|role| role.is_at(organization));
        let last = roles.max_by_key(|role| role.until.map(crate::Partial::last_day));
        let study = || self.studies.iter().find(|study| study.is_at(organization));
        last.map(Tie::Role).or_else(|| study().map(Tie::Study))
    }

    /// Whether they had a role at an organization on a day.
    fn was_at(&self, organization: Id, on: Date) -> bool {
        self.roles
            .iter()
            .any(|role| role.is_at(organization) && role.was_running_on(on))
    }
}

impl Book {
    /// Who has a role there now, in the order they were added.
    pub fn here_now(&self, organization: Id) -> impl Iterator<Item = (&Person, &Role)> {
        self.organization_people(organization)
            .filter_map(move |person| Some((person, person.role_now(organization)?)))
    }

    /// Who used to be there, or studied there.
    pub fn here_before(&self, organization: Id) -> impl Iterator<Item = (&Person, Tie<'_>)> {
        self.organization_people(organization)
            .filter_map(move |person| Some((person, person.tie_before(organization)?)))
    }

    /// The conversations with someone while their role there was running, the latest first.
    pub fn organization_conversations(&self, organization: Id) -> Vec<&Conversation> {
        let mut found = BTreeMap::new();
        for person in self.organization_people(organization) {
            for conversation in self.person_conversations(person.id) {
                if person.was_at(organization, conversation.on) {
                    found.insert((conversation.on, InOrder(conversation.id)), conversation);
                }
            }
        }
        found.into_values().rev().collect()
    }

    /// The last conversation with someone who is there now, had while they were, and who it was.
    pub fn organization_last(&self, organization: Id) -> Option<(&Conversation, &Person)> {
        self.here_now(organization)
            .filter_map(|(person, _)| {
                let mut all = self.person_conversations(person.id);
                let last = all.find(|one| person.was_at(organization, one.on))?;
                Some((last, person))
            })
            // The first of equals: `max_by_key` would take the last.
            .fold(None, |best: Option<(&Conversation, &Person)>, one| {
                let when = |one: &Conversation| (one.on, InOrder(one.id));
                let later = best.is_none_or(|(last, _)| when(one.0) > when(last));
                if later { Some(one) } else { best }
            })
    }

    /// The soonest next contact among the people there now, and who it is with.
    pub fn organization_next(&self, organization: Id, now: Moment) -> Option<(Next, &Person)> {
        self.here_now(organization)
            .filter_map(|(person, _)| Some((self.standing(person, now).next()?, person)))
            .min_by_key(|(next, _)| next.on)
    }

    /// The open promises with the people there now, the soonest first.
    pub fn organization_promises(
        &self,
        organization: Id,
        now: Moment,
    ) -> Vec<(Option<Date>, &Promise)> {
        let mut found = BTreeMap::new();
        for (person, _) in self.here_now(organization) {
            found.extend(
                self.person_promises(person.id)
                    .map(|one| (InOrder(one.id), one)),
            );
        }
        self.by_due(found.into_values(), now)
    }
}
