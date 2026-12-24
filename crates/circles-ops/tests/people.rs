//! People, their profiles, rhythms and organizations.
mod common;

use std::collections::BTreeSet;

use circles_core::{Book, Date, FactKind, Id, OwnRhythm, Place, Snapshot};
use circles_ops::Code;
use common::{Desk, desk};
use proptest::prelude::*;
use proptest::sample::Index;
use serde_json::json;

#[test]
fn a_name_is_enough_to_add_someone() {
    let mut desk = desk();
    let plan = desk.tell("add_person", json!({ "name": "  Lea   Petit " }));
    assert_eq!(plan.did, "Added Lea Petit.");
    let lea = desk.book.person(plan.record.unwrap()).unwrap();
    assert_eq!(lea.name, "Lea Petit");
    assert!(lea.mark.is_none());
    assert_eq!(
        desk.code("add_person", json!({ "name": "  " })),
        Code::Invalid
    );
}

#[test]
fn everything_of_a_new_person_is_one_change() {
    let mut desk = desk();
    let lea = desk.id(
        "add_person",
        json!({
            "name": "Lea Petit",
            "circles": ["clients"],
            "role": "Buyer",
            "organization": "Northwind Mills",
            "how_met": "At a fair in Lyon.",
            "channel": "email",
            "address": "lea@example.com",
            "keep_in_mind": "Prefers mornings.",
            "conversation": { "how": "in_person", "on": "2026-12-20", "said": "First words." },
        }),
    );
    let person = desk.book.person(lea).unwrap();
    let mill = desk.book.organizations().next().unwrap();
    assert_eq!(mill.name, "Northwind Mills");
    assert_eq!(person.roles[0].at, Some(Place::Organization(mill.id)));
    assert_eq!(person.facts[0].kind, FactKind::KeepInMind);
    assert_ne!(person.facts[0].entry, person.roles[0].entry);
    let next = desk.book.standing(person, desk.now).next().unwrap().on;
    assert_eq!(next, "2027-01-19".parse::<Date>().unwrap());
}

#[test]
fn the_same_name_is_asked_about_first() {
    let mut desk = desk();
    let lea = desk.client("Léa Petit");
    let problem = desk.refused("add_person", json!({ "name": "lea petit" }));
    assert_eq!(problem.code, Code::Exists);
    assert_eq!(problem.candidates[0].id, lea);
    desk.tell(
        "add_person",
        json!({ "name": "lea petit", "another": true }),
    );
    assert_eq!(desk.book.people().len(), 2);
    // From here on the name fits two.
    let problem = desk.refused("wait_a_week", json!({ "person": "Lea Petit" }));
    assert_eq!(problem.code, Code::Ambiguous);
    assert_eq!(problem.candidates.len(), 2);
}

#[test]
fn a_part_of_a_name_finds_the_one_it_fits() {
    let mut desk = desk();
    let tom = desk.client("Tom Weiss");
    desk.client("Nora Blum");
    let plan = desk.tell("wait_a_week", json!({ "person": "weiss" }));
    assert_eq!(plan.record, Some(tom));
    assert_eq!(
        desk.code("wait_a_week", json!({ "person": "Paul" })),
        Code::NotFound
    );
}

#[test]
fn the_card_is_edited_with_the_present_role() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    desk.tell(
        "edit_person",
        json!({ "person": lea, "role": "Buyer", "organization": "Northwind Mills", "city": "Lyon" }),
    );
    desk.tell(
        "edit_person",
        json!({ "person": lea, "role": "Head of buying" }),
    );
    let person = desk.book.person(lea).unwrap();
    assert_eq!(person.roles.len(), 1);
    assert_eq!(person.roles[0].title, "Head of buying");
    assert!(person.roles[0].at.is_some(), "what was not given stays");
    assert_eq!(person.city, "Lyon");
    desk.tell(
        "edit_person",
        json!({ "person": lea, "role": "", "organization": null }),
    );
    assert!(desk.book.person(lea).unwrap().roles.is_empty());
    let same = desk.refused("edit_person", json!({ "person": lea, "city": " Lyon " }));
    assert_eq!(same.code, Code::Refused);
}

