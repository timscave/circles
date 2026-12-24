//! The service around the operations: who may do what, dry runs, retries, versions and the news.

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use circles_commands::{Caller, Clock, Commands, Published};
use circles_core::{Book, Id};
use circles_ops::{Code, Problem};
use serde_json::{Value, json};
use tempfile::TempDir;

struct Desk {
    commands: Commands,
    path: PathBuf,
    _folder: TempDir,
}

fn desk() -> Desk {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("circles.db");
    let clock = Clock::fixed("2026-12-22T14:30".parse().unwrap());
    Desk {
        commands: Commands::open(&path, clock).unwrap(),
        path,
        _folder: folder,
    }
}

impl Desk {
    fn call(&self, name: &str, input: Value) -> Value {
        self.commands.call(name, input, Caller::Owner).unwrap()
    }

    fn refused(&self, name: &str, input: Value, caller: Caller) -> Problem {
        self.commands.call(name, input, caller).unwrap_err()
    }

    /// An agent and its key.
    fn agent(&self, may: &str) -> (Caller, Id, String) {
        let made = self.call("add_agent", json!({ "name": may, "may": may }));
        let id = made["record"].as_i64().unwrap();
        let key = made["key"].as_str().unwrap().to_owned();
        (Caller::Agent(id), id, key)
    }

    fn people(&self) -> usize {
        self.commands.look(|book| book.people().len())
    }
}

#[test]
fn a_dry_run_says_what_a_write_would_do_and_changes_nothing() {
    let desk = desk();
    desk.call("add_circle", json!({ "name": "Clients", "every": 30 }));
    let before = desk.commands.look(Book::clone);
    let input = json!({ "name": "Lea Petit", "circles": ["Clients"] });
    let mut dry = input.clone();
    dry["dry_run"] = json!(true);
    dry["patch"] = json!(true);
    let trial = desk.call("add_person", dry);
    assert_eq!(trial["did"], "Added Lea Petit.");
    assert_eq!(trial["next_contacts"][0]["after"], "2027-01-21");
    assert_eq!(trial["next_contacts"][0]["before"], Value::Null);
    assert_eq!(trial["record"], Value::Null, "it has no number yet");
    assert_eq!(trial["patch"].as_array().unwrap().len(), 1);
    assert_eq!(desk.commands.look(Book::clone), before);

    let done = desk.call("add_person", input);
    assert_eq!(done["next_contacts"], trial["next_contacts"]);
    assert_eq!(done["version"], 2);
    assert!(done.get("patch").is_none());
}

#[test]
fn a_new_address_book_starts_with_circles_and_keeps_what_he_makes_of_them() {
    let desk = desk();
    desk.commands.start().unwrap();
    let names = || {
        let circles = |book: &Book| {
            book.circles()
                .map(|one| one.name.clone())
                .collect::<Vec<_>>()
        };
        desk.commands.look(circles)
    };
    assert_eq!(names().len(), 6);
    for name in names() {
        desk.call("delete_circle", json!({ "circle": name }));
    }
    desk.commands.start().unwrap();
    assert_eq!(names(), [""; 0]);
}

#[test]
fn the_same_key_twice_writes_once() {
    let desk = desk();
    let input = json!({ "name": "Lea Petit", "idempotency_key": "one" });
    let first = desk.call("add_person", input.clone());
    assert_eq!(desk.call("add_person", input), first);
    assert_eq!(desk.people(), 1);
    let other = json!({ "name": "Tom Weiss", "idempotency_key": "one" });
    let refused = desk.refused("add_person", other.clone(), Caller::Owner);
    assert_eq!(refused.code, Code::Invalid);
    // Another caller has keys of its own.
    let (agent, ..) = desk.agent("read_and_record");
    desk.commands.call("add_person", other, agent).unwrap();
    assert_eq!(desk.people(), 2);
}

#[test]
fn a_write_based_on_an_old_version_is_refused_when_what_it_touches_changed() {
    let desk = desk();
    let lea = desk.call("add_person", json!({ "name": "Lea Petit" }));
    let tom = desk.call("add_person", json!({ "name": "Tom Weiss" }));
    let seen = tom["version"].clone();
    desk.call(
        "edit_person",
        json!({ "person": lea["record"], "city": "Lyon" }),
    );
    let edit = |id: &Value| json!({ "person": id, "city": "Graz", "based_on": seen });
    desk.call("edit_person", edit(&tom["record"]));
    let refused = desk.refused("edit_person", edit(&lea["record"]), Caller::Owner);
    assert_eq!(refused.code, Code::Stale);
    assert!(refused.message.contains("Lea Petit"), "{refused}");
}

