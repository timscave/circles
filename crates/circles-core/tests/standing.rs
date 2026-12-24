//! Rhythm, next contact, the ring, promises and events: the rules R1 to R9 and R12 to R14.

mod common;

use circles_core::{Change, EventState, Next, Owes, OwnRhythm, Rhythm, Ring, Source, Wait};
use common::{Desk, at, date, now, seeds, today};
use proptest::prelude::*;

#[test]
fn the_next_contact_is_the_last_conversation_plus_the_rhythm() {
    let mut desk = Desk::default();
    let clients = desk.circle(Some(30));
    let lea = desk.person("Lea Petit", &[clients], "2026-12-01");
    // Before a first conversation it counts from the day she was added.
    assert_eq!(desk.due(lea), Some(date("2026-12-31")));
    desk.talk(&[lea], date("2026-11-24"));
    assert_eq!(desk.due(lea), Some(date("2026-12-24")));
    // An older conversation logged later changes nothing.
    desk.talk(&[lea], date("2026-10-21"));
    assert_eq!(desk.due(lea), Some(date("2026-12-24")));
}

#[test]
fn whose_rhythm_applies() {
    let mut desk = Desk::default();
    let clients = desk.circle(Some(30));
    let peers = desk.circle(Some(60));
    let family = desk.circle(None);
    let lea = desk.person("Lea Petit", &[peers, clients, family], "2026-12-01");
    let paul = desk.person("Paul Vidal", &[family], "2026-12-01");
    let tom = desk.person("Tom Weiss", &[], "2026-12-01");
    let rhythm = |desk: &Desk, id| {
        let person = desk.book.person(id).unwrap();
        desk.book
            .rhythm(person)
            .map(|Rhythm { days, from }| (days, from))
    };
    // The shorter of two circles, and nothing from one with no rhythm.
    assert_eq!(rhythm(&desk, lea), Some((30, Source::Circle(clients))));
    assert_eq!(rhythm(&desk, paul), None);
    assert_eq!(rhythm(&desk, tom), None);
    // An open thread gives its people a rhythm, when it is the shortest.
    let slow = desk.thread(&[lea], Some(45));
    let weekly = desk.thread(&[lea, paul], Some(7));
    desk.thread(&[lea], None);
    assert_eq!(rhythm(&desk, lea), Some((7, Source::Thread(weekly))));
    assert_eq!(rhythm(&desk, paul), Some((7, Source::Thread(weekly))));
    // When it closes they go back to what they had.
    desk.close(weekly);
    desk.close(slow);
    assert_eq!(rhythm(&desk, lea), Some((30, Source::Circle(clients))));
    assert_eq!(rhythm(&desk, paul), None);
    // Her own wins, even when it is longer, and even when it is none.
    desk.edit_person(lea, |lea| lea.rhythm = Some(OwnRhythm::Days(90)));
    assert_eq!(rhythm(&desk, lea), Some((90, Source::Own)));
    desk.edit_person(lea, |lea| lea.rhythm = Some(OwnRhythm::Never));
    assert_eq!(rhythm(&desk, lea), None);
    assert_eq!(desk.due(lea), None);
}

fn wait(desk: &mut Desk, person: i64) {
    let until = desk
        .book
        .a_week_later(desk.book.person(person).unwrap(), now())
        .unwrap();
    let after = desk.book.last_conversation(person).map(|last| last.id);
    desk.edit_person(person, |person| person.wait = Some(Wait { until, after }));
}

#[test]
fn a_wait_holds_until_the_next_conversation() {
    let mut desk = Desk::default();
    let clients = desk.circle(Some(30));
    let lea = desk.person("Lea Petit", &[clients], "2026-01-01");
    desk.talk(&[lea], date("2026-11-19"));
    // Three days late: the week counts from today.
    assert_eq!(desk.due(lea), Some(date("2026-12-19")));
    wait(&mut desk, lea);
    assert_eq!(desk.due(lea), Some(date("2026-12-29")));
    assert_eq!(desk.standing(lea).waits_until, Some(date("2026-12-29")));
    // A second week on top of the first.
    wait(&mut desk, lea);
    assert_eq!(desk.due(lea), Some(date("2027-01-05")));
    desk.talk(&[lea], today());
    assert_eq!(desk.due(lea), Some(date("2027-01-21")));
    assert_eq!(desk.standing(lea).waits_until, None);
}

#[test]
fn the_ring() {
    let mut desk = Desk::default();
    let clients = desk.circle(Some(30));
    let family = desk.circle(None);
    let ring = |desk: &Desk, id| desk.standing(id).ring(desk.book.person(id).unwrap());
    let person = |desk: &mut Desk, days: i32| {
        let id = desk.person("Lea Petit", &[clients], "2026-01-01");
        desk.talk(&[id], today().shifted(-days));
        id
    };
    let half = person(&mut desk, 15);
    assert_eq!(ring(&desk, half), Some(Ring::Ahead(0.5)));
    let fresh = person(&mut desk, 0);
    assert_eq!(ring(&desk, fresh), Some(Ring::Ahead(0.0)));
    let due = person(&mut desk, 30);
    assert_eq!(ring(&desk, due), Some(Ring::Today));
    let late = person(&mut desk, 33);
    assert_eq!(ring(&desk, late), Some(Ring::Late(0.1)));
    let lost = person(&mut desk, 300);
    assert_eq!(ring(&desk, lost), Some(Ring::Late(1.0)));
    let cousin = desk.person("Tom Weiss", &[family], "2026-01-01");
    assert_eq!(ring(&desk, cousin), None);
    // An event is the next contact, so nobody with one ahead is late.
    desk.event(&[late], "2026-12-23", None);
    assert!(matches!(ring(&desk, late), Some(Ring::Ahead(_))));
}

