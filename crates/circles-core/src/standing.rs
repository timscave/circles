//! Where he stands with someone: when they last talked, when the next contact is, and why.

use serde::{Deserialize, Serialize};

use crate::{Book, Conversation, Date, Event, Id, InOrder, Moment, OwnRhythm, Person, Promise};

/// An event has no length: it counts as over this many minutes after it begins.
pub const EVENT_MINUTES: i32 = 30;
/// How long an event asks how it went, in days after its own.
pub const ASKED_FOR: i32 = 7;
/// "Wait a week".
pub const WAIT: i32 = 7;

/// Where a rhythm comes from.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Source {
    Own,
    Circle(Id),
    Thread(Id),
}

/// The rhythm that applies to someone.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Rhythm {
    pub days: u16,
    pub from: Source,
}

/// The next contact: a day by the rhythm, or an event.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Next {
    pub on: Date,
    pub event: Option<Id>,
}

/// The ring around someone's initials.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Ring {
    /// The share of the time already gone, from 0 to 1.
    Ahead(f64),
    Today,
    /// The second lap: the share of a whole rhythm they are late by, up to 1.
    Late(f64),
}

/// Where he stands with someone.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Standing<'a> {
    pub last: Option<&'a Conversation>,
    pub rhythm: Option<Rhythm>,
    /// The next contact by the rhythm, whatever the events.
    pub due: Option<Date>,
    /// The day a wait lasts until, while it does.
    pub waits_until: Option<Date>,
    /// The first event ahead.
    pub event: Option<&'a Event>,
    pub today: Date,
}

impl Standing<'_> {
    pub fn next(&self) -> Option<Next> {
        match self.event {
            Some(event) => Some(Next {
                on: event.on,
                event: Some(event.id),
            }),
            None => self.due.map(|on| Next { on, event: None }),
        }
    }

    /// How many days late the next contact is; 0 when it is not.
    pub fn late(&self) -> i32 {
        self.next()
            .map_or(0, |next| self.today.since(next.on).max(0))
    }

    /// No rhythm, no ring.
    pub fn ring(&self, person: &Person) -> Option<Ring> {
        let rhythm = self.rhythm?;
        let next = self.next()?.on;
        let left = next.since(self.today);
        Some(match left {
            0 => Ring::Today,
            _ if left < 0 => Ring::Late(share(-left, i32::from(rhythm.days))),
            _ => {
                let since = self.last.map_or(person.added_on, |last| last.on);
                Ring::Ahead(share(self.today.since(since), next.since(since)))
            }
        })
    }
}

fn share(part: i32, whole: i32) -> f64 {
    if whole <= 0 {
        return 0.0;
    }
    (f64::from(part) / f64::from(whole)).clamp(0.0, 1.0)
}

/// What there is to say about an event at a moment.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum EventState {
    /// Still to come, or under way.
    Ahead,
    /// Over, and nobody said how it went.
    Over,
    /// A conversation tells how it went.
    Logged,
    /// It did not happen.
    Missed,
}

impl Event {
    /// The moment it begins, when it has a time.
    pub fn begins(&self) -> Option<Moment> {
        self.at.map(|at| Moment::new(self.on, at))
    }

    /// The moment it counts as over: half an hour after it begins, or the end of its day.
    pub fn ends(&self) -> Moment {
        match self.begins() {
            Some(begins) => begins.plus_minutes(EVENT_MINUTES),
            None => Moment::new(self.on.shifted(1), crate::Time::MIDNIGHT),
        }
    }
}

impl Book {
    pub fn last_conversation(&self, person: Id) -> Option<&Conversation> {
        self.person_conversations(person).next()
    }

