//! What Today holds: the rules R3, R8, R11 and R29.

mod common;

use circles_core::{EventState, Id, Later, Owes, Person, Standing};
use common::{Desk, date, now, seeds, today};
use proptest::prelude::*;

fn ids(people: &[(&Person, Standing<'_>)]) -> Vec<Id> {
    people.iter().map(|(person, _)| person.id).collect()
}

/// A day like the one in the mocks: someone to meet, someone late, a week with an event, a promise
/// and a birthday.
#[test]
fn a_day() {
    let mut desk = Desk::default();
    let monthly = desk.circle(Some(30));
    let slow = desk.circle(Some(60));
    let family = desk.circle(None);
    // An interview this afternoon, and due today as well.
    let nora = desk.person("Nora Blum", &[monthly], "2026-01-01");
    desk.talk(&[nora], date("2026-11-22"));
    let interview = desk.event(&[nora], "2026-12-22", Some("15:00"));
    // Three days late, and one day late.
    let theo = desk.person("Theo Marsh", &[monthly], "2026-01-01");
    desk.talk(&[theo], date("2026-11-19"));
    let iris = desk.person("Iris Marsh", &[monthly], "2026-01-01");
    desk.talk(&[iris], date("2026-11-21"));
    // Late as well, but he sees them on Thursday.
    let paul = desk.person("Paul Vidal", &[monthly], "2026-01-01");
    let follow_up = desk.event(&[paul], "2026-12-24", Some("10:00"));
    // Next week is not this week.
    let next_week = desk.person("Otto Lang", &[monthly], "2026-01-01");
    desk.event(&[next_week], "2026-12-28", Some("09:30"));
    // A birthday on Saturday, for someone who never comes due.
    let gran = desk.person("Rose Petit", &[family], "2026-01-01");
    desk.edit_person(gran, |gran| {
        gran.birthday = Some("12-26".parse().unwrap());
    });
    // Five people to come, of whom four are named.
    let coming: Vec<Id> = (0..5)
        .map(|index| {
            let id = desk.person(&format!("Peer {index}"), &[slow], "2026-01-01");
            desk.talk(&[id], date("2026-12-01").shifted(index));
            id
        })
        .collect();
    let sunday = desk.promise(&[paul], Owes::You, Some(date("2026-12-27")));
    let overdue = desk.promise(&[nora], Owes::Them, Some(date("2026-12-10")));
    desk.promise(&[nora], Owes::You, Some(date("2026-12-28")));
    let next_talk = desk.promise(&[nora], Owes::You, None);

    let screen = desk.book.today(now());
    let met: Vec<_> = screen
        .to_meet
        .iter()
        .map(|(event, state)| (event.id, *state))
        .collect();
    assert_eq!(met, [(interview, EventState::Ahead)]);
    assert_eq!(ids(&screen.to_contact), [theo, iris]);
    assert_eq!(screen.to_contact[0].1.late(), 3);
    let later: Vec<_> = screen
        .later
        .iter()
        .map(|(on, one)| match one {
            Later::Event(event) => (*on, event.id),
            Later::Birthday(person) => (*on, person.id),
        })
        .collect();
    assert_eq!(
        later,
        [(date("2026-12-24"), follow_up), (date("2026-12-26"), gran)]
    );
    assert_eq!(ids(&screen.coming_up), coming[..4]);
    let promises: Vec<_> = screen.promises.iter().map(|one| one.id).collect();
    assert_eq!(promises, [overdue, sunday]);
    assert_eq!(
        (
            screen.counts.to_meet,
            screen.counts.to_contact,
            screen.counts.to_keep,
            screen.counts.promised_to_you
        ),
        (1, 2, 3, 1)
    );
    assert_eq!(screen.counts.beside_today(), 3);
    let line: Vec<_> = desk.book.to_bring_up(nora).map(|one| one.id).collect();
    assert_eq!(line, [next_talk]);
}

#[test]
fn an_event_stays_on_today_until_someone_answers() {
    let mut desk = Desk::default();
    let monthly = desk.circle(Some(30));
    let nora = desk.person("Nora Blum", &[monthly], "2026-01-01");
    let lunch = desk.event(&[nora], "2026-12-22", Some("12:30"));
    let dinner = desk.event(&[nora], "2026-12-17", Some("19:00"));
    let state = |desk: &Desk| {
        let screen = desk.book.today(now());
        let met: Vec<_> = screen.to_meet.iter().map(|(event, _)| event.id).collect();
        (met, screen.counts.to_meet, screen.counts.to_contact)
    };
    // One person, however many times: late since long ago, but he is asked about her here.
    assert_eq!(state(&desk), (vec![dinner, lunch], 1, 0));
    desk.edit_event(dinner, |event| event.missed = true);
    assert_eq!(state(&desk), (vec![lunch], 1, 0));
    // It did not happen either: she is back under To contact.
    desk.edit_event(lunch, |event| event.missed = true);
    assert_eq!(state(&desk), (vec![], 0, 1));
    desk.edit_event(lunch, |event| event.missed = false);
    desk.talk_about(&[nora], today(), Some(lunch));
    assert_eq!(state(&desk), (vec![], 0, 0));
}

#[test]
fn an_empty_address_book_has_a_quiet_day() {
    let desk = Desk::default();
    let screen = desk.book.today(now());
    assert_eq!(screen.counts, circles_core::Counts::default());
    assert!(screen.later.is_empty() && screen.coming_up.is_empty());
}

proptest! {
    #[test]
    fn nobody_is_there_twice(seeds in seeds()) {
        let desk = seeds.desk();
        let screen = desk.book.today(now());
        let meet: Vec<Id> = screen
            .to_meet
            .iter()
            .flat_map(|(event, _)| event.people.clone())
            .collect();
        let contact = ids(&screen.to_contact);
        let coming = ids(&screen.coming_up);
        for id in contact.iter().chain(&coming) {
            prop_assert!(!meet.contains(id));
        }
        prop_assert!(contact.iter().all(|id| !coming.contains(id)));
    }

    /// Everyone who is due and has no event is under To contact, and nobody else is.
    #[test]
    fn whoever_is_due_is_there(seeds in seeds()) {
        let desk = seeds.desk();
        let screen = desk.book.today(now());
        let contact = ids(&screen.to_contact);
        for person in desk.book.people() {
            let standing = desk.standing(person.id);
            let met = desk.book.events_to_answer(person.id, now()).next().is_some();
            let due = standing.next().is_some_and(|next| next.on <= today());
            let expected = due && standing.event.is_none() && !met;
            prop_assert_eq!(contact.contains(&person.id), expected);
        }
        // The most late first.
        let late: Vec<_> = screen.to_contact.iter().map(|(_, one)| one.late()).collect();
        prop_assert!(late.is_sorted_by(|a, b| a >= b));
        prop_assert!(screen.later.iter().all(|(on, _)| *on >= today() && *on <= today().sunday()));
    }
}
