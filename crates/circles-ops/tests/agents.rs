//! What agents record, and what he does with it.
mod common;

use circles_ops::Code;
use common::desk;
use serde_json::json;

#[test]
fn what_an_agent_records_carries_its_name_until_it_is_checked() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let scribe = desk.as_agent();
    let talk = desk.id(
        "log_conversation",
        json!({ "with": [lea], "how": "call", "said": "Prices.",
                "promises": [{ "what": "Send the plan", "owes": "you" }] }),
    );
    let mark = desk.book.conversation(talk).unwrap().mark.unwrap();
    assert!(mark.agent == scribe && !mark.checked);
    desk.as_him();
    let today = desk.ask("get_today", json!({}));
    let recorded = today["recorded"].as_array().unwrap();
    assert_eq!(
        recorded.len(),
        1,
        "a conversation and its promise are one line"
    );
    assert_eq!(recorded[0]["agent"], "Scribe");

    // Checking the line checks what came with it.
    desk.tell("mark_checked", json!({ "records": [talk] }));
    assert_eq!(desk.book.unchecked().count(), 0);
    let mark = desk.book.conversation(talk).unwrap().mark.unwrap();
    assert!(mark.checked, "its name stays");
    assert_eq!(desk.code("mark_checked", json!({})), Code::Refused);
}

#[test]
fn removing_what_was_recorded_puts_everything_back() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let promise = desk.id(
        "add_promise",
        json!({ "what": "A list", "owes": "you", "with": [lea] }),
    );
    let scribe = desk.as_agent();
    let before = desk.records();
    let talk = desk.id(
        "log_conversation",
        json!({ "with": [lea], "how": "call", "kept": [promise],
                "promises": [{ "what": "Send the plan", "owes": "you" }] }),
    );
    desk.as_him();
    desk.tell("remove_recorded", json!({ "record": talk }));
    assert_eq!(desk.records(), before);

    desk.agent = Some(scribe);
    desk.tell("add_role", json!({ "person": lea, "title": "Buyer" }));
    desk.tell(
        "set_birthday",
        json!({ "person": lea, "birthday": "03-14" }),
    );
    let nora = desk.id("add_person", json!({ "name": "Nora Blum" }));
    desk.as_him();
    desk.tell("remove_recorded", json!({ "record": lea }));
    desk.tell("remove_recorded", json!({ "record": nora }));
    let mut after = desk.records();
    let last = after.people[0].last_entry.take();
    assert_eq!(after, before);
    assert_eq!(last, Some(1), "the number of the role is not given again");
    assert_eq!(
        desk.code("remove_recorded", json!({ "record": lea })),
        Code::Refused
    );
}

#[test]
fn someone_added_with_a_conversation_is_one_line_with_it() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let scribe = desk.as_agent();
    let before = desk.records();
    let talk = desk.id(
        "log_conversation",
        json!({ "with": [lea], "new_people": ["Nora Blum", "Ivo Lund"], "how": "call",
                "promises": [{ "what": "Send the plan", "owes": "you", "person": "Nora Blum" }] }),
    );
    desk.as_him();
    let today = desk.ask("get_today", json!({}));
    let recorded = today["recorded"].as_array().unwrap();
    assert_eq!(recorded.len(), 1, "{recorded:?}");
    assert_eq!(recorded[0]["news"][0], "New person: Nora Blum");
    desk.tell("remove_recorded", json!({ "record": talk }));
    assert_eq!(desk.records(), before);

    desk.agent = Some(scribe);
    let sofie = desk.id(
        "add_person",
        json!({ "name": "Sofie Holm", "conversation": { "how": "call", "said": "Met." } }),
    );
    desk.as_him();
    let today = desk.ask("get_today", json!({}));
    let line = &today["recorded"][0];
    assert_eq!(line["entity"], "conversation");
    assert_eq!(line["news"], json!(["New person"]));
    desk.tell("mark_checked", json!({ "records": [line["id"]] }));
    assert_eq!(desk.book.unchecked().count(), 0);
    assert!(desk.book.person(sofie).is_some());
}

#[test]
fn his_edit_checks_what_he_edited() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    desk.as_agent();
    desk.tell("add_role", json!({ "person": lea, "title": "Buyer" }));
    let event = desk.id(
        "add_event",
        json!({ "what": "Lunch", "with": [lea], "on": "2027-01-05" }),
    );
    desk.as_him();
    desk.tell(
        "edit_person",
        json!({ "person": lea, "role": "Head of buying" }),
    );
    desk.tell("edit_event", json!({ "event": event, "at": "12:30" }));
    assert_eq!(desk.book.unchecked().count(), 0);
}

#[test]
fn an_agent_does_not_change_a_birthday() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    desk.tell(
        "set_birthday",
        json!({ "person": lea, "birthday": "03-14" }),
    );
    desk.as_agent();
    let other = json!({ "person": lea, "birthday": "03-15" });
    assert_eq!(desk.code("set_birthday", other.clone()), Code::Refused);
    desk.as_him();
    desk.tell("set_birthday", other);
    desk.tell("set_birthday", json!({ "person": lea, "birthday": null }));
}

#[test]
fn an_agent_is_paused_resumed_changed_and_removed() {
    let mut desk = desk();
    let scribe = desk.as_agent();
    desk.as_him();
    let it = json!({ "agent": scribe });
    desk.tell("pause_agent", it.clone());
    assert_eq!(desk.code("pause_agent", it.clone()), Code::Refused);
    desk.tell("resume_agent", it.clone());
    let less = json!({ "agent": scribe, "may": "read_only" });
    let told = desk.tell("edit_agent", less.clone());
    assert_eq!(told.did, "Scribe only reads now.");
    assert_eq!(desk.code("edit_agent", less), Code::Refused);
    let same = json!({ "name": "scribe", "may": "read_only" });
    assert_eq!(desk.code("add_agent", same.clone()), Code::Exists);
    desk.tell("remove_agent", it.clone());
    assert_eq!(desk.code("resume_agent", it), Code::NotFound);
    desk.tell("add_agent", same);
}
