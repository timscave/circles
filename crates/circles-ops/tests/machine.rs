//! Long random sequences of writes. After each one the address book is sound, every read answers,
//! the counts agree with the lists, and the change can be taken back.
mod common;

use circles_core::Id;
use common::{Desk, desk};
use proptest::prelude::*;
use proptest::sample::Index;
use serde_json::{Value, json};

#[derive(Clone, Debug)]
struct Step {
    write: usize,
    at: [Index; 3],
    number: i32,
    yes: bool,
    agent: bool,
    /// Days that pass before it.
    days: u8,
}

fn steps() -> impl Strategy<Value = Vec<Step>> {
    let step = (
        0usize..200,
        any::<[Index; 3]>(),
        -30i32..60,
        any::<bool>(),
        prop::bool::weighted(0.3),
        0u8..3,
    );
    let step = step.prop_map(|(write, at, number, yes, agent, days)| Step {
        write,
        at,
        number,
        yes,
        agent,
        days,
    });
    prop::collection::vec(step, 1..60)
}

fn any_of(at: Index, ids: impl Iterator<Item = Id>) -> Option<Id> {
    let ids: Vec<Id> = ids.collect();
    (!ids.is_empty()).then(|| *at.get(&ids))
}

const NAMES: [&str; 6] = [
    "Lea Petit",
    "Tom Weiss",
    "Nora Blum",
    "Paul Vidal",
    "Ida Sand",
    "Max Roy",
];
const PLACES: [&str; 3] = ["Northwind Mills", "Harbour Supply", "West College"];

/// The write a step stands for, if there is something for it to work on.
fn write(desk: &Desk, step: &Step) -> Option<(&'static str, Value)> {
    let book = &desk.book;
    let [a, b, c] = step.at;
    let (yes, days) = (step.yes, step.number);
    let day = desk.now.date.shifted(days);
    let past = desk.now.date.shifted(-days.abs());
    let person = any_of(a, book.people().map(|one| one.id));
    let other = any_of(b, book.people().map(|one| one.id));
    let with: Vec<Id> = person.into_iter().chain(other).collect();
    let organization = any_of(b, book.organizations().map(|one| one.id));
    let conversation = any_of(a, book.conversations().map(|one| one.id));
    let promise = any_of(a, book.promises().map(|one| one.id));
    let thread = any_of(c, book.threads().map(|one| one.id));
    let event = any_of(a, book.events().map(|one| one.id));
    let circle = any_of(c, book.circles().map(|one| one.id));
    let place = PLACES[b.index(PLACES.len())];
    let write = match step.write % 30 {
        0 | 1 => (
            "add_person",
            json!({ "name": NAMES[a.index(NAMES.len())], "another": yes, "organization": place,
                    "circles": circle.into_iter().collect::<Vec<_>>(), "new_organization": true }),
        ),
        2 => (
            "edit_person",
            json!({ "person": person?, "role": "Buyer", "organization": organization }),
        ),
        3 => (
            "set_rhythm",
            json!({ "person": person?, "every": yes.then_some(days.unsigned_abs()) }),
        ),
        4 => ("wait_a_week", json!({ "person": person? })),
        5 => ("delete_person", json!({ "person": person? })),
        6 => (
            "add_role",
            json!({ "person": person?, "title": "Clerk", "organization": organization }),
        ),
        7 => (
            "add_fact",
            json!({ "person": person?, "kind": "keep_in_mind", "text": format!("Note {days}") }),
        ),
        8 => (
            "remove_entry",
            json!({ "person": person?, "entry": 1 + c.index(3) }),
        ),
        9 => (
            "set_birthday",
            json!({ "person": person?, "birthday": if yes { json!("02-29") } else { Value::Null } }),
        ),
        10 => (
            "delete_organization",
            json!({ "organization": organization? }),
        ),
        11..=14 => (
            "log_conversation",
            json!({ "with": with, "how": "call", "on": past, "said": "A word.", "thread": thread,
                    "event": event.filter(|_| yes),
                    "kept": promise.into_iter().filter(|_| !yes).collect::<Vec<_>>(),
                    "promises": [{ "what": "A list", "owes": "you", "person": person?, "due": day }] }),
        ),
        15 => (
            "edit_conversation",
            json!({ "conversation": conversation?, "on": past, "with": with }),
        ),
        16 => (
            "remove_conversation",
            json!({ "conversation": conversation? }),
        ),
        17 => (
            "add_promise",
            json!({ "what": "A price", "owes": "them", "with": with, "thread": thread }),
        ),
        18 => ("keep_promise", json!({ "promise": promise? })),
        19 => ("reopen_promise", json!({ "promise": promise? })),
        20 => (
            "edit_promise",
            json!({ "promise": promise?, "due": yes.then_some(day) }),
        ),
        21 => (
            "start_thread",
            json!({ "title": "Spring supply", "with": with, "every": yes.then_some(7),
                                       "organization": organization }),
        ),
        22 => (
            "close_thread",
            json!({ "thread": thread?, "outcome": "dropped" }),
        ),
        23 | 24 => (
            "add_event",
            json!({ "what": "Lunch", "with": with, "on": day, "thread": thread,
                                         "at": yes.then_some("12:30") }),
        ),
        25 => ("event_did_not_happen", json!({ "event": event? })),
        26 => ("remove_event", json!({ "event": event? })),
        27 => ("delete_circle", json!({ "circle": circle? })),
        28 => ("mark_checked", json!({})),
        _ => (
            "remove_recorded",
            json!({ "record": book.unchecked().next()?.1 }),
        ),
    };
    Some(write)
}

