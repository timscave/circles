//! Holds the server to the time budgets of `docs/plan.md`, as a client sees them: over HTTP, on ten
//! years.

mod common;

use std::time::{Duration, Instant};

use circles_commands::sample::LARGE;
use common::Server;
use serde_json::{Value, json};

const READ: Duration = Duration::from_millis(5);
const SEARCH: Duration = Duration::from_millis(15);
const WRITE: Duration = Duration::from_millis(10);
/// What a window waits for once, when it opens.
const SNAPSHOT: Duration = Duration::from_millis(50);

/// The best median of three tries: a busy machine slows one of them, not all.
fn measured(what: &str, budget: Duration, mut run: impl FnMut()) {
    let strict = std::env::var_os("CIRCLES_REQUIRE_TIME_BUDGETS").is_some();
    let bound = if strict { budget } else { budget * 5 };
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

#[test]
#[cfg_attr(debug_assertions, ignore = "the client of the test is what is slow")]
fn the_server_is_fast_on_ten_years() {
    let server = Server::with(LARGE);
    let busiest = server.commands.look(|book| {
        let talks = |id| book.person_conversations(id).count();
        let people = book.people().map(|one| one.id);
        people.max_by_key(|&id| talks(id)).unwrap()
    });
    for path in [
        "/v1/today",
        "/v1/people",
        "/v1/people?filter=an",
        &format!("/v1/people/{busiest}"),
        "/v1/organizations",
        "/v1/promises",
        "/v1/threads",
        "/v1/calendar?view=month",
        "/v1/names?kind=people&text=a",
    ] {
        measured(path, READ, || {
            server.get(path);
        });
    }
    measured("/v1/search?text=s", SEARCH, || {
        server.get("/v1/search?text=s");
    });
    measured("/v1/snapshot", SNAPSHOT, || {
        let (status, bytes) = server.bytes(common::TOKEN, "GET", "/v1/snapshot", &Value::Null);
        assert!(status == 200 && bytes.len() > 1_000_000);
    });
    let promise = |what| json!({ "what": what, "owes": "you" });
    let talk = json!({ "with": [busiest], "how": "call", "said": "Two things to send.",
                       "promises": [promise("The report"), promise("The photos")] });
    measured("POST /v1/conversations with two promises", WRITE, || {
        server.send("POST", "/v1/conversations", &talk);
    });
}