#[test]
fn a_rhythm_of_their_own_and_back() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let set = |days| json!({ "person": lea, "every": days });
    assert_eq!(desk.moves("set_rhythm", set(7)), "29 Dec");
    assert_eq!(
        desk.moves("set_rhythm", json!({ "person": lea, "never": true })),
        "no rhythm"
    );
    assert_eq!(
        desk.book.person(lea).unwrap().rhythm,
        Some(OwnRhythm::Never)
    );
    assert_eq!(
        desk.code("wait_a_week", json!({ "person": lea })),
        Code::Refused
    );
    assert_eq!(desk.moves("set_rhythm", json!({ "person": lea })), "21 Jan");
    assert_eq!(desk.code("set_rhythm", set(0)), Code::Invalid);
    let both = json!({ "person": lea, "every": 7, "never": true });
    assert_eq!(desk.code("set_rhythm", both), Code::Invalid);
}

#[test]
fn waiting_moves_a_late_contact_a_week_from_today() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    desk.now = "2027-02-10T09:00".parse().unwrap();
    assert_eq!(
        desk.moves("wait_a_week", json!({ "person": lea })),
        "17 Feb"
    );
    assert_eq!(
        desk.moves("wait_a_week", json!({ "person": lea })),
        "24 Feb"
    );
    let talk = json!({ "with": [lea], "how": "call" });
    assert_eq!(desk.moves("log_conversation", talk), "12 Mar");
}

#[test]
fn a_profile_is_added_to_and_edited_line_by_line() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    desk.tell(
        "add_role",
        json!({ "person": lea, "title": "Clerk", "organization": "Harbour Supply",
                "from": "2015", "until": "2019-06" }),
    );
    desk.tell(
        "add_study",
        json!({ "person": lea, "title": "Master, law", "organization": "West College" }),
    );
    let fact = |kind, text| json!({ "person": lea, "kind": kind, "text": text });
    desk.tell("add_fact", fact("skill", "Tenders"));
    desk.tell("add_fact", fact("about", "Buys for three mills."));
    let person = desk.book.person(lea).unwrap();
    let mut entries: Vec<u32> = person.facts.iter().map(|fact| fact.entry).collect();
    entries.extend(person.roles.iter().map(|role| role.entry));
    entries.extend(person.studies.iter().map(|study| study.entry));
    entries.sort_unstable();
    assert_eq!(
        entries,
        [1, 2, 3, 4],
        "a number means one line of the profile"
    );

    assert_eq!(
        desk.code("add_fact", fact("about", "Another.")),
        Code::Refused
    );
    assert_eq!(
        desk.code("add_fact", fact("skill", "tenders")),
        Code::Refused
    );
    let backwards = json!({ "person": lea, "entry": 1, "until": "2014" });
    assert_eq!(desk.code("edit_role", backwards), Code::Invalid);
    desk.tell(
        "edit_role",
        json!({ "person": lea, "entry": 1, "until": null }),
    );
    assert!(desk.book.person(lea).unwrap().roles[0].until.is_none());
    desk.tell(
        "edit_fact",
        json!({ "person": lea, "entry": 3, "text": "Public tenders" }),
    );
    desk.tell("remove_entry", json!({ "person": lea, "entry": 2 }));
    let person = desk.book.person(lea).unwrap();
    assert!(person.studies.is_empty());
    assert_eq!(person.facts[0].text, "Public tenders");
    assert_eq!(
        desk.code("remove_entry", json!({ "person": lea, "entry": 2 })),
        Code::NotFound
    );
}

#[test]
fn an_organization_has_no_family() {
    let mut desk = desk();
    desk.tell("add_organization", json!({ "name": "Northwind Mills" }));
    let fact = |kind| json!({ "organization": "northwind", "kind": kind, "text": "Two sites." });
    assert_eq!(desk.code("add_fact", fact("family")), Code::Invalid);
    desk.tell("add_fact", fact("good_to_know"));
    let neither = json!({ "kind": "skill", "text": "Tenders" });
    assert_eq!(desk.code("add_fact", neither), Code::Invalid);
}

