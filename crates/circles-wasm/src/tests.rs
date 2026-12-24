//! The page and the stand-in for the server, against the server itself. What any order of writes and
//! answers does to a page is held by `ui/src/store/store.property.test.ts`.

use circles_commands::{Caller, Clock, Commands};
use circles_core::sample::{SMALL, generate};
use circles_core::{Book, Moment};
use serde_json::{Value, json};

use crate::{State, call};

const NOW: &str = "2026-12-22T14:30";

fn ask(state: &mut State, question: &Value) -> Value {
    serde_json::from_slice(&call(state, question.to_string().as_bytes())).unwrap()
}

fn data(state: &mut State, question: &Value) -> Value {
    let mut answer = ask(state, question);
    assert_eq!(answer.get("problem"), None, "{question}");
    answer["data"].take()
}

/// What `ask` gives, in the shape of `call`.
fn said(answer: &Value) -> Value {
    match answer.get("data") {
        Some(data) => json!({ "ok": data }),
        None => json!({ "problem": answer["problem"] }),
    }
}

/// A page and its stand-in, on a generated address book.
fn opened() -> State {
    let mut state = State::default();
    let open = json!({ "now": NOW, "sample": "small", "fixed": true });
    data(&mut state, &json!({ "stand_in": { "open": open } }));
    let snapshot = data(&mut state, &json!({ "stand_in": "snapshot" }));
    data(&mut state, &json!({ "load": snapshot }));
    state
}

/// Writes of each sort, some of them refused.
fn writes() -> Vec<(&'static str, Value)> {
    let lea = "Lea Petit";
    vec![
        ("add_circle", json!({ "name": "Work", "every": 30 })),
        ("add_circle", json!({ "name": "work" })),
        (
            "add_person",
            json!({ "name": lea, "circles": ["Work"], "organization": "North Press" }),
        ),
        ("add_person", json!({ "name": "lea petit" })),
        (
            "log_conversation",
            json!({
                "with": [lea], "new_people": ["Tom Weiss"], "how": "call", "said": "About the hall.",
                "promises": [{ "owes": "you", "what": "Send the plan", "person": lea }],
            }),
        ),
        (
            "add_promise",
            json!({ "with": [lea], "owes": "them", "what": "A price" }),
        ),
        (
            "start_thread",
            json!({ "title": "The concert", "with": [lea], "every": 7 }),
        ),
        (
            "set_birthday",
            json!({ "person": "Tom Weiss", "birthday": "12-24" }),
        ),
        ("wait_a_week", json!({ "person": lea })),
        (
            "log_conversation",
            json!({ "with": [lea, "Tom Weiss"], "how": "email", "said": "The same day." }),
        ),
        ("add_circle", json!({ "name": "Garden" })),
        (
            "add_event",
            json!({ "what": "Lunch", "with": ["Tom Weiss"], "on": "2026-12-23", "at": "12:30" }),
        ),
        ("delete_person", json!({ "person": "Nobody Here" })),
        ("no_such_thing", json!({})),
    ]
}

/// The same, with every number above `last` or below zero called new.
fn unnumbered(mut value: Value, last: i64) -> Value {
    match &mut value {
        Value::Number(number) => {
            if number.as_i64().is_some_and(|id| id < -999_999 || id > last) {
                return "new".into();
            }
            if number.is_f64() {
                // The share of a ring, which loses its last digit on its way through a text.
                return format!("{:.6}", number.as_f64().unwrap_or_default()).into();
            }
        }
        Value::Array(all) => {
            for one in all {
                *one = unnumbered(one.take(), last);
            }
        }
        Value::Object(fields) => {
            for one in fields.values_mut() {
                *one = unnumbered(one.take(), last);
            }
        }
        _ => {}
    }
    value
}

const READS: [&str; 7] = [
    "get_today",
    "list_circles",
    "list_conversations",
    "list_organizations",
    "list_people",
    "list_promises",
    "list_threads",
];

