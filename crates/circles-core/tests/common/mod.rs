//! A small address book to try the rules on, and random ones. Every name is made up here.
#![allow(dead_code)]

use circles_core::{
    Book, Change, Circle, Closed, Colour, Conversation, Date, Ending, Event, EventHow, How, Id,
    Moment, Outcome, Owes, OwnRhythm, Person, Promise, Record, Thread, Time,
};
use proptest::prelude::*;

pub fn date(text: &str) -> Date {
    text.parse().unwrap()
}

pub fn at(text: &str) -> Moment {
    text.parse().unwrap()
}

/// Tuesday 22 December 2026, 14:30.
pub fn now() -> Moment {
    at("2026-12-22T14:30")
}

pub fn today() -> Date {
    now().date
}

/// An address book that is written to line by line.
#[derive(Default)]
pub struct Desk {
    pub book: Book,
}

impl Desk {
    pub fn next(&self) -> Id {
        self.book.last_id() + 1
    }

    pub fn add<T: Record>(&mut self, record: T) -> Id {
        let id = record.id();
        self.book.apply(&[Change::new(record)]).unwrap();
        id
    }

    pub fn circle(&mut self, every: Option<u16>) -> Id {
        let id = self.next();
        self.add(Circle {
            id,
            name: format!("Circle {id}"),
            colour: Colour::Blue,
            every,
        })
    }

    pub fn person(&mut self, name: &str, circles: &[Id], added_on: &str) -> Id {
        let id = self.next();
        self.add(Person {
            circles: circles.to_vec(),
            ..Person::new(id, name, date(added_on))
        })
    }

    pub fn talk(&mut self, people: &[Id], on: Date) -> Id {
        self.talk_about(people, on, None)
    }

    pub fn talk_about(&mut self, people: &[Id], on: Date, event: Option<Id>) -> Id {
        let id = self.next();
        self.add(Conversation {
            id,
            people: people.to_vec(),
            how: How::Call,
            on,
            said: "A word.".into(),
            thread: None,
            event,
            mark: None,
        })
    }

    pub fn thread(&mut self, people: &[Id], every: Option<u16>) -> Id {
        let id = self.next();
        self.add(Thread {
            id,
            title: format!("Thread {id}"),
            people: people.to_vec(),
            since: today(),
            about: String::new(),
            organization: None,
            every,
            ended: None,
        })
    }

    pub fn event(&mut self, people: &[Id], on: &str, time: Option<&str>) -> Id {
        let id = self.next();
        self.add(Event {
            id,
            what: "Lunch".into(),
            people: people.to_vec(),
            how: EventHow::InPerson,
            on: date(on),
            at: time.map(|time| time.parse().unwrap()),
            thread: None,
            missed: false,
            mark: None,
        })
    }

    pub fn promise(&mut self, people: &[Id], owes: Owes, due: Option<Date>) -> Id {
        let id = self.next();
        self.add(Promise {
            id,
            what: "Send a note".into(),
            owes,
            people: people.to_vec(),
            made_on: today(),
            due,
            thread: None,
            conversation: None,
            closed: None,
            mark: None,
        })
    }

    pub fn edit_person(&mut self, id: Id, edit: impl FnOnce(&mut Person)) {
        let before = self.book.person(id).unwrap().clone();
        let mut after = before.clone();
        edit(&mut after);
        self.book.apply(&[Change::replace(before, after)]).unwrap();
    }

    pub fn edit_event(&mut self, id: Id, edit: impl FnOnce(&mut Event)) {
        let before = self.book.event(id).unwrap().clone();
        let mut after = before.clone();
        edit(&mut after);
        self.book.apply(&[Change::replace(before, after)]).unwrap();
    }

    pub fn close(&mut self, thread: Id) {
        let before = self.book.thread(thread).unwrap().clone();
        let mut after = before.clone();
        after.ended = Some(Ending {
            on: today(),
            outcome: Outcome::Landed,
            line: String::new(),
        });
        self.book.apply(&[Change::replace(before, after)]).unwrap();
    }

    /// The day of the next contact, by the rhythm alone.
    pub fn due(&self, person: Id) -> Option<Date> {
        self.standing(person).due
    }

    pub fn standing(&self, person: Id) -> circles_core::Standing<'_> {
        let person = self.book.person(person).unwrap();
        self.book.standing(person, now())
    }
}

