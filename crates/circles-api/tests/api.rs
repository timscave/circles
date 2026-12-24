//! The routes, the token, the keys and the stream, over HTTP.

mod common;

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::thread;
use std::time::{Duration, Instant};

use circles_commands::{ALL, Caller};
use circles_core::{Book, Change};
use circles_ops::Method;
use common::{Server, TOKEN, UNUSED};
use serde_json::{Value, json};

const DOCUMENT: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docs/openapi.json");
const PARITY: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docs/parity.json");

#[test]
fn the_document_has_every_route_of_the_parity_file() {
    let document = circles_api::document();
    let mut found = Vec::new();
    for (path, methods) in document["paths"].as_object().unwrap() {
        for (method, one) in methods.as_object().unwrap() {
            if one["x-owner"] == true {
                assert!(path.starts_with("/v1/admin/"), "{path}");
                continue;
            }
            let route = format!("{} {path}", method.to_uppercase());
            found.push((one["operationId"].as_str().unwrap().to_owned(), route));
        }
    }
    found.sort();
    let parity: Vec<Value> =
        serde_json::from_str(&std::fs::read_to_string(PARITY).unwrap()).unwrap();
    let text = |one: &Value, field: &str| one[field].as_str().unwrap().to_owned();
    let mut wanted: Vec<_> = parity
        .iter()
        .map(|one| (text(one, "name"), text(one, "route")))
        .collect();
    wanted.sort();
    assert_eq!(found, wanted);

    let written = serde_json::to_string_pretty(&document).unwrap() + "\n";
    if std::env::var_os("CIRCLES_WRITE").is_some() {
        std::fs::write(DOCUMENT, &written).unwrap();
    }
    assert!(
        std::fs::read_to_string(DOCUMENT).unwrap() == written,
        "run CIRCLES_WRITE=1 cargo test -p circles-api --test api"
    );
}

#[test]
fn every_type_of_the_document_is_there() {
    fn look(value: &Value, document: &Value) {
        match value {
            Value::Object(fields) => {
                if let Some(at) = fields.get("$ref").and_then(Value::as_str) {
                    let at = at.strip_prefix('#').unwrap();
                    assert!(document.pointer(at).is_some(), "there is no {at}");
                }
                fields.values().for_each(|one| look(one, document));
            }
            Value::Array(all) => all.iter().for_each(|one| look(one, document)),
            _ => {}
        }
    }
    let document = circles_api::document();
    look(&document, &document);
}

#[test]
fn every_route_asks_for_a_key() {
    let server = Server::small();
    let of_operations = ALL.iter().map(|one| {
        let path = one.definition.path.replace(['{', '}'], "");
        (one.definition.method, format!("/v1{path}"))
    });
    let others = [
        "/v1/snapshot",
        "/v1/stream",
        "/v1/openapi.json",
        "/v1/admin/export",
        "/v1/x",
    ];
    let others = others.map(|path| (Method::Get, path.to_owned()));
    for (method, path) in of_operations.chain(others) {
        for token in ["", "another"] {
            let (status, refusal) = server.ask(token, method.word(), &path, &Value::Null);
            assert_eq!(status, 401, "{} {path}", method.word());
            assert_eq!(refusal["code"], "unauthorized");
        }
    }
    let (status, health) = server.ask("", "GET", "/v1/health", &Value::Null);
    let wanted = json!({ "app": "circles", "version": env!("CARGO_PKG_VERSION"),
                         "pid": std::process::id() });
    assert_eq!((status, health), (200, wanted));
}

#[test]
fn an_operation_takes_its_input_from_the_path_the_query_and_the_body() {
    let server = Server::small();
    let person = server
        .commands
        .look(|book| book.people().next().unwrap().id);
    let read = server.get(&format!("/v1/people/{person}"));
    let as_called = server
        .commands
        .call("get_person", json!({ "person": person }), Caller::Owner)
        .unwrap();
    assert_eq!(read, as_called);
    assert_eq!(
        server.get("/v1/people?limit=3")["people"]
            .as_array()
            .unwrap()
            .len(),
        3
    );

    let made = server.send(
        "POST",
        "/v1/people",
        &json!({ "name": "Zoë Berg", "reason": "A test" }),
    );
    let named = server.get("/v1/people/zoe%20berg");
    assert_eq!(named["id"], made["record"], "{named}");
    let path = format!("/v1/people/{}?dry_run=true", made["record"]);
    assert_eq!(server.send("DELETE", &path, &Value::Null)["dry_run"], true);
    let path = format!("/v1/people/{}", made["record"]);
    let moved = server.send("PATCH", &path, &json!({ "city": "Graz" }));
    assert_eq!(moved["record"], made["record"]);
}

