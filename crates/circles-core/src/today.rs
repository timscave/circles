//! What Today holds, and in what order.

use std::collections::BTreeSet;

use crate::{Book, Date, Event, EventState, Id, Moment, Owes, Person, Promise, Standing};

/// How many people Coming up names.
pub const COMING_UP: usize = 4;

/// Something later this week.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Later<'a> {
    Event(&'a Event),
    Birthday(&'a Person),
}

/// The numbers of the header. The one beside Today in the sidebar is the first two together.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Counts {
    pub to_meet: usize,
    pub to_contact: usize,
    /// The open promises he made.
    pub to_keep: usize,
    /// The open promises made to him.
    pub promised_to_you: usize,
}

impl Counts {
    pub fn beside_today(self) -> usize {
        self.to_meet + self.to_contact
    }
}

/// The screen he starts his day with.
#[derive(Clone, Debug, PartialEq)]
pub struct Today<'a> {
    pub counts: Counts,
    /// The events of today that nobody has answered for, and the ones of the last days that still
    /// ask how they went, the earliest first.
    pub to_meet: Vec<(&'a Event, EventState)>,
    /// Who is due today or late, the most late first.
    pub to_contact: Vec<(&'a Person, Standing<'a>)>,
    /// The events and the birthdays through Sunday.
    pub later: Vec<(Date, Later<'a>)>,
    /// The next people to come due.
    pub coming_up: Vec<(&'a Person, Standing<'a>)>,
    /// The open promises with a day up to Sunday, late ones included, on both sides.
    pub promises: Vec<&'a Promise>,
}

impl Book {
    pub fn today(&self, now: Moment) -> Today<'_> {
        let today = now.date;
        let sunday = today.sunday();

        let mut to_meet = Vec::new();
        let mut later = Vec::new();
        for event in self.events_between(today.shifted(-crate::ASKED_FOR), sunday) {
            match self.event_state(event, now) {
                state @ EventState::Over => to_meet.push((event, state)),
                state @ EventState::Ahead if event.on <= today => to_meet.push((event, state)),
                EventState::Ahead => later.push((event.on, Later::Event(event))),
                EventState::Logged | EventState::Missed => {}
            }
        }
        let met: BTreeSet<Id> = to_meet
            .iter()
            .flat_map(|(event, _)| event.people.iter().copied())
            .collect();

        for days in 0..=sunday.since(today) {
            let on = today.shifted(days);
            later.extend(self.birthdays(on).map(|one| (on, Later::Birthday(one))));
        }
        // The events of a day come before its birthdays, each in their own order.
        later.sort_by_key(|(on, one)| (*on, matches!(one, Later::Birthday(_))));

        let mut due: Vec<_> = self
            .people()
            .filter_map(|person| {
                let standing = self.standing(person, now);
                Some((standing.due?, person, standing))
            })
            .filter(|(_, person, standing)| standing.event.is_none() && !met.contains(&person.id))
            // The name is looked up once for each, and not at each comparison.
            .map(|(on, person, standing)| {
                ((on, self.name_key(person.id), person.id), person, standing)
            })
            .collect();
        due.sort_by_key(|(place, ..)| *place);
        let split = due.partition_point(|((on, ..), ..)| *on <= today);
        let mut people = due
            .into_iter()
            .map(|(_, person, standing)| (person, standing));
        let to_contact: Vec<_> = people.by_ref().take(split).collect();
        let coming_up = people.take(COMING_UP).collect();

        let (to_keep, promised_to_you) =
            self.open_promises()
                .fold((0, 0), |(mine, theirs), one| match one.owes {
                    Owes::You => (mine + 1, theirs),
                    Owes::Them => (mine, theirs + 1),
                });
        Today {
            counts: Counts {
                to_meet: met.len(),
                to_contact: to_contact.len(),
                to_keep,
                promised_to_you,
            },
            to_meet,
            to_contact,
            later,
            coming_up,
            promises: self.dated_promises(Date::FIRST, sunday).collect(),
        }
    }

    /// What a person's line reminds him of: the promises that wait for their next talk.
    pub fn to_bring_up(&self, person: Id) -> impl Iterator<Item = &Promise> {
        self.person_promises(person).filter(|promise| {
            promise.closed.is_none() && promise.due.is_none() && promise.owes == Owes::You
        })
    }

    /// The name of a record as it is put in order.
    pub fn name_key(&self, id: Id) -> &str {
        self.text(id).lines().next().unwrap_or("")
    }
}
