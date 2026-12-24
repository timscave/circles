//! The address book keeps itself whole: an index that matches, changes that go in and come out.

mod common;

use circles_core::{
    Book, Broken, Change, Entity, Mark, Person, Place, Role, Snapshot, UNSAVED_ENTRIES,
};
use common::{Desk, at, date, seeds, today};
use proptest::prelude::*;

proptest! {
    #[test]
    fn it_is_the_same_after_a_trip_through_json(seeds in seeds()) {
        let book = seeds.desk().book;
        book.check().unwrap();
        let text = serde_json::to_string(&book).unwrap();
        let back = Book::load(serde_json::from_str::<Snapshot>(&text).unwrap()).unwrap();
        prop_assert_eq!(&back, &book);
    }

    /// Taking a change back leaves no trace, in the records or in the index.
    #[test]
    fn a_change_that_is_taken_back_was_never_there(seeds in seeds(), day in -300i32..0) {
        let mut desk = seeds.desk();
        let person = desk.book.people().next().unwrap().clone();
        let before = desk.book.clone();
        let mut renamed = person.clone();
        renamed.name = "Someone Else".into();
        let id = desk.next();
        let conversation = circles_core::Conversation {
            id,
            people: vec![person.id],
            how: circles_core::How::Email,
            on: today().shifted(day),
            said: "Déjà vu".into(),
            thread: None,
            event: None,
            mark: None,
        };
        let changes = [Change::replace(person, renamed), Change::new(conversation)];
        desk.book.apply(&changes).unwrap();
        desk.book.check().unwrap();
        prop_assert_eq!(desk.book.text(id), "deja vu");
        desk.book.take_back(&changes);
        desk.book.check().unwrap();
        // The number stays used.
        prop_assert_eq!(desk.book.last_id(), id);
        prop_assert_eq!(
            serde_json::to_value(&desk.book).unwrap()["conversations"].clone(),
            serde_json::to_value(&before).unwrap()["conversations"].clone()
        );
    }
}

#[test]
fn two_records_with_one_number_are_not_loaded() {
    let lea = Person::new(7, "Lea Petit", today());
    let twice = Snapshot {
        people: vec![lea.clone(), lea],
        ..Snapshot::default()
    };
    assert_eq!(Book::load(twice), Err(Broken::Twice(7)));
}

#[test]
fn a_change_that_does_not_fit_changes_nothing() {
    let mut desk = Desk::default();
    let lea = desk.person("Lea Petit", &[], "2026-12-01");
    let talk = desk.talk(&[lea], today());
    let before = desk.book.clone();
    let person = desk.book.person(lea).unwrap().clone();
    let conversation = desk.book.conversation(talk).unwrap().clone();

    // Someone who is still named by a conversation cannot go.
    let gone = Change::remove(person.clone());
    assert_eq!(
        desk.book.apply(std::slice::from_ref(&gone)),
        Err(Broken::InUse(Entity::Person, lea))
    );
    assert_eq!(desk.book, before);

    // A conversation needs somebody.
    let mut alone = conversation.clone();
    alone.people.clear();
    assert!(matches!(
        desk.book
            .apply(&[Change::replace(conversation.clone(), alone)]),
        Err(Broken::Shape(Entity::Conversation, ..))
    ));
    assert_eq!(desk.book, before);

    // A record that changed since is not written over.
    let mut stale = person.clone();
    stale.name = "Lea".into();
    let new = Person::new(desk.next(), "Paul Vidal", today());
    assert_eq!(
        desk.book
            .apply(&[Change::new(new), Change::replace(stale, person)]),
        Err(Broken::Moved(Entity::Person, lea))
    );
    assert_eq!(desk.book, before);

    // Together with the conversation, she can go, in any order.
    desk.book
        .apply(&[gone, Change::remove(conversation)])
        .unwrap();
    desk.book.check().unwrap();
    assert!(desk.book.is_empty());
    assert_eq!(desk.book.last_id(), talk);
}