#[test]
fn an_event_stands_in_for_the_next_contact_until_it_is_over() {
    let mut desk = Desk::default();
    let clients = desk.circle(Some(30));
    let lea = desk.person("Lea Petit", &[clients], "2026-12-01");
    let lunch = desk.event(&[lea], "2026-12-22", Some("15:00"));
    let state = |desk: &Desk, id, time: &str| {
        let event = desk.book.event(id).unwrap();
        desk.book.event_state(event, at(time))
    };
    let next = |desk: &Desk, time: &str| {
        let person = desk.book.person(lea).unwrap();
        desk.book.standing(person, at(time)).next().unwrap()
    };
    let by_event = Next {
        on: today(),
        event: Some(lunch),
    };
    for (time, over) in [
        ("2026-12-22T14:59", false),
        ("2026-12-22T15:00", false),
        ("2026-12-22T15:29", false),
        ("2026-12-22T15:30", true),
    ] {
        let expected = if over {
            EventState::Over
        } else {
            EventState::Ahead
        };
        assert_eq!(state(&desk, lunch, time), expected, "{time}");
        assert_eq!(next(&desk, time) == by_event, !over, "{time}");
    }
    assert_eq!(next(&desk, "2026-12-22T15:30").on, date("2026-12-31"));
    // Without a time it lasts all day.
    let trip = desk.event(&[lea], "2026-12-23", None);
    assert_eq!(state(&desk, trip, "2026-12-23T23:59"), EventState::Ahead);
    assert_eq!(state(&desk, trip, "2026-12-24T00:00"), EventState::Over);
    // One that begins just before midnight is not over with its day.
    let late = desk.event(&[lea], "2026-12-25", Some("23:50"));
    assert_eq!(next(&desk, "2026-12-26T00:10").event, Some(late));
    // It did not happen.
    desk.edit_event(trip, |trip| trip.missed = true);
    assert_eq!(state(&desk, trip, "2026-12-24T00:00"), EventState::Missed);
    // A conversation that names it answers for it, even before its time.
    desk.talk_about(&[lea], today(), Some(lunch));
    assert_eq!(state(&desk, lunch, "2026-12-22T14:00"), EventState::Logged);
}

#[test]
fn an_event_asks_how_it_went_for_a_week() {
    let mut desk = Desk::default();
    let lea = desk.person("Lea Petit", &[], "2026-12-01");
    desk.event(&[lea], "2026-12-14", Some("12:00"));
    let asked = desk.event(&[lea], "2026-12-15", Some("12:00"));
    let today = desk.event(&[lea], "2026-12-22", Some("12:00"));
    desk.event(&[lea], "2026-12-22", Some("16:00"));
    let ids: Vec<_> = desk
        .book
        .events_to_answer(lea, now())
        .map(|event| event.id)
        .collect();
    assert_eq!(ids, [asked, today]);
}

#[test]
fn birthdays_have_their_day_every_year() {
    let mut desk = Desk::default();
    let lea = desk.person("Lea Petit", &[], "2026-12-01");
    let tom = desk.person("Tom Weiss", &[], "2026-12-01");
    desk.edit_person(lea, |lea| lea.birthday = Some("02-29".parse().unwrap()));
    desk.edit_person(tom, |tom| {
        tom.birthday = Some("1984-02-28".parse().unwrap())
    });
    let on = |day: &str| {
        let people = desk.book.birthdays(date(day));
        people.map(|person| person.id).collect::<Vec<_>>()
    };
    assert_eq!(on("2027-02-28"), [tom, lea]);
    assert_eq!(on("2028-02-28"), [tom]);
    assert_eq!(on("2028-02-29"), [lea]);
    assert!(on("2027-03-01").is_empty());
}

#[test]
fn closing_a_thread_leaves_its_promises_open() {
    let mut desk = Desk::default();
    let lea = desk.person("Lea Petit", &[], "2026-12-01");
    let thread = desk.thread(&[lea], Some(7));
    let promise = desk.promise(&[lea], Owes::You, None);
    let before = desk.book.promise(promise).unwrap().clone();
    let mut after = before.clone();
    after.thread = Some(thread);
    desk.book.apply(&[Change::replace(before, after)]).unwrap();
    // While the thread is open it gives her a rhythm, and the promise a day.
    let due = |desk: &Desk| {
        let promise = desk.book.promise(promise).unwrap();
        desk.book.promise_due(promise, now())
    };
    assert_eq!(due(&desk), Some(date("2026-12-08")));
    desk.close(thread);
    assert_eq!(desk.book.open_promises().count(), 1);
    assert_eq!(desk.book.thread_promises(thread).count(), 1);
    assert_eq!(due(&desk), None);
}