#[test]
fn the_stand_in_and_the_page_do_what_the_server_does() {
    let folder = tempfile::tempdir().unwrap();
    let now: Moment = NOW.parse().unwrap();
    let clock = Clock::fixed(now);
    let server = Commands::open(&folder.path().join("circles.db"), clock).unwrap();
    server
        .fill("A sample.", &generate(now.date, SMALL))
        .unwrap();
    let mut page = opened();
    let (mut done, mut refused) = (0, 0);
    let days = |result: &Value| -> Vec<Value> {
        let all = result["next_contacts"].as_array().unwrap().iter();
        all.map(|one| json!([one["name"], one["before"], one["after"], one["text"]]))
            .collect()
    };
    for (at, (name, input)) in writes().into_iter().enumerate() {
        let last = server.look(Book::last_id);
        let mut sent = input.clone();
        sent["patch"] = true.into();
        let there = match server.call(name, sent.clone(), Caller::Owner) {
            Ok(result) => json!({ "ok": result }),
            Err(problem) => json!({ "problem": problem }),
        };
        let stand_in = json!({ "write": { "call": { "name": name, "input": sent } } });
        let stand_in = said(&ask(&mut page, &json!({ "stand_in": stand_in })));
        assert_eq!(stand_in, there, "{name} {input}");

        let write = json!({ "number": at + 1, "call": { "name": name, "input": input } });
        let shown = said(&ask(&mut page, &json!({ "write": write })));
        if let Some(problem) = there.get("problem") {
            assert_eq!(&shown["problem"], problem, "{name} {input}");
            refused += 1;
            continue;
        }
        let (shown, there) = (&shown["ok"]["result"], &there["ok"]);
        assert_eq!(shown["did"], there["did"]);
        assert_eq!(shown["notes"], there["notes"]);
        assert_eq!(days(shown), days(there), "{name} {input}");
        // Every list is already in the order it will have.
        for read in READS {
            let here = data(&mut page, &json!({ "read": { "name": read } }));
            let there = server.call(read, json!({}), Caller::Owner).unwrap();
            let (here, there) = (unnumbered(here, last), unnumbered(there, last));
            assert_eq!(here, there, "{read} after {name} {input}");
        }
        let number = at + 1;
        data(&mut page, &json!({ "send": { "number": number } }));
        data(
            &mut page,
            &json!({ "done": { "number": number, "result": there } }),
        );
        let held = data(&mut page, &json!("held"));
        let there = server.look(|book| json!(book));
        assert_eq!(held["shown"], there, "{name} {input}");
        assert_eq!(held["confirmed"], there);
        done += 1;
    }
    assert!(done > 7 && refused > 3, "{done} done, {refused} refused");
}

#[test]
fn a_preview_changes_nothing() {
    let mut page = opened();
    let before = data(&mut page, &json!("held"));
    for (name, input) in writes() {
        ask(
            &mut page,
            &json!({ "preview": { "name": name, "input": input } }),
        );
    }
    let log = json!({ "with": ["Ada Abel"], "how": "call", "said": "Hello." });
    let preview = json!({ "preview": { "name": "log_conversation", "input": log } });
    let would = data(&mut page, &preview);
    assert_eq!(would["dry_run"], true);
    assert_eq!(would["next_contacts"][0]["name"], "Ada Abel");
    assert_eq!(data(&mut page, &json!("held")), before);
}

#[test]
fn an_entry_with_no_number_yet_is_never_taken_for_another() {
    let mut page = opened();
    let ada = "Ada Abel";
    let fact = |text: &str| json!({ "person": ada, "kind": "interest", "text": text });
    let write = |page: &mut State, number: i64, name: &str, input: Value| {
        let write = json!({ "number": number, "call": { "name": name, "input": input } });
        data(page, &json!({ "write": write }));
    };
    let there = |page: &mut State, name: &str, mut input: Value| {
        input["patch"] = true.into();
        let write = json!({ "call": { "name": name, "input": input } });
        data(page, &json!({ "stand_in": { "write": write } }))
    };
    let entry = |page: &mut State, text: &str| {
        let held = data(page, &json!("held"));
        let people = held["shown"]["people"].as_array().unwrap();
        let one = people.iter().find(|one| one["name"] == ada).unwrap();
        let mut facts = one["facts"].as_array().unwrap().iter();
        let found = facts.find(|fact| fact["text"] == text)?;
        found["entry"].as_i64()
    };
    let send = |number: i64| json!({ "send": { "number": number } });

    // An agent adds one before his arrives, and takes the number his would have had.
    write(&mut page, 1, "add_fact", fact("His."));
    let theirs = there(&mut page, "add_fact", fact("Theirs."));
    let early = entry(&mut page, "His.").unwrap();
    let edit = json!({ "person": ada, "entry": early, "text": "His, again." });
    write(&mut page, 2, "edit_fact", edit);
    let refused = ask(&mut page, &send(2));
    assert_eq!(refused["problem"]["code"], "refused");

    let sent = data(&mut page, &send(1));
    let result = there(&mut page, "add_fact", sent);
    let done = json!({ "done": { "number": 1, "result": result } });
    data(&mut page, &done);
    let sent = data(&mut page, &send(2));
    let result = there(&mut page, "edit_fact", sent);
    let done = json!({ "done": { "number": 2, "result": result } });
    data(&mut page, &done);
    let change = json!({ "version": theirs["version"], "patch": theirs["patch"] });
    data(&mut page, &json!({ "change": change }));
    assert!(entry(&mut page, "Theirs.").is_some());
    let real = entry(&mut page, "His, again.").unwrap();
    assert_ne!(real, early);

    // A form that was opened before the answer knows it by its first number.
    let remove = json!({ "person": ada, "entry": early });
    write(&mut page, 3, "remove_entry", remove);
    assert!(entry(&mut page, "Theirs.").is_some());
    assert_eq!(entry(&mut page, "His, again."), None);
    assert_eq!(data(&mut page, &send(3))["entry"], real);
}

#[test]
fn a_question_that_cannot_be_read_is_answered() {
    let answer = ask(&mut State::default(), &json!({ "no": "such question" }));
    assert_eq!(answer["problem"]["code"], "invalid");
}