#[test]
fn names_are_found_whatever_their_accents() {
    let mut desk = Desk::default();
    let eva = desk.person("Éva Rossi", &[], "2026-12-01");
    desk.person("Eva Rossini", &[], "2026-12-01");
    let found: Vec<_> = desk
        .book
        .people_named("eva  ROSSI")
        .map(|one| one.id)
        .collect();
    assert_eq!(found, [eva]);
}

#[test]
fn the_role_that_says_who_they_are_is_the_latest_one_running() {
    let role = |entry, title: &str, from: Option<&str>, until: Option<&str>| Role {
        entry,
        title: title.into(),
        at: Some(Place::Name("The Old Mill".into())),
        from: from.map(|from| from.parse().unwrap()),
        until: until.map(|until| until.parse().unwrap()),
        mark: None,
    };
    let mut lea = Person::new(1, "Lea Petit", date("2026-12-01"));
    assert_eq!(lea.role(), None);
    lea.roles = vec![
        role(1, "Trainee", Some("2019"), Some("2020")),
        role(2, "Neighbour", None, None),
        role(3, "Baker", Some("2020"), None),
        role(4, "Head baker", Some("2024-03"), None),
    ];
    assert_eq!(lea.role().unwrap().title, "Head baker");
    lea.roles.truncate(2);
    assert_eq!(lea.role().unwrap().title, "Neighbour");
    assert_eq!(lea.next_entry(), 3);
}

#[test]
fn what_agents_recorded_is_counted_and_waits_to_be_checked() {
    let mut desk = Desk::default();
    let bot = desk.add(circles_core::Agent {
        id: 1,
        name: "Test bot".into(),
        may: circles_core::Access::ReadAndRecord,
        added_on: today(),
        paused: false,
        removed: false,
    });
    let mark = |time: &str| Mark {
        agent: bot,
        at: at(time),
        checked: false,
    };
    let id = desk.next();
    let lea = desk.add(Person {
        mark: Some(mark("2026-12-21T18:45")),
        ..Person::new(id, "Lea Petit", today())
    });
    desk.edit_person(lea, |lea| {
        lea.birthday_mark = Some(mark("2026-12-22T09:00"))
    });
    assert_eq!(
        desk.book.recorded_by(bot),
        (2, Some(at("2026-12-22T09:00")))
    );
    assert_eq!(
        desk.book.unchecked().collect::<Vec<_>>(),
        [(Entity::Person, lea)]
    );
    desk.edit_person(lea, |lea| {
        for mark in lea.marks_mut() {
            mark.checked = true;
        }
    });
    assert_eq!(desk.book.unchecked().count(), 0);
    assert_eq!(desk.book.recorded_by(bot).0, 2);
    // An agent that recorded something stays known.
    let agent = desk.book.agent(bot).unwrap().clone();
    assert_eq!(
        desk.book.apply(&[Change::remove(agent)]),
        Err(Broken::InUse(Entity::Agent, bot))
    );
}

#[test]
fn the_number_of_the_last_entry_stays_with_the_profile() {
    let with = |entries: &[u32]| {
        let mut lea = Person::new(1, "Lea Petit", today());
        lea.roles = entries
            .iter()
            .map(|&entry| Role {
                entry,
                ..Role::default()
            })
            .collect();
        lea
    };
    let left = |before: &Person, after: Person| {
        let change = Change::replace(before.clone(), after).keeping_last_entry();
        match change {
            Change::Person(delta) => delta.after.unwrap(),
            _ => unreachable!(),
        }
    };
    let three = with(&[1, 2, 3]);
    assert_eq!(left(&three, with(&[1, 2])).next_entry(), 4);
    assert_eq!(
        left(&three, with(&[1, 3])),
        with(&[1, 3]),
        "nothing to keep"
    );

    // Those of the page are no numbers of the server.
    let waiting = with(&[1, UNSAVED_ENTRIES + 1000]);
    assert_eq!(waiting.next_entry(), 2);
    assert_eq!(left(&waiting, with(&[1])), with(&[1]));

    // A file from before the number was kept.
    let old = r#"{"id":1,"name":"Lea Petit","added_on":"2026-12-22","roles":[{"entry":2,"title":"Buyer"}]}"#;
    let old: Person = serde_json::from_str(old).unwrap();
    assert_eq!(old.next_entry(), 3);
}