#[test]
fn a_refusal_has_a_status_and_one_shape() {
    let server = Server::small();
    let too_long = json!({ "name": "a".repeat(3_000_000) });
    for (method, path, body, status, code) in [
        ("GET", "/v1/people/Nobody", Value::Null, 404, "not_found"),
        ("GET", "/v1/nothing", Value::Null, 404, "not_found"),
        ("DELETE", "/v1/today", Value::Null, 404, "not_found"),
        ("GET", "/nothing", Value::Null, 404, "not_found"),
        ("POST", "/v1/people", json!([1]), 400, "invalid"),
        ("POST", "/v1/people", json!({}), 400, "invalid"),
        ("POST", "/v1/people", too_long, 400, "invalid"),
        ("GET", "/v1/stream", Value::Null, 400, "invalid"),
        ("GET", "/v1/people?colour=red", Value::Null, 400, "invalid"),
    ] {
        let (found, refusal) = server.ask(TOKEN, method, path, &body);
        assert_eq!(found, status, "{method} {path}: {refusal}");
        assert_eq!(refusal["code"], code, "{refusal}");
        assert!(refusal["message"].as_str().unwrap().ends_with('.'));
    }
}

#[test]
fn an_agent_has_a_key_of_its_own_and_what_it_may() {
    let server = Server::small();
    let agent = |name: &str, may: &str| {
        let made = server.send("POST", "/v1/agents", &json!({ "name": name, "may": may }));
        (
            made["key"].as_str().unwrap().to_owned(),
            made["record"].clone(),
        )
    };
    let (key, id) = agent("Assistant", "read_and_record");
    let (reader, _) = agent("Reader", "read_only");
    let add = |key: &str| {
        let body = json!({ "name": "Ivo Lund", "how_met": "At a fair", "another": true });
        server.ask(key, "POST", "/v1/people", &body)
    };
    let read = |key: &str| server.ask(key, "GET", "/v1/today", &Value::Null).0;

    assert_eq!((read(&key), read(&reader)), (200, 200));
    let (status, added) = add(&key);
    assert_eq!(status, 200, "{added}");
    let (status, refusal) = add(&reader);
    assert_eq!((status, &refusal["code"]), (403, &json!("forbidden")));
    let recorded = &server.get("/v1/today")["recorded"];
    assert!(recorded.to_string().contains("Assistant"), "{recorded}");

    let person = format!("/v1/people/{}", added["record"]);
    for (method, path) in [
        ("DELETE", person.as_str()),
        ("GET", "/v1/snapshot"),
        ("GET", "/v1/admin/export"),
        ("POST", "/v1/admin/backups"),
        ("GET", "/v1/stream?after=x"),
    ] {
        let (status, refusal) = server.ask(&key, method, path, &Value::Null);
        assert_eq!(
            (status, &refusal["code"]),
            (403, &json!("forbidden")),
            "{path}"
        );
    }

    let agent = format!("/v1/agents/{id}");
    server.send("POST", &format!("{agent}/pause"), &json!({}));
    assert_eq!((read(&key), add(&key).0), (403, 403));
    server.send("POST", &format!("{agent}/resume"), &json!({}));
    assert_eq!(read(&key), 200);
    server.send("DELETE", &agent, &Value::Null);
    assert_eq!(read(&key), 401);
}

#[test]
fn a_refused_write_leaves_its_connection_open() {
    let server = Server::small();
    let address = server.url.strip_prefix("http://").unwrap();
    let mut connection = TcpStream::connect(address).unwrap();
    let mut answers = BufReader::new(connection.try_clone().unwrap());
    let mut status = |body: &str| {
        let head = format!(
            "POST /v1/people HTTP/1.1\r\nhost: circles\r\nauthorization: Bearer none\r\n\
             content-length: {}\r\n\r\n",
            body.len()
        );
        connection.write_all(head.as_bytes()).unwrap();
        // The body comes after the server has seen that the token is no good.
        thread::sleep(Duration::from_millis(50));
        connection.write_all(body.as_bytes()).unwrap();
        let mut line = || {
            let mut line = String::new();
            let read = answers.read_line(&mut line).unwrap();
            assert!(read > 0, "the server closed the connection");
            line.trim_end().to_owned()
        };
        let status = line();
        let mut length = 0;
        loop {
            match line().split_once(": ") {
                Some(("content-length", bytes)) => length = bytes.parse().unwrap(),
                Some(_) => {}
                None => break,
            }
        }
        let mut answer = vec![0; length];
        answers.read_exact(&mut answer).unwrap();
        status
    };
    for _ in 0..3 {
        assert_eq!(status("{}"), "HTTP/1.1 401 Unauthorized");
    }
}

