//! What two of his people have in common: the rules R31 to R33.

mod common;

use circles_core::{
    Book, Common, EventState, Id, InOrder, Organization, Place, Role, Study, Weight,
};
use common::{Desk, date, now, seeds, today};
use proptest::prelude::*;

/// Three people and nothing between them.
fn three() -> (Desk, [Id; 3]) {
    let mut desk = Desk::default();
    let people = ["Lea Petit", "Tom Weiss", "Nora Blum"];
    let people = people.map(|name| desk.person(name, &[], "2026-01-01"));
    (desk, people)
}

fn between(book: &Book, one: Id, other: Id) -> Option<Common> {
    let links = |of: Id| book.links_of(book.person(of).unwrap(), now());
    let common = links(one).remove(&InOrder(other));
    assert_eq!(links(other).remove(&InOrder(one)), common);
    common
}

#[test]
fn being_with_him_at_the_same_time_counts_once_each_time() {
    let (mut desk, [lea, tom, nora]) = three();
    assert!(desk.book.network(now(), true).is_empty());
    desk.talk(&[lea], date("2026-12-01"));
    assert!(desk.book.network(now(), true).is_empty());

    desk.talk(&[tom, lea], date("2026-12-01"));
    // Told about: the event and its conversation are one time.
    let lunch = desk.event(&[lea, tom], "2026-12-10", None);
    desk.talk_about(&[lea, tom], date("2026-12-10"), Some(lunch));
    // Over, and nobody said how it went.
    desk.event(&[lea, tom], "2026-12-20", None);
    // Ahead, and one that did not happen.
    desk.event(&[lea, tom, nora], "2026-12-24", None);
    let missed = desk.event(&[lea, nora], "2026-12-15", None);
    desk.edit_event(missed, |event| event.missed = true);

    let both = between(&desk.book, lea, tom).unwrap();
    assert_eq!((both.times, both.last), (3, Some(date("2026-12-20"))));
    assert_eq!(between(&desk.book, lea, nora), None);
}

#[test]
fn a_thread_ties_its_people_also_once_it_is_closed() {
    let (mut desk, [lea, tom, nora]) = three();
    let thread = desk.thread(&[nora, lea], None);
    desk.thread(&[lea, nora], None);
    desk.close(thread);
    let both = between(&desk.book, lea, nora).unwrap();
    assert_eq!((both.threads.len(), both.times), (2, 0));
    assert_eq!(both.weight(false), Some(Weight::Faint));
    assert_eq!(between(&desk.book, lea, tom), None);
}

#[test]
fn a_full_name_in_how_they_met_ties_the_two() {
    let (mut desk, [lea, tom, nora]) = three();
    let met = |desk: &mut Desk, text: &str| {
        desk.edit_person(tom, |tom| tom.how_met = text.to_owned());
        let with = |other: Id| {
            let (one, two) = (tom.min(other), tom.max(other));
            between(&desk.book, one, two).is_some_and(|common| common.met == [tom])
        };
        (with(lea), with(nora))
    };
    assert_eq!(
        met(&mut desk, "Through LÉA Petit, at the market."),
        (true, false)
    );
    assert_eq!(met(&mut desk, "At a dinner of Lea."), (false, false));
    assert_eq!(
        met(&mut desk, "Nora Blum, and Lea Petit: a dinner."),
        (true, true)
    );
    // His own name is no tie.
    assert_eq!(met(&mut desk, "Tom Weiss wrote to me."), (false, false));
}

#[test]
fn those_who_work_at_one_place_now_are_tied() {
    let (mut desk, [lea, tom, nora]) = three();
    let id = desk.next();
    let mill = desk.add(Organization::new(id, "The Old Mill", today()));
    let role = |entry, until: Option<&str>| Role {
        entry,
        title: "Baker".into(),
        at: Some(Place::Organization(mill)),
        from: None,
        until: until.map(|until| until.parse().unwrap()),
        mark: None,
    };
    // Two roles at one place are one place.
    desk.edit_person(lea, |lea| lea.roles = vec![role(1, None), role(2, None)]);
    desk.edit_person(tom, |tom| tom.roles = vec![role(1, None)]);
    desk.edit_person(nora, |nora| nora.roles = vec![role(1, Some("2025"))]);
    let both = between(&desk.book, lea, tom).unwrap();
    assert_eq!(both.organizations, [mill]);
    // With the organizations in the picture, each is linked to the mill and not to the other.
    assert_eq!(both.weight(true), Some(Weight::Faint));
    assert_eq!(both.weight(false), None);
    assert_eq!(between(&desk.book, tom, nora), None);
    assert_eq!(between(&desk.book, lea, nora), None);

    desk.edit_person(nora, |nora| {
        nora.studies = vec![Study {
            entry: 2,
            title: "Bread".into(),
            at: Some(Place::Organization(mill)),
            ..Study::default()
        }];
    });
    let links = |id| desk.book.person(id).unwrap().organization_links();
    assert_eq!(links(lea), [(mill, Weight::Plain)]);
    assert_eq!(links(nora), [(mill, Weight::Faint)]);
}

#[test]
fn three_times_together_is_often() {
    let (mut desk, [lea, tom, _]) = three();
    let weights = ["2026-11-01", "2026-11-02", "2026-11-03"].map(|day| {
        desk.talk(&[lea, tom], date(day));
        between(&desk.book, lea, tom).unwrap().weight(false)
    });
    let [plain, strong] = [Weight::Plain, Weight::Strong].map(Some);
    assert_eq!(weights, [plain, plain, strong]);
}

proptest! {
    /// Counted from each two people, and not from what they were in.
    #[test]
    fn it_is_what_two_people_share(seeds in seeds()) {
        let book = seeds.desk().book;
        let everyone: Vec<Id> = book.people().map(|one| one.id).collect();
        for (at, &one) in everyone.iter().enumerate() {
            for &other in &everyone[at + 1..] {
                let both = |people: &[Id]| people.contains(&one) && people.contains(&other);
                let talks = book.conversations().filter(|talk| both(&talk.people)).map(|talk| talk.on);
                let events = book.events().filter(|event| {
                    both(&event.people) && book.event_state(event, now()) == EventState::Over
                });
                let days: Vec<_> = talks.chain(events.map(|event| event.on)).collect();
                let threads = book.threads().filter(|thread| both(&thread.people)).count();
                let common = between(&book, one, other).unwrap_or_default();
                prop_assert_eq!(common.times as usize, days.len());
                prop_assert_eq!(common.last, days.into_iter().max());
                prop_assert_eq!(common.threads.len(), threads);
            }
        }
    }

    /// The links of everyone are those of each, and with the same weight.
    #[test]
    fn everyone_is_linked_as_each_is(seeds in seeds()) {
        let book = seeds.desk().book;
        for with_organizations in [false, true] {
            let mut each = Vec::new();
            for person in book.people() {
                let of = InOrder(person.id);
                let links = book.links_of(person, now()).into_iter();
                each.extend(links.filter(|(other, _)| of < *other).filter_map(|(other, common)| {
                    Some(((of, other), common.weight(with_organizations)?))
                }));
            }
            prop_assert_eq!(book.network(now(), with_organizations), each);
        }
    }
}