    /// The person's own rhythm when it is set, else the shortest among their circles and their open
    /// threads. Between equals the circle is named, and the first of them.
    pub fn rhythm(&self, person: &Person) -> Option<Rhythm> {
        match person.rhythm {
            Some(OwnRhythm::Never) => return None,
            Some(OwnRhythm::Days(days)) => {
                return Some(Rhythm {
                    days,
                    from: Source::Own,
                });
            }
            None => {}
        }
        let circles = person.circles.iter().filter_map(|&id| {
            let days = self.circle(id)?.every?;
            Some(Rhythm {
                days,
                from: Source::Circle(id),
            })
        });
        let threads = self.person_threads(person.id).filter_map(|thread| {
            let days = thread.every.filter(|_| thread.is_open())?;
            Some(Rhythm {
                days,
                from: Source::Thread(thread.id),
            })
        });
        circles.chain(threads).min_by_key(|rhythm| rhythm.days)
    }

    pub fn event_state(&self, event: &Event, now: Moment) -> EventState {
        if event.missed {
            EventState::Missed
        } else if self.event_conversation(event.id).is_some() {
            EventState::Logged
        } else if event.ends() <= now {
            EventState::Over
        } else {
            EventState::Ahead
        }
    }

    /// The next time he is with someone.
    pub fn next_event(&self, person: Id, now: Moment) -> Option<&Event> {
        // An event that began before midnight may still be on.
        self.person_events_from(person, now.date.shifted(-1))
            .find(|event| self.event_state(event, now) == EventState::Ahead)
    }

    /// The events with someone that are over and ask how it went.
    pub fn events_to_answer(&self, person: Id, now: Moment) -> impl Iterator<Item = &Event> {
        self.person_events_from(person, now.date.shifted(-ASKED_FOR))
            .take_while(move |event| event.on <= now.date)
            .filter(move |event| self.event_state(event, now) == EventState::Over)
    }

    pub fn standing(&self, person: &Person, now: Moment) -> Standing<'_> {
        let last = self.last_conversation(person.id);
        let rhythm = self.rhythm(person);
        let since = last.map_or(person.added_on, |last| last.on);
        let by_rhythm = rhythm.map(|rhythm| since.shifted(i32::from(rhythm.days)));
        // A wait holds until the next conversation.
        let waits_until = person
            .wait
            .filter(|wait| wait.after == last.map(|last| last.id))
            .map(|wait| wait.until)
            .filter(|&until| by_rhythm.is_some_and(|due| due < until));
        Standing {
            last,
            rhythm,
            due: by_rhythm.max(waits_until).filter(|_| rhythm.is_some()),
            waits_until,
            event: self.next_event(person.id, now),
            today: now.date,
        }
    }

    /// The day "Wait a week" moves someone's next contact to: seven days later, counted from today
    /// when it is already past. Nothing for someone with no rhythm.
    pub fn a_week_later(&self, person: &Person, now: Moment) -> Option<Date> {
        let due = self.standing(person, now).due?;
        Some(due.max(now.date).shifted(WAIT))
    }

    /// The day the next contact of someone falls if they talk on a day, for the foot of the form.
    pub fn next_after(&self, person: &Person, talked_on: Date) -> Option<Date> {
        let days = i32::from(self.rhythm(person)?.days);
        let last = self.last_conversation(person.id).map(|last| last.on);
        Some(last.unwrap_or(talked_on).max(talked_on).shifted(days))
    }

    /// The day an open promise is due: its own, or the next contact of its person. With several
    /// people, the first of them he will talk to.
    pub fn promise_due(&self, promise: &Promise, now: Moment) -> Option<Date> {
        promise.due.or_else(|| {
            let people = promise.people.iter().filter_map(|&id| self.person(id));
            people
                .filter_map(|person| Some(self.standing(person, now).next()?.on))
                .min()
        })
    }

    /// Open promises with the day each is due, the soonest first. One that waits for a next contact
    /// nobody can tell comes last.
    pub fn by_due<'a>(
        &self,
        promises: impl Iterator<Item = &'a Promise>,
        now: Moment,
    ) -> Vec<(Option<Date>, &'a Promise)> {
        let mut all: Vec<_> = promises
            .filter(|promise| promise.closed.is_none())
            .map(|promise| (self.promise_due(promise, now), promise))
            .collect();
        all.sort_by_key(|(due, promise)| (due.is_none(), *due, InOrder(promise.id)));
        all
    }
}