/// Applies what a stream says to an address book that started from the snapshot, as the page does.
fn caught_up(server: &Server, start: &Value, events: impl Iterator<Item = common::Event>) {
    let mut book = Book::load(serde_json::from_value(start["book"].clone()).unwrap()).unwrap();
    let last = server.commands.look(|book| book.version);
    for event in events {
        assert_eq!(event.name, "change");
        let version = event.data["version"].as_u64().unwrap();
        assert_eq!(
            version,
            book.version + 1,
            "a version came twice or not at all"
        );
        assert!(event.id.unwrap().ends_with(&format!("-{version}")));
        let patch: Vec<Change> = serde_json::from_value(event.data["patch"].clone()).unwrap();
        book.apply(&patch).unwrap();
        book.version = version;
        if version == last {
            break;
        }
    }
    server.commands.look(|theirs| assert_eq!(&book, theirs));
}

#[test]
fn two_clients_end_with_the_same_address_book_whatever_the_order_of_their_writes() {
    let server = Server::small();
    let start = server.get("/v1/snapshot");
    assert_eq!(start["now"], "2026-12-22T14:30");
    let at = start["at"].as_str().unwrap();
    let followed = server.follow(at);
    let people: Vec<_> = server.commands.look(|book| {
        let met = book.people().filter(|one| !one.circles.is_empty());
        met.take(3).map(|one| one.id).collect()
    });
    thread::scope(|scope| {
        for writer in 0..4 {
            let (server, people) = (&server, &people);
            scope.spawn(move || {
                for turn in 0..8 {
                    let person = people[(writer + turn) % people.len()];
                    let promise = json!([{ "what": format!("Send {writer}"), "owes": "you" }]);
                    let (path, body) = match turn % 3 {
                        0 => (
                            "/v1/conversations".to_owned(),
                            json!({ "with": [person],
                              "how": "call", "said": format!("{writer} {turn}"),
                              "promises": promise }),
                        ),
                        1 => (
                            format!("/v1/people/{person}"),
                            json!({ "city": format!("Town {writer}{turn}") }),
                        ),
                        _ => (
                            "/v1/people".to_owned(),
                            json!({ "name": format!("New {writer}{turn}") }),
                        ),
                    };
                    server.send(if turn % 3 == 1 { "PATCH" } else { "POST" }, &path, &body);
                }
            });
        }
    });
    caught_up(&server, &start, followed);
    // One that comes back late gets the same from the file.
    caught_up(&server, &start, server.follow(at));
}

#[test]
fn a_stale_write_says_what_came_first() {
    let server = Server::small();
    let (id, name) = server.commands.look(|book| {
        let one = book.people().next().unwrap();
        (one.id, one.name.clone())
    });
    let seen = server.commands.look(|book| book.version);
    let path = format!("/v1/people/{id}");
    server.send("PATCH", &path, &json!({ "city": "Graz" }));
    let late = json!({ "city": "Lyon", "based_on": seen });
    let (status, refusal) = server.ask(TOKEN, "PATCH", &path, &late);
    assert_eq!((status, &refusal["code"]), (409, &json!("stale")));
    assert!(
        refusal["message"].as_str().unwrap().contains(&name),
        "{refusal}"
    );
}

#[test]
fn a_client_of_another_run_starts_again() {
    let server = Server::small();
    let here = server.at();
    let (run, _) = here.split_once('-').unwrap();
    for after in ["another-1", "nonsense", &format!("{run}-1000000")] {
        let events: Vec<_> = server.follow(after).collect();
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].name, "restart");
    }
}

#[test]
fn a_server_is_used_while_someone_follows_it_and_not_by_a_look_at_its_health() {
    let server = Server::small();
    let following = server.follow(&server.at());
    thread::sleep(UNUSED * 2);
    assert!(!server.unused.is_finished(), "someone follows");
    drop(following);

    let start = Instant::now();
    while !server.unused.is_finished() {
        assert!(start.elapsed() < Duration::from_secs(30), "it never ends");
        server.get("/v1/health");
        thread::sleep(UNUSED / 20);
    }
}

#[test]
fn a_server_that_stops_ends_its_streams() {
    let mut server = Server::small();
    let events = server.follow(&server.at());
    server.stop();
    assert_eq!(events.count(), 0);
}