/// How a random address book is made: numbers that are turned into records that fit each other.
#[derive(Clone, Debug)]
#[expect(clippy::type_complexity)]
pub struct Seeds {
    circles: Vec<Option<u16>>,
    people: Vec<(Vec<prop::sample::Index>, i32, Option<Option<u16>>, bool)>,
    threads: Vec<(Vec<prop::sample::Index>, Option<u16>, bool)>,
    /// Days from today, minutes, whether it was missed.
    events: Vec<(Vec<prop::sample::Index>, i32, Option<u16>, bool)>,
    conversations: Vec<(Vec<prop::sample::Index>, i32, Option<prop::sample::Index>)>,
    promises: Vec<(Vec<prop::sample::Index>, Option<i32>, bool, u8)>,
}

fn some_people() -> impl Strategy<Value = Vec<prop::sample::Index>> {
    prop::collection::vec(any::<prop::sample::Index>(), 1..4)
}

pub fn seeds() -> impl Strategy<Value = Seeds> {
    let days = || prop::option::of(1u16..90);
    (
        prop::collection::vec(days(), 1..5),
        prop::collection::vec(
            (
                prop::collection::vec(any::<prop::sample::Index>(), 0..3),
                -200i32..=0,
                prop::option::of(days()),
                prop::bool::weighted(0.2),
            ),
            1..12,
        ),
        prop::collection::vec((some_people(), days(), any::<bool>()), 0..5),
        prop::collection::vec(
            (
                some_people(),
                -12i32..20,
                prop::option::of(0u16..24 * 60),
                prop::bool::weighted(0.2),
            ),
            0..12,
        ),
        prop::collection::vec(
            (
                some_people(),
                -200i32..=0,
                prop::option::of(any::<prop::sample::Index>()),
            ),
            0..25,
        ),
        prop::collection::vec(
            (
                some_people(),
                prop::option::of(-20i32..60),
                any::<bool>(),
                0u8..4,
            ),
            0..12,
        ),
    )
        .prop_map(
            |(circles, people, threads, events, conversations, promises)| Seeds {
                circles,
                people,
                threads,
                events,
                conversations,
                promises,
            },
        )
}

/// The records a list of numbers points at, each once.
fn pick(at: &[prop::sample::Index], among: &[Id]) -> Vec<Id> {
    let mut picked: Vec<Id> = at.iter().map(|at| *at.get(among)).collect();
    let mut seen = std::collections::HashSet::new();
    picked.retain(|id| seen.insert(*id));
    picked
}

impl Seeds {
    /// The address book they make, with now as in [`now`].
    pub fn desk(&self) -> Desk {
        let mut desk = Desk::default();
        let circles: Vec<Id> = self.circles.iter().map(|&days| desk.circle(days)).collect();
        let mut people = Vec::new();
        for (index, (at, added, own, waits)) in self.people.iter().enumerate() {
            let id = desk.next();
            let mut person = Person::new(id, format!("Person {index}"), today().shifted(*added));
            person.circles = pick(at, &circles);
            person.rhythm = own.map(|own| own.map_or(OwnRhythm::Never, OwnRhythm::Days));
            if *waits {
                person.wait = Some(circles_core::Wait {
                    until: today().shifted(5),
                    after: None,
                });
            }
            people.push(desk.add(person));
        }
        for (at, days, closed) in &self.threads {
            let id = desk.thread(&pick(at, &people), *days);
            if *closed {
                desk.close(id);
            }
        }
        let mut events = Vec::new();
        for (at, day, minutes, missed) in &self.events {
            let id = desk.next();
            let time = minutes.map(|all| {
                Time::new(
                    u8::try_from(all / 60).unwrap(),
                    u8::try_from(all % 60).unwrap(),
                )
                .unwrap()
            });
            desk.add(Event {
                id,
                what: format!("Event {id}"),
                people: pick(at, &people),
                how: EventHow::Call,
                on: today().shifted(*day),
                at: time,
                thread: None,
                missed: *missed,
                mark: None,
            });
            if !missed {
                events.push(id);
            }
        }
        for (at, day, event) in &self.conversations {
            let event = event
                .filter(|_| !events.is_empty())
                .map(|event| *event.get(&events));
            desk.talk_about(&pick(at, &people), today().shifted(*day), event);
        }
        for (at, due, mine, closed) in &self.promises {
            let owes = if *mine { Owes::You } else { Owes::Them };
            let due = due.map(|days| today().shifted(days));
            let id = desk.promise(&pick(at, &people), owes, due);
            if *closed < 2 {
                let before = desk.book.promise(id).unwrap().clone();
                let mut after = before.clone();
                after.closed = Some(Closed {
                    on: today(),
                    kept: *closed == 0,
                    conversation: None,
                });
                desk.book.apply(&[Change::replace(before, after)]).unwrap();
            }
        }
        desk
    }
}
