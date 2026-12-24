//! An organization's page comes from its people: the rules R20 to R24.

mod common;

use circles_core::{Id, Organization, Owes, Place, Role, Study, Tie};
use common::{Desk, date, now, today};

fn organization(desk: &mut Desk, name: &str) -> Id {
    let id = desk.next();
    desk.add(Organization::new(id, name, today()))
}

fn role(entry: u32, at: Id, from: Option<&str>, until: Option<&str>) -> Role {
    Role {
        entry,
        title: "Baker".into(),
        at: Some(Place::Organization(at)),
        from: from.map(|from| from.parse().unwrap()),
        until: until.map(|until| until.parse().unwrap()),
        mark: None,
    }
}

#[test]
fn who_is_there_and_who_used_to_be() {
    let mut desk = Desk::default();
    let mill = organization(&mut desk, "The Old Mill");
    let bakery = organization(&mut desk, "Corner Bakery");
    let school = organization(&mut desk, "Baking School");
    let monthly = desk.circle(Some(30));
    let lea = desk.person("Lea Petit", &[monthly], "2026-01-01");
    let tom = desk.person("Tom Weiss", &[monthly], "2026-01-01");
    desk.edit_person(lea, |lea| {
        // She was there before in another role: she is there now, and not under "used to be".
        lea.roles = vec![
            role(1, mill, Some("2026-11"), None),
            role(2, mill, Some("2023"), Some("2026")),
        ];
        lea.studies = vec![Study {
            entry: 3,
            title: "Bread".into(),
            at: Some(Place::Organization(school)),
            ..Study::default()
        }];
    });
    desk.edit_person(tom, |tom| {
        tom.roles = vec![
            role(1, bakery, Some("2026-10"), None),
            role(2, mill, None, Some("2026-10")),
        ];
    });
    let here = |at: Id| {
        let people = desk.book.here_now(at).map(|(person, _)| person.id);
        people.collect::<Vec<_>>()
    };
    assert_eq!(here(mill), [lea]);
    assert_eq!(here(bakery), [tom]);
    assert!(here(school).is_empty());
    let before: Vec<_> = desk.book.here_before(mill).collect();
    assert_eq!(before.len(), 1);
    assert_eq!(before[0].0.id, tom);
    assert!(matches!(before[0].1, Tie::Role(role) if role.entry == 2));
    let studied: Vec<_> = desk.book.here_before(school).collect();
    assert!(matches!(studied[..], [(person, Tie::Study(_))] if person.id == lea));

    // Someone who left keeps the old conversations there and brings no new ones.
    let old = desk.talk(&[tom], date("2026-09-03"));
    let last = desk.talk(&[tom], date("2026-10-31"));
    let both = desk.talk(&[tom, lea], date("2026-10-14"));
    let new = desk.talk(&[tom], date("2026-12-02"));
    let hers = desk.talk(&[lea], date("2026-11-24"));
    let there = |at: Id| {
        let all = desk.book.organization_conversations(at);
        all.iter().map(|one| one.id).collect::<Vec<_>>()
    };
    assert_eq!(there(mill), [hers, last, both, old]);
    assert_eq!(there(bakery), [new, last, both]);
    // A school has none of its own.
    assert!(there(school).is_empty());

    // Its card and its promises come from who is there now.
    let (last, who) = desk.book.organization_last(mill).unwrap();
    assert_eq!((last.id, who.id), (hers, lea));
    let (next, who) = desk.book.organization_next(mill, now()).unwrap();
    assert_eq!((next.on, who.id), (date("2026-12-24"), lea));
    let hers = desk.promise(&[lea, tom], Owes::You, Some(date("2026-12-24")));
    let undated = desk.promise(&[lea], Owes::Them, None);
    desk.promise(&[tom], Owes::You, Some(date("2026-12-23")));
    let promises = desk.book.organization_promises(mill, now());
    let promises: Vec<_> = promises.iter().map(|(_, one)| one.id).collect();
    assert_eq!(promises, [hers, undated]);
}

#[test]
fn an_empty_one_has_nothing() {
    let mut desk = Desk::default();
    let mill = organization(&mut desk, "The Old Mill");
    assert_eq!(desk.book.here_now(mill).count(), 0);
    assert_eq!(desk.book.here_before(mill).count(), 0);
    assert!(desk.book.organization_conversations(mill).is_empty());
    assert!(desk.book.organization_last(mill).is_none());
    assert!(desk.book.organization_next(mill, now()).is_none());
    assert!(desk.book.organization_promises(mill, now()).is_empty());
}
