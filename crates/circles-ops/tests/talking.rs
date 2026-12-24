//! Conversations, promises, events and threads.
mod common;

use circles_core::EventState;
use circles_ops::Code;
use common::{Desk, desk};
use serde_json::json;

#[test]
fn a_conversation_brings_its_promises_and_moves_the_next_contact() {
    let mut desk = desk();
    let tom = desk.client("Tom Weiss");
    let old = desk.id(
        "add_promise",
        json!({ "what": "The price list", "owes": "you", "with": [tom] }),
    );
    let talk = json!({
        "with": ["Tom Weiss"], "how": "call", "said": "He is back in January.\n\nCalm.",
        "promises": [
            { "what": "Send the plan", "owes": "you", "due": "2027-01-08" },
            { "what": "Introduce his brother", "owes": "them" },
        ],
        "keep_in_mind": [{ "text": "Away until 4 January." }],
        "kept": [old],
    });
    let plan = desk.plan("log_conversation", talk.clone()).unwrap();
    assert_eq!(plan.did, "Logged a conversation with Tom Weiss.");
    let id = plan.record.unwrap();
    assert_eq!(desk.moves("log_conversation", talk), "21 Jan");
    assert_eq!(desk.book.conversation_promises(id).count(), 3);
    let kept = desk.book.promise(old).unwrap().closed.unwrap();
    assert!(kept.kept && kept.conversation == Some(id));
    assert_eq!(desk.book.person(tom).unwrap().facts.len(), 1);

    // Taken away, the promises stay on their own.
    desk.tell("remove_conversation", json!({ "conversation": id }));
    assert_eq!(desk.book.promises().len(), 3);
    assert!(
        desk.book
            .promise(old)
            .unwrap()
            .closed
            .unwrap()
            .conversation
            .is_none()
    );
}

#[test]
fn removing_the_last_conversation_brings_back_the_date_before_it() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let talk = |on| json!({ "with": [lea], "how": "call", "on": on });
    assert_eq!(desk.moves("log_conversation", talk("2026-12-01")), "31 Dec");
    assert_eq!(desk.moves("log_conversation", talk("2026-12-15")), "14 Jan");
    let last = desk.book.last_conversation(lea).unwrap().id;
    let remove = json!({ "conversation": last });
    assert_eq!(desk.moves("remove_conversation", remove), "31 Dec");
}

#[test]
fn who_a_promise_is_between_must_be_clear() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let tom = desk.client("Tom Weiss");
    let nora = desk.client("Nora Blum");
    let talk = |person: serde_json::Value| {
        json!({ "with": [lea, tom], "how": "call",
                "promises": [{ "what": "Send the plan", "owes": "you", "person": person }] })
    };
    assert_eq!(
        desk.code("log_conversation", talk(json!(null))),
        Code::Invalid
    );
    assert_eq!(
        desk.code("log_conversation", talk(json!(nora))),
        Code::Invalid
    );
    desk.tell("log_conversation", talk(json!("Tom")));
    assert_eq!(desk.book.promises().next().unwrap().people, [tom]);
}

#[test]
fn a_conversation_is_never_still_to_come() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let talk = json!({ "with": [lea], "how": "call", "on": "2026-12-23" });
    assert_eq!(desk.code("log_conversation", talk), Code::Invalid);
    let nobody = json!({ "with": [], "how": "call" });
    assert_eq!(desk.code("log_conversation", nobody), Code::Invalid);
}

#[test]
fn someone_new_is_added_with_the_conversation() {
    let mut desk = desk();
    let plan = desk.tell(
        "log_conversation",
        json!({ "new_people": ["Paul Vidal"], "how": "in_person" }),
    );
    assert_eq!(plan.did, "Logged a conversation with Paul Vidal.");
    assert_eq!(plan.notes, ["Added Paul Vidal."]);
    let again = json!({ "new_people": ["Paul Vidal"], "how": "in_person" });
    assert_eq!(desk.code("log_conversation", again), Code::Exists);
}

#[test]
fn a_conversation_answers_for_the_event_of_its_day() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let lunch = json!({ "what": "Lunch", "with": [lea], "on": "2026-12-22", "at": "12:30" });
    let event = desk.id("add_event", lunch);
    let plan = desk.tell(
        "log_conversation",
        json!({ "with": [lea], "how": "in_person" }),
    );
    assert_eq!(plan.notes, ["It tells how \"Lunch\" went."]);
    let state = desk
        .book
        .event_state(desk.book.event(event).unwrap(), desk.now);
    assert_eq!(state, EventState::Logged);
    assert_eq!(
        desk.code("event_did_not_happen", json!({ "event": event })),
        Code::Refused
    );
    let again = json!({ "with": [lea], "how": "in_person", "event": event });
    assert_eq!(desk.code("log_conversation", again), Code::Refused);
}