#[test]
fn an_agent_adds_and_does_no_more() {
    let desk = desk();
    let lea = desk.call("add_person", json!({ "name": "Lea Petit" }))["record"].clone();
    let (writer, id, _) = desk.agent("read_and_record");
    let (reader, ..) = desk.agent("read_only");
    let talk = json!({ "with": [lea], "how": "call" });
    desk.commands
        .call("log_conversation", talk.clone(), writer)
        .unwrap();
    let mark = desk
        .commands
        .look(|book| book.conversations().next().unwrap().mark);
    assert_eq!(mark.unwrap().agent, id);

    let code = |name, input, caller| desk.refused(name, input, caller).code;
    assert_eq!(
        code("log_conversation", talk.clone(), reader),
        Code::Forbidden
    );
    let edit = json!({ "person": lea, "city": "Lyon" });
    assert_eq!(code("edit_person", edit, writer), Code::Forbidden);
    let delete = json!({ "person": lea, "dry_run": true });
    assert_eq!(code("delete_person", delete, writer), Code::Forbidden);
    desk.commands.call("get_today", json!({}), reader).unwrap();

    desk.call("pause_agent", json!({ "agent": id }));
    assert_eq!(code("get_today", json!({}), writer), Code::Forbidden);
    desk.call("resume_agent", json!({ "agent": id }));
    desk.commands
        .call("log_conversation", talk, writer)
        .unwrap();
}

#[test]
fn a_key_is_shown_once_and_dies_with_its_agent() {
    let desk = desk();
    let made = desk.call(
        "add_agent",
        json!({ "name": "Scribe", "may": "read_only", "idempotency_key": "k" }),
    );
    let key = made["key"].as_str().unwrap().to_owned();
    let again = desk.call(
        "add_agent",
        json!({ "name": "Scribe", "may": "read_only", "idempotency_key": "k" }),
    );
    assert!(again.get("key").is_none());
    assert_eq!(
        desk.commands.agent_of(&key).unwrap().unwrap().name,
        "Scribe"
    );
    assert!(desk.commands.agent_of("circles_other").unwrap().is_none());
    let more = json!({ "agent": made["record"], "may": "read_and_record" });
    desk.call("edit_agent", more);
    let agent = desk.commands.agent_of(&key).unwrap().unwrap();
    assert_eq!(agent.may, circles_core::Access::ReadAndRecord);
    desk.call("remove_agent", json!({ "agent": made["record"] }));
    assert!(desk.commands.agent_of(&key).unwrap().is_none());
    // It is in no file but as a hash.
    for ending in ["", "-wal"] {
        let file = std::fs::read(format!("{}{ending}", desk.path.display())).unwrap();
        assert!(!file.windows(key.len()).any(|part| part == key.as_bytes()));
    }
}

#[test]
fn whoever_follows_gets_every_change_once_and_in_order() {
    let desk = desk();
    let heard: Arc<Mutex<Vec<Published>>> = Arc::default();
    let hears = Arc::clone(&heard);
    desk.commands
        .follow(move |one| hears.lock().unwrap().push(one));
    std::thread::scope(|scope| {
        for writer in 0..4 {
            let commands = &desk.commands;
            scope.spawn(move || {
                for at in 0..10 {
                    let input = json!({ "name": format!("Person {writer} {at}") });
                    commands.call("add_person", input, Caller::Owner).unwrap();
                }
            });
        }
    });
    let heard = heard.lock().unwrap();
    let versions: Vec<u64> = heard.iter().map(|one| one.version).collect();
    assert_eq!(versions, (1..=40).collect::<Vec<_>>());
    let mut book = Book::default();
    for one in heard.iter() {
        book.apply(&one.patch).unwrap();
    }
    desk.commands
        .look(|real| assert!(real.people().eq(book.people())));
    // Who comes back later gets the same from the file.
    assert_eq!(desk.commands.missed(35).unwrap().unwrap(), heard[35..]);
    assert_eq!(desk.commands.missed(41).unwrap(), None);
    assert_eq!(desk.commands.check().unwrap().problems, [""; 0]);
}

#[test]
fn what_is_refused_leaves_nothing_behind() {
    let desk = desk();
    let version = || desk.commands.look(|book| book.version);
    let input = json!({ "new_people": ["Lea Petit"], "how": "call", "kept": [99] });
    let refused = desk.refused("log_conversation", input, Caller::Owner);
    assert_eq!(refused.code, Code::NotFound);
    assert_eq!((desk.people(), version()), (0, 0));
    let refused = desk.refused("no_such", json!({}), Caller::Owner);
    assert_eq!(refused.code, Code::NotFound);
}