fn reads_agree(desk: &Desk) {
    let today = desk.ask("get_today", json!({ "limit": 5000 }));
    let counts = &today["counts"];
    let contacts = today["to_contact"].as_array().unwrap().len();
    assert_eq!(counts["to_contact"], contacts);
    assert_eq!(
        counts["beside_today"].as_u64(),
        counts["to_contact"]
            .as_u64()
            .zip(counts["to_meet"].as_u64())
            .map(|(a, b)| a + b)
    );
    let people = desk.ask("list_people", json!({ "limit": 5000 }));
    assert_eq!(people["total"], desk.book.people().len());
    let promises = desk.ask("list_promises", json!({ "limit": 5000 }));
    assert_eq!(promises["open"], desk.book.open_promises().count());
    for one in desk.book.people() {
        desk.ask("get_person", json!({ "person": one.id }));
    }
    for one in desk.book.organizations() {
        desk.ask("get_organization", json!({ "organization": one.id }));
    }
    for one in desk.book.threads() {
        desk.ask("get_thread", json!({ "thread": one.id }));
    }
    for one in desk.book.events() {
        desk.ask("get_event", json!({ "event": one.id }));
    }
    for one in desk.book.conversations() {
        desk.ask("get_conversation", json!({ "conversation": one.id }));
    }
    let (open, closed) = (desk.book.open_promises(), desk.book.closed_promises());
    for one in open.chain(closed) {
        desk.ask("get_promise", json!({ "promise": one.id }));
    }
    for view in ["week", "month", "list"] {
        desk.ask("get_calendar", json!({ "view": view }));
    }
    for organizations in [false, true] {
        let network = desk.ask("get_network", json!({ "organizations": organizations }));
        let count = |what: &str| {
            let weights = network[what].as_object().unwrap().values();
            let links = weights.map(|links| links.as_array().unwrap().len());
            links.sum::<usize>()
        };
        let places = if organizations { count("places") } else { 0 };
        let each = desk.book.people().map(|one| {
            let input = json!({ "person": one.id, "organizations": organizations });
            desk.ask("list_links", input)["links"]
                .as_array()
                .unwrap()
                .len()
        });
        let forces = desk.ask("list_forces", json!({ "organizations": organizations }));
        let people = forces["people"].as_array().unwrap().iter();
        let links: i64 = people.map(|one| one["links"].as_i64().unwrap()).sum();
        assert_eq!(links, i64::try_from(2 * count("links") + places).unwrap());
        // A link of two people is in the list of both.
        assert_eq!(each.sum::<usize>(), 2 * count("links") + places);
    }
    desk.ask("list_conversations", json!({}));
    desk.ask("list_threads", json!({}));
    desk.ask("list_organizations", json!({}));
    desk.ask("search", json!({ "text": "a" }));
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 96, ..ProptestConfig::default() })]

    #[test]
    fn any_sequence_of_writes_leaves_a_sound_address_book(steps in steps()) {
        let mut desk = desk();
        let agent = desk.as_agent();
        for step in &steps {
            desk.now.date = desk.now.date.shifted(i32::from(step.days));
            let Some((name, input)) = write(&desk, step) else { continue };
            let kind = circles_ops::write(name).unwrap().definition.kind;
            desk.agent = (step.agent && kind.is_for_agents()).then_some(agent);
            let before = desk.records();
            let Ok(plan) = desk.try_tell(name, input) else { continue };
            let after = desk.records();
            prop_assert_ne!(&before, &after, "{} said it did something", name);
            desk.book.take_back(&plan.changes);
            prop_assert_eq!(&desk.records(), &before, "{} taken back", name);
            desk.book.apply(&plan.changes).unwrap();
            prop_assert_eq!(&desk.records(), &after);
            desk.book.check().unwrap();
            if desk.agent.is_some() {
                prop_assert!(desk.book.unchecked().count() > 0, "{} by an agent", name);
            }
        }
        reads_agree(&desk);
    }
}
