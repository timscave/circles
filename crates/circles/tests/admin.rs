//! The commands that look after the address book, with a server and without one.

mod common;

use common::{Circles, Serving};
use serde_json::{Value, json};

impl Circles {
    fn json(&self, args: &[&str]) -> Value {
        let mut all = args.to_vec();
        all.push("--json");
        let said = self.run(&all);
        assert_eq!(said.code, 0, "{args:?}: {said:?}");
        serde_json::from_str(&said.out).unwrap()
    }
}

fn person(serving: &Serving, name: &str) -> Value {
    serving.send("POST", "/v1/people", &json!({ "name": name }))
}

#[test]
fn every_command_answers_in_json_with_a_server_and_without() {
    let circles = Circles::new();
    assert_eq!(circles.run(&["status"]).code, 1, "there is nothing yet");
    let made = circles.json(&["init"]);
    assert!(
        made["did"]
            .as_str()
            .unwrap()
            .starts_with("Made an address book")
    );
    let again = circles.json(&["init"]);
    assert!(again["did"].as_str().unwrap().contains("already"));

    let serving = circles.serve();
    person(&serving, "Lea Petit");
    let ask_all = || {
        let status = circles.json(&["status"]);
        assert_eq!(status["counts"]["people"], 1);
        assert_eq!(circles.json(&["check"])["fine"], true);
        let log = circles.json(&["log", "--limit", "1"]);
        assert_eq!(log["changes"].as_array().unwrap().len(), 1);
        circles.json(&["agents"]);
        let backup = circles.json(&["backup"]);
        assert_eq!(
            backup["text"],
            "Every night, on this PC. Last one today 14:30."
        );
        for command in ["status", "check", "log", "agents", "backup"] {
            let said = circles.run(&[command]);
            assert!(said.code == 0 && !said.out.trim().is_empty(), "{said:?}");
        }
        status["server"].clone()
    };
    assert_eq!(ask_all()["pid"], serving.address.pid);
    drop(serving);
    assert_eq!(ask_all(), Value::Null);
    circles.json(&["migrate"]);
}

#[test]
fn an_agent_can_be_added_and_shut_out_from_the_command_line() {
    let circles = Circles::new();
    let serving = circles.serve();
    let made = circles.json(&["agents", "add", "Helper", "--read-only"]);
    assert!(made["key"].as_str().unwrap().starts_with("circles_"));
    let said = circles.run(&["agents", "add", "Another"]);
    assert!(said.out.contains("circles_"), "the key is shown: {said:?}");
    drop(serving);
    let number = made["record"].to_string();
    circles.json(&["agents", "pause", &number]);
    let said = circles.run(&["agents"]).out;
    assert!(said.contains("Helper: reads only, paused"), "{said}");
    circles.json(&["agents", "remove", &number]);
    let left = circles.json(&["agents"]);
    assert_eq!(left["agents"].as_array().unwrap().len(), 1);
}

#[test]
fn an_export_holds_every_record_and_no_key() {
    let circles = Circles::new();
    circles.json(&["seed"]);
    let key = circles.json(&["agents", "add", "Helper"])["key"].clone();
    let counts = circles.json(&["status"])["counts"].clone();
    circles.json(&["export", "--to", "all.json"]);
    let file = circles.data().with_file_name("all.json");
    let text = std::fs::read_to_string(&file).unwrap();
    let whole: Value = serde_json::from_str(&text).unwrap();
    for (name, count) in counts.as_object().unwrap() {
        let records = whole["address_book"][name].as_array().unwrap();
        assert_eq!(json!(records.len()), *count, "{name}");
    }
    let key = key.as_str().unwrap();
    assert!(!text.contains(key) && !text.contains("\"hash\""));
    // Nor is it in the file itself.
    let kept = std::fs::read(circles.file("circles.db")).unwrap();
    let secret = key.strip_prefix("circles_").unwrap().as_bytes();
    assert!(!kept.windows(secret.len()).any(|part| part == secret));

    let _serving = circles.serve();
    assert_eq!(
        circles.run(&["export", "--to", "all.json"]).code,
        1,
        "never over a file"
    );
    let shown = circles.run(&["export", "--to", "-"]);
    assert_eq!(shown.out, text, "the same through the server");
}

#[test]
fn a_check_that_finds_something_says_what_and_exits_with_4() {
    let circles = Circles::new();
    circles.json(&["seed"]);
    let file = rusqlite::Connection::open(circles.file("circles.db")).unwrap();
    let changed = file
        .execute(
            "UPDATE records SET data = json_set(data, '$.city', 'Nowhere')
             WHERE id = (SELECT min(id) FROM records WHERE entity = 'person')",
            [],
        )
        .unwrap();
    assert_eq!(changed, 1);
    drop(file);
    let said = circles.run(&["check"]);
    assert_eq!(said.code, 4, "{said:?}");
    assert!(said.out.contains("is not what the changes say"), "{said:?}");
}

#[test]
fn a_copy_can_be_put_back_and_what_it_replaces_stays() {
    let circles = Circles::new();
    let serving = circles.serve();
    person(&serving, "Lea Petit");
    let copies = circles.json(&["backup"])["copies"].clone();
    let name = copies[0]["name"].as_str().unwrap();
    assert_eq!(name, "circles-2026-12-22-1430.db");
    person(&serving, "Tom Weiss");
    assert_eq!(circles.run(&["restore", name]).code, 3, "the server has it");
    drop(serving);
    let put = circles.json(&["restore", name]);
    assert_eq!(circles.json(&["status"])["counts"]["people"], 1);
    let kept = circles.file("backups/replaced-circles-2026-12-22-1430.db");
    assert!(kept.exists(), "{put}");
    circles.json(&["restore", kept.to_str().unwrap()]);
    assert_eq!(circles.json(&["status"])["counts"]["people"], 2);
    assert_eq!(circles.json(&["check"])["fine"], true);
    assert_eq!(circles.run(&["restore", "circles.toml"]).code, 1);
}

#[test]
fn the_settings_are_read_and_a_mistake_is_named() {
    let circles = Circles::new();
    circles.json(&["init"]);
    std::fs::write(circles.file("circles.toml"), "[backups]\nkeep = 1").unwrap();
    let serving = circles.serve();
    person(&serving, "Lea Petit");
    drop(serving);
    std::fs::write(circles.file("circles.toml"), "[backup]").unwrap();
    let said = circles.run(&["serve"]);
    assert_eq!(said.code, 2);
    assert!(said.err.contains("circles.toml"), "{said:?}");
}
