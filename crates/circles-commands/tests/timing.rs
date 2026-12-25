//! Holds the operations to the time budgets of `docs/plan.md`, on the large sample.

use std::path::Path;
use std::time::{Duration, Instant};

use circles_commands::{ALL, Caller, Clock, Commands};
use circles_core::sample::{LARGE, generate};
use serde_json::{Value, json};

const READ: Duration = Duration::from_millis(5);
const SEARCH: Duration = Duration::from_millis(15);
const WRITE: Duration = Duration::from_millis(10);
const OPEN: Duration = Duration::from_millis(250);

/// The best median of three tries: a busy machine slows one of them, not all.
fn measured(what: &str, budget: Duration, mut run: impl FnMut()) {
    // A debug build only shows that nothing became slower by a lot. A busy machine gets a loose
    // bound, and CI asks for the strict one.
    let strict = std::env::var_os("CIRCLES_REQUIRE_TIME_BUDGETS").is_some();
    let bound = match (cfg!(debug_assertions), strict) {
        (true, false) => budget * 40,
        (true, true) => budget * 10,
        (false, false) => budget * 5,
        (false, true) => budget,
    };
    let mut best = Duration::MAX;
    for _ in 0..3 {
        let mut runs: Vec<_> = (0..9)
            .map(|_| {
                let start = Instant::now();
                run();
                start.elapsed()
            })
            .collect();
        runs.sort();
        best = best.min(runs[runs.len() / 2]);
        if best <= bound {
            break;
        }
    }
    println!("{best:>10.2?} of {budget:?}: {what}");
    assert!(best <= bound, "{what} took {best:?}, more than {bound:?}");
}

fn open(path: &Path) -> Commands {
    let clock = Clock::fixed("2026-12-22T14:30".parse().unwrap());
    Commands::open(path, clock).unwrap()
}

#[test]
fn every_operation_is_fast_on_ten_years() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("circles.db");
    let commands = open(&path);
    let today = commands.clock().now().date;
    commands
        .fill("Made the sample.", &generate(today, LARGE))
        .unwrap();
    let call = |name: &str, input: &Value| {
        commands
            .call(name, input.clone(), Caller::Owner)
            .unwrap_or_else(|problem| panic!("{name} {input}: {problem}"))
    };

    // Who is met most, and what has the most in it.
    let busiest = commands.look(|book| {
        let talks = |id| book.person_conversations(id).count();
        book.people()
            .map(|one| one.id)
            .max_by_key(|&id| talks(id))
            .unwrap()
    });
    let (organization, thread, event, conversation, closed) = commands.look(|book| {
        (
            book.organizations().next().unwrap().id,
            book.threads().next().unwrap().id,
            book.events().next().unwrap().id,
            book.conversations().next().unwrap().id,
            book.closed_promises().last().unwrap().id,
        )
    });
    let reads = [
        ("get_today", json!({})),
        ("list_people", json!({})),
        ("list_people", json!({ "filter": "an" })),
        ("list_people", json!({ "sort": "name", "offset": 1900 })),
        ("get_person", json!({ "person": busiest })),
        ("list_conversations", json!({})),
        ("list_conversations", json!({ "person": busiest })),
        ("get_conversation", json!({ "conversation": conversation })),
        ("list_organizations", json!({})),
        ("list_organizations", json!({ "filter": "mills" })),
        ("get_organization", json!({ "organization": organization })),
        ("get_network", json!({})),
        ("get_network", json!({ "organizations": true })),
        ("list_forces", json!({})),
        ("list_forces", json!({ "organizations": true })),
        ("list_links", json!({ "person": busiest })),
        (
            "list_links",
            json!({ "person": busiest, "organizations": true }),
        ),
        ("list_promises", json!({})),
        ("list_promises", json!({ "tab": "kept" })),
        ("get_promise", json!({ "promise": closed })),
        ("list_threads", json!({})),
        ("list_threads", json!({ "tab": "closed" })),
        ("get_thread", json!({ "thread": thread })),
        ("get_calendar", json!({ "view": "month" })),
        ("get_calendar", json!({ "view": "week" })),
        ("get_calendar", json!({ "view": "list" })),
        ("get_event", json!({ "event": event })),
        ("search", json!({ "text": "s" })),
        ("search", json!({ "text": "budget approved" })),
        ("search", json!({ "text": "nothing has this" })),
        ("find_names", json!({ "kind": "people", "text": "a" })),
        ("list_circles", json!({})),
        ("list_agents", json!({})),
    ];
    for one in ALL.iter().filter(|one| !one.writes()) {
        assert!(
            reads.iter().any(|(name, _)| *name == one.name()),
            "{} is not timed",
            one.name()
        );
    }
    for (name, input) in &reads {
        let budget = if *name == "search" { SEARCH } else { READ };
        measured(&format!("{name} {input}"), budget, || {
            call(name, input);
        });
    }
    let promise = |what| json!({ "what": what, "owes": "you" });
    let talk = json!({ "with": [busiest], "how": "call", "said": "Two things to send.",
                       "promises": [promise("The report"), promise("The photos")] });
    measured("log_conversation with two promises", WRITE, || {
        call("log_conversation", &talk);
    });
    measured("a dry run of it", WRITE, || {
        let mut dry = talk.clone();
        dry["dry_run"] = json!(true);
        call("log_conversation", &dry);
    });
    if !cfg!(debug_assertions) {
        assert_eq!(commands.check().unwrap().problems, [""; 0]);
    }
    drop(commands);
    measured("opening the file, and Today", OPEN, || {
        open(&path)
            .call("get_today", json!({}), Caller::Owner)
            .unwrap();
    });
}