#[test]
fn a_name_that_looks_like_an_organization_is_asked_about() {
    let mut desk = desk();
    let mills = desk.id("add_organization", json!({ "name": "Northwind Mills" }));
    let lea = desk.client("Lea Petit");
    let role = |name| json!({ "person": lea, "title": "Buyer", "organization": name });
    let problem = desk.refused("add_role", role("Northwind"));
    assert_eq!(problem.code, Code::Exists);
    assert_eq!(problem.candidates[0].id, mills);
    desk.tell("add_role", role("northwind  mills"));
    assert_eq!(desk.book.organizations().len(), 1);
    desk.tell(
        "add_role",
        json!({ "person": lea, "title": "Buyer", "organization": "Northwind",
                "new_organization": true }),
    );
    assert_eq!(desk.book.organizations().len(), 2);
    assert_eq!(
        desk.code("add_organization", json!({ "name": "NORTHWIND MILLS" })),
        Code::Exists
    );
}

#[test]
fn the_note_of_an_organization_is_the_first_thing_to_keep_in_mind() {
    let mut desk = desk();
    let mills = desk.id("add_organization", json!({ "name": "Northwind Mills" }));
    let edit = |note| json!({ "organization": mills, "note": note });
    let notes = |desk: &Desk| -> Vec<String> {
        let facts = &desk.book.organization(mills).unwrap().facts;
        facts.iter().map(|fact| fact.text.clone()).collect()
    };
    desk.tell("edit_organization", edit("They look for a miller."));
    let more = json!({ "organization": mills, "kind": "keep_in_mind", "text": "Closed in May." });
    desk.tell("add_fact", more);
    desk.tell("edit_organization", edit("They found one."));
    assert_eq!(notes(&desk), ["They found one.", "Closed in May."]);
    assert_eq!(
        desk.code("edit_organization", edit("They found one.")),
        Code::Refused
    );
    desk.tell("edit_organization", edit(""));
    assert_eq!(notes(&desk), ["Closed in May."]);
}

#[test]
fn deleting_an_organization_leaves_its_name_in_the_roles() {
    let mut desk = desk();
    let lea = desk.id(
        "add_person",
        json!({ "name": "Lea Petit", "role": "Buyer", "organization": "Northwind Mills" }),
    );
    let thread = desk.id(
        "start_thread",
        json!({ "title": "Supply for spring", "with": [lea], "organization": "Northwind Mills" }),
    );
    desk.tell(
        "delete_organization",
        json!({ "organization": "Northwind Mills" }),
    );
    let person = desk.book.person(lea).unwrap();
    assert_eq!(
        person.roles[0].at,
        Some(Place::Name("Northwind Mills".into()))
    );
    assert!(desk.book.thread(thread).unwrap().organization.is_none());
}

#[test]
fn deleting_someone_takes_what_was_only_with_them() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let tom = desk.client("Tom Weiss");
    let alone = desk.id("log_conversation", json!({ "with": [lea], "how": "call" }));
    let both = desk.id(
        "log_conversation",
        json!({ "with": [lea, tom], "how": "call" }),
    );
    let promise = desk.id(
        "add_promise",
        json!({ "what": "A list", "owes": "you", "with": [lea] }),
    );
    let thread = desk.id("start_thread", json!({ "title": "Spring", "with": [lea] }));
    let event = desk.id(
        "add_event",
        json!({ "what": "Lunch", "with": [tom], "on": "2027-01-05", "thread": thread }),
    );
    let plan = desk.tell("delete_person", json!({ "person": lea }));
    assert_eq!(plan.did, "Deleted Lea Petit.");
    assert_eq!(
        plan.notes,
        [
            "Deleted with them: 1 conversation, 1 promise and 1 thread.",
            "Kept with the others: 1 conversation.",
        ]
    );
    assert_eq!(plan.people, [tom]);
    assert!(desk.book.conversation(alone).is_none());
    assert_eq!(desk.book.conversation(both).unwrap().people, [tom]);
    assert!(desk.book.promise(promise).is_none());
    assert!(desk.book.event(event).unwrap().thread.is_none());
}