#[test]
fn promises_are_listed_the_soonest_first() {
    let mut desk = Desk::default();
    let clients = desk.circle(Some(30));
    let lea = desk.person("Lea Petit", &[clients], "2026-11-19");
    let tom = desk.person("Tom Weiss", &[], "2026-11-19");
    let never = desk.promise(&[tom], Owes::You, None);
    let friday = desk.promise(&[tom], Owes::You, Some(date("2026-12-25")));
    let next_talk = desk.promise(&[tom, lea], Owes::Them, None);
    let listed: Vec<_> = desk
        .book
        .by_due(desk.book.open_promises(), now())
        .into_iter()
        .map(|(due, promise)| (due, promise.id))
        .collect();
    assert_eq!(
        listed,
        [
            (Some(date("2026-12-19")), next_talk),
            (Some(date("2026-12-25")), friday),
            (None, never),
        ]
    );
}

proptest! {
    /// A circle that asks for contact more often never gives a later date.
    #[test]
    fn a_shorter_rhythm_is_never_later(seeds in seeds(), days in 1u16..60, less in 1u16..60) {
        let mut desk = seeds.desk();
        let person = desk.book.people().next().unwrap().id;
        let slow = desk.circle(Some(days + less));
        desk.edit_person(person, |person| person.circles.push(slow));
        let later = desk.due(person);
        let fast = desk.circle(Some(days));
        desk.edit_person(person, |person| person.circles.push(fast));
        let sooner = desk.due(person);
        match (sooner, later) {
            (Some(sooner), Some(later)) => prop_assert!(sooner <= later),
            // Someone with "never" of their own.
            both => prop_assert_eq!(both, (None, None)),
        }
    }

    #[test]
    fn a_wait_adds_exactly_seven_days(seeds in seeds()) {
        let mut desk = seeds.desk();
        let people: Vec<_> = desk.book.people().map(|person| person.id).collect();
        for person in people {
            let Some(before) = desk.due(person) else {
                prop_assert_eq!(
                    desk.book.a_week_later(desk.book.person(person).unwrap(), now()),
                    None
                );
                continue;
            };
            wait(&mut desk, person);
            prop_assert_eq!(desk.due(person), Some(before.max(today()).shifted(7)));
        }
    }

    /// Logging starts the count again, and the form says beforehand where it lands.
    #[test]
    fn logging_starts_the_count_again(seeds in seeds(), day in -100i32..=0) {
        let mut desk = seeds.desk();
        let person = desk.book.people().next().unwrap().clone();
        let on = today().shifted(day);
        let foretold = desk.book.next_after(&person, on);
        desk.talk(&[person.id], on);
        prop_assert_eq!(desk.due(person.id).is_some(), foretold.is_some());
        if desk.standing(person.id).waits_until.is_none() {
            prop_assert_eq!(desk.due(person.id), foretold);
        }
        if day == 0 {
            prop_assert!(desk.due(person.id).is_none_or(|due| due > today()));
        }
    }

    #[test]
    fn a_promise_without_a_date_is_due_with_the_next_contact(seeds in seeds()) {
        let mut desk = seeds.desk();
        let people: Vec<_> = desk.book.people().map(|person| person.id).collect();
        for person in people {
            let id = desk.promise(&[person], Owes::You, None);
            let promise = desk.book.promise(id).unwrap();
            prop_assert_eq!(
                desk.book.promise_due(promise, now()),
                desk.standing(person).next().map(|next| next.on)
            );
        }
    }

    /// The ring says the same as the delay beside it, and there is none without a rhythm.
    #[test]
    fn the_ring_agrees_with_the_next_contact(seeds in seeds()) {
        let desk = seeds.desk();
        for person in desk.book.people() {
            let standing = desk.standing(person.id);
            let next = standing.next().map(|next| next.on);
            match standing.ring(person) {
                None => prop_assert!(standing.rhythm.is_none()),
                Some(Ring::Today) => prop_assert_eq!(next, Some(today())),
                Some(Ring::Ahead(share)) => {
                    prop_assert!(next.unwrap() > today());
                    prop_assert!((0.0..1.0).contains(&share));
                }
                Some(Ring::Late(share)) => {
                    prop_assert!(next.unwrap() < today() && standing.late() > 0);
                    prop_assert!(share > 0.0 && share <= 1.0);
                }
            }
        }
    }

    /// An event ahead is the next contact, and nobody with one is late.
    #[test]
    fn nobody_with_an_event_ahead_is_late(seeds in seeds()) {
        let desk = seeds.desk();
        for person in desk.book.people() {
            let standing = desk.standing(person.id);
            if let Some(event) = standing.event {
                prop_assert_eq!(standing.late(), 0);
                prop_assert_eq!(standing.next().unwrap().event, Some(event.id));
                prop_assert!(event.ends() > now());
            }
        }
    }
}