#[test]
fn an_event_of_this_evening_is_not_answered_by_a_call_before_it() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let dinner = json!({ "what": "Dinner", "with": [lea], "on": "2026-12-22", "at": "20:00" });
    desk.tell("add_event", dinner);
    let plan = desk.tell("log_conversation", json!({ "with": [lea], "how": "call" }));
    assert!(plan.notes.is_empty());
}

#[test]
fn an_event_stands_in_for_the_next_contact_until_it_did_not_happen() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let lunch = json!({ "what": "Lunch", "with": [lea], "on": "2027-01-05" });
    assert_eq!(desk.moves("add_event", lunch), "5 Jan");
    let event = desk.book.events().next().unwrap().id;
    let missed = json!({ "event": event });
    assert_eq!(desk.moves("event_did_not_happen", missed.clone()), "21 Jan");
    assert_eq!(desk.code("event_did_not_happen", missed), Code::Refused);
    // A new day, and it is ahead again.
    let moved = json!({ "event": event, "on": "2027-01-12" });
    assert_eq!(desk.moves("edit_event", moved), "12 Jan");
    assert_eq!(
        desk.moves("remove_event", json!({ "event": event })),
        "21 Jan"
    );
}

#[test]
fn a_promise_is_kept_let_go_opened_again_and_dated() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let promise = desk.id(
        "add_promise",
        json!({ "what": "The samples", "owes": "them", "with": [lea], "due": "2027-01-04" }),
    );
    let it = json!({ "promise": promise });
    desk.tell("edit_promise", json!({ "promise": promise, "due": null }));
    assert!(desk.book.promise(promise).unwrap().due.is_none());
    assert_eq!(
        desk.tell("keep_promise", it.clone()).did,
        "Kept: The samples."
    );
    assert_eq!(desk.code("keep_promise", it.clone()), Code::Refused);
    desk.tell("let_go_promise", it.clone());
    assert!(!desk.book.promise(promise).unwrap().closed.unwrap().kept);
    desk.tell("reopen_promise", it.clone());
    assert_eq!(desk.code("reopen_promise", it.clone()), Code::Refused);
    desk.tell("remove_promise", it);
    assert_eq!(desk.book.promises().len(), 0);
}

#[test]
fn a_thread_gives_its_rhythm_while_it_is_open() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let start = json!({ "title": "Spring supply", "with": [lea], "every": 7 });
    assert_eq!(desk.moves("start_thread", start), "29 Dec");
    let odd = json!({ "thread": "Spring supply", "every": 8 });
    assert_eq!(desk.code("edit_thread", odd), Code::Invalid);
    desk.tell(
        "add_promise",
        json!({ "what": "A price", "owes": "you", "with": [lea], "thread": "spring" }),
    );
    let close = json!({ "thread": "Spring supply", "outcome": "landed", "line": "Signed." });
    let plan = desk.plan("close_thread", close.clone()).unwrap();
    assert_eq!(plan.notes, ["1 promise stays open."]);
    assert_eq!(desk.moves("close_thread", close), "21 Jan");
    assert_eq!(
        desk.moves("reopen_thread", json!({ "thread": "Spring supply" })),
        "29 Dec"
    );
}

#[test]
fn a_thread_names_an_organization_or_adds_it() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let start = |title: &str, organization: &str, new: bool| {
        json!({ "title": title, "with": [lea], "organization": organization,
                "new_organization": new })
    };
    let concerns = |desk: &Desk, thread| {
        let id = desk.book.thread(thread).unwrap().organization.unwrap();
        desk.book.organization(id).unwrap().name.clone()
    };
    let one = desk.id("start_thread", start("Spring supply", "Old Mill", false));
    assert_eq!(concerns(&desk, one), "Old Mill");
    desk.tell("start_thread", start("Summer supply", "old mill", false));
    assert_eq!(desk.book.organizations().len(), 1);
    let near = start("Autumn supply", "Old Mill Press", false);
    assert_eq!(desk.code("start_thread", near), Code::Exists);

    let edit = json!({ "thread": one, "organization": "Old Mill Press", "new_organization": true });
    desk.tell("edit_thread", edit);
    assert_eq!(concerns(&desk, one), "Old Mill Press");
    desk.tell(
        "edit_thread",
        json!({ "thread": one, "organization": null }),
    );
    assert_eq!(desk.book.thread(one).unwrap().organization, None);
}

#[test]
fn a_conversation_is_edited_with_what_is_given() {
    let mut desk = desk();
    let lea = desk.client("Lea Petit");
    let id = desk.id(
        "log_conversation",
        json!({ "with": [lea], "how": "call", "said": "One." }),
    );
    let edit = json!({ "conversation": id, "on": "2026-12-10" });
    assert_eq!(desk.moves("edit_conversation", edit), "9 Jan");
    let one = desk.book.conversation(id).unwrap();
    assert_eq!(one.said, "One.");
    let nobody = json!({ "conversation": id, "with": [] });
    assert_eq!(desk.code("edit_conversation", nobody), Code::Invalid);
}