#[test]
fn circles_have_names_of_their_own() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    assert_eq!(
        desk.code("add_circle", json!({ "name": "clients" })),
        Code::Exists
    );
    desk.tell("edit_circle", json!({ "circle": "Clients", "every": null }));
    let person = desk.book.person(lea).unwrap();
    assert!(desk.book.standing(person, desk.now).next().is_none());
    let colours: Vec<_> = desk.book.circles().map(|circle| circle.colour).collect();
    assert_ne!(
        colours[0], colours[1],
        "a new circle takes a colour that is free"
    );
    desk.tell("delete_circle", json!({ "circle": "Clients" }));
    assert!(desk.book.person(lea).unwrap().circles.is_empty());
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 64, ..ProptestConfig::default() })]

    /// Whatever the capitals, the accents and the spaces, it is the organization that is there.
    #[test]
    fn another_way_to_write_a_name_makes_no_second_organization(
        ways in prop::collection::vec((any::<[bool; 12]>(), 1usize..3), 1..6),
    ) {
        let mut desk = desk();
        let lea = desk.client("Lea Petit");
        let mill = desk.id("add_organization", json!({ "name": "Cafe Noel SA" }));
        for (marks, spaces) in ways {
            let written: String = "Cafe Noel SA"
                .chars()
                .zip(marks)
                .map(|(one, marked)| match one {
                    'e' if marked => "\u{c9}".to_owned(),
                    ' ' => " ".repeat(spaces),
                    one if marked => one.to_uppercase().to_string(),
                    one => one.to_lowercase().to_string(),
                })
                .collect();
            desk.tell("add_role", json!({ "person": lea, "title": "Buyer", "organization": written }));
            let role = desk.book.person(lea).unwrap().roles.last().unwrap();
            prop_assert_eq!(role.at.as_ref(), Some(&Place::Organization(mill)));
            prop_assert_eq!(desk.book.organizations().len(), 1);
        }
    }
}

/// How a step changes the lines of a profile.
#[derive(Clone, Copy, Debug)]
enum Lines {
    Add,
    /// A role on the card, or none.
    Role(bool),
    Remove(Index),
    RemoveRecorded,
}

fn lines() -> impl Strategy<Value = Lines> {
    prop_oneof![
        4 => Just(Lines::Add),
        2 => any::<bool>().prop_map(Lines::Role),
        4 => any::<Index>().prop_map(Lines::Remove),
        1 => Just(Lines::RemoveRecorded),
    ]
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 128, ..ProptestConfig::default() })]

    #[test]
    fn the_number_of_a_removed_line_is_never_given_again(
        steps in prop::collection::vec((any::<bool>(), any::<bool>(), lines()), 1..40),
    ) {
        let mut desk = desk();
        let scribe = desk.as_agent();
        desk.as_him();
        let lea = desk.client("Lea Petit");
        let mill = desk.id("add_organization", json!({ "name": "Northwind Mills" }));
        let mut given = BTreeSet::new();
        for (at, (of_lea, by_agent, step)) in steps.into_iter().enumerate() {
            let (whose, id) = if of_lea { ("person", lea) } else { ("organization", mill) };
            let there = entries(&desk, id);
            let (name, input) = match step {
                Lines::Add => (
                    "add_fact",
                    json!({ whose: id, "kind": "good_to_know", "text": format!("Line {at}.") }),
                ),
                Lines::Role(one) => (
                    "edit_person",
                    json!({ "person": lea, "role": if one { "Buyer" } else { "" } }),
                ),
                Lines::Remove(_) if there.is_empty() => continue,
                Lines::Remove(one) => ("remove_entry", json!({ whose: id, "entry": one.get(&there) })),
                Lines::RemoveRecorded => ("remove_recorded", json!({ "record": id })),
            };
            desk.agent = (by_agent && matches!(step, Lines::Add)).then_some(scribe);
            let before = [entries(&desk, lea), entries(&desk, mill)];
            // A card with no role to take away, or nothing an agent recorded.
            if desk.try_tell(name, input).is_err() {
                continue;
            }
            for (id, before) in [lea, mill].into_iter().zip(before) {
                for entry in entries(&desk, id) {
                    let new = !before.contains(&entry);
                    prop_assert!(!new || given.insert((id, entry)), "{} is given again", entry);
                }
            }
            // As it is written down and read again: by the file, a copy of it and an export.
            let kept = serde_json::to_string(&desk.book).unwrap();
            desk.book = Book::load(serde_json::from_str::<Snapshot>(&kept).unwrap()).unwrap();
        }
    }
}

/// The numbers of the lines of a profile.
fn entries(desk: &Desk, id: Id) -> Vec<u32> {
    let person = desk.book.person(id).into_iter().flat_map(|one| {
        let roles = one.roles.iter().map(|one| one.entry);
        roles.chain(one.facts.iter().map(|one| one.entry))
    });
    let organization = desk.book.organization(id).into_iter();
    let facts = organization.flat_map(|one| one.facts.iter().map(|one| one.entry));
    person.chain(facts).collect()
}
