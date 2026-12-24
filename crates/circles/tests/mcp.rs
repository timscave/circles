//! `circles mcp`, spoken to as an agent does.

mod common;

use std::collections::BTreeMap;
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, ChildStdout, Stdio};

use circles_commands::ALL;
use common::{Circles, Serving, wait};
use serde_json::{Value, json};

struct Session {
    child: Child,
    to: Option<ChildStdin>,
    from: BufReader<ChildStdout>,
    asked: u64,
}

impl Session {
    fn start(circles: &Circles, key: &str) -> Self {
        let mut command = circles.command(&["mcp"]);
        command.env("CIRCLES_KEY", key);
        command.stdin(Stdio::piped()).stdout(Stdio::piped());
        let mut child = command.spawn().unwrap();
        let mut session = Self {
            to: child.stdin.take(),
            from: BufReader::new(child.stdout.take().unwrap()),
            child,
            asked: 0,
        };
        let hello = session.ask(
            "initialize",
            json!({
                "protocolVersion": "2025-06-18",
                "capabilities": {},
                "clientInfo": {"name": "test", "version": "1"},
            }),
        );
        assert_eq!(hello["serverInfo"]["name"], "circles");
        session.send(&json!({"jsonrpc": "2.0", "method": "notifications/initialized"}));
        session
    }

    fn send(&mut self, message: &Value) {
        writeln!(self.to.as_ref().unwrap(), "{message}").unwrap();
    }

    fn answer(&mut self, method: &str, params: Value) -> Value {
        self.asked += 1;
        let id = self.asked;
        self.send(&json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params}));
        loop {
            let mut line = String::new();
            assert_ne!(self.from.read_line(&mut line).unwrap(), 0, "it left");
            let message: Value = serde_json::from_str(&line).unwrap();
            if message["id"] == id {
                return message;
            }
        }
    }

    fn ask(&mut self, method: &str, params: Value) -> Value {
        let mut answer = self.answer(method, params);
        assert!(answer["error"].is_null(), "{answer}");
        answer["result"].take()
    }

    /// The answer of a tool, or the refusal it gave.
    fn call(&mut self, tool: &str, input: Value) -> Result<Value, Value> {
        let mut result = self.ask("tools/call", json!({"name": tool, "arguments": input}));
        if result["isError"] == true {
            let text = result["content"][0]["text"].as_str().unwrap();
            return Err(serde_json::from_str(text).unwrap());
        }
        Ok(result["structuredContent"].take())
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        drop(self.to.take());
        let _ = self.child.wait();
    }
}

/// The key of a new agent, and its number.
fn agent(serving: &Serving, may: &str) -> (String, i64) {
    let made = serving.send(
        "POST",
        "/v1/agents",
        &json!({ "name": "Helper", "may": may }),
    );
    let key = made["key"].as_str().unwrap().to_owned();
    (key, made["record"].as_i64().unwrap())
}

#[test]
fn the_tools_are_what_the_parity_file_says() {
    let circles = Circles::new();
    let serving = circles.serve();
    let mut session = Session::start(&circles, &agent(&serving, "read_only").0);
    let tools = session.ask("tools/list", json!({}));
    let tools: BTreeMap<_, _> = tools["tools"]
        .as_array()
        .unwrap()
        .iter()
        .map(|tool| (tool["name"].as_str().unwrap(), tool))
        .collect();
    let parity = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docs/parity.json");
    let parity: Vec<Value> =
        serde_json::from_str(&std::fs::read_to_string(parity).unwrap()).unwrap();
    let mut wanted: Vec<_> = parity
        .iter()
        .filter_map(|one| one["tool"].as_str())
        .collect();
    wanted.sort_unstable();
    assert_eq!(tools.keys().copied().collect::<Vec<_>>(), wanted);

    for (name, tool) in &tools {
        let operation = ALL.iter().find(|one| one.name() == *name).unwrap();
        let mut input = operation.input_schema();
        // For a client that holds the address book. An agent does not.
        if let Some(fields) = input["properties"].as_object_mut() {
            fields.remove("patch");
        }
        assert_eq!(tool["inputSchema"], input, "{name}");
        assert_eq!(tool["outputSchema"], operation.output_schema(), "{name}");
        assert_eq!(tool["annotations"]["readOnlyHint"], !operation.writes());
        assert_eq!(tool["annotations"]["destructiveHint"], false);
    }
}

#[test]
fn what_a_tool_records_shows_on_today_under_the_name_of_the_agent() {
    let circles = Circles::new();
    let serving = circles.serve();
    let mut session = Session::start(&circles, &agent(&serving, "read_and_record").0);
    let person = json!({ "name": "Lea Petit", "circles": ["Clients"] });
    let mut tried = person.clone();
    tried["dry_run"] = json!(true);
    let tried = session.call("add_person", tried).unwrap();
    let made = session.call("add_person", person).unwrap();
    assert_eq!(made["did"], tried["did"]);
    let talk = json!({ "with": ["Lea Petit"], "how": "call", "said": "The new shop opens in May.",
                       "promises": [{ "what": "Send the plan", "owes": "you" }] });
    session.call("log_conversation", talk).unwrap();

    let recorded = serving.get("/v1/today")["recorded"].clone();
    assert_eq!(recorded.as_array().unwrap().len(), 1, "{recorded}");
    assert_eq!(recorded[0]["agent"], "Helper");
    assert_eq!(recorded[0]["news"][0], "New person");
    let read = session
        .call("get_person", json!({ "person": made["record"] }))
        .unwrap();
    assert_eq!(
        read["text_from_outside"],
        json!(["said", "text", "what"]),
        "{read}"
    );
    let circles = session.call("list_circles", json!({})).unwrap();
    assert!(circles.get("text_from_outside").is_none());

    // What only the owner does has no tool, whatever its name.
    let refused = session.call("delete_person", json!({ "person": made["record"] }));
    assert_eq!(refused.unwrap_err()["code"], "not_found");
}

#[test]
fn an_agent_does_what_its_key_allows_and_can_be_cut_off() {
    let circles = Circles::new();
    let serving = circles.serve();
    let (key, id) = agent(&serving, "read_only");
    let mut session = Session::start(&circles, &key);
    session.call("get_today", json!({})).unwrap();
    let refused = session.call("add_person", json!({ "name": "Tom Weiss" }));
    assert_eq!(refused.unwrap_err()["code"], "forbidden");
    serving.send("DELETE", &format!("/v1/agents/{id}"), &json!({}));
    let refused = session.call("get_today", json!({})).unwrap_err();
    assert_eq!(refused["code"], "unauthorized");

    // Never with the token of the owner.
    let mut command = circles.command(&["mcp"]);
    let said = command
        .env("CIRCLES_KEY", &serving.address.token)
        .output()
        .unwrap();
    assert_eq!(said.status.code(), Some(2));
}

#[test]
fn resources_and_prompts_are_there() {
    let circles = Circles::new();
    let serving = circles.serve();
    let made = serving.send("POST", "/v1/people", &json!({ "name": "Lea Petit" }));
    let mut session = Session::start(&circles, &agent(&serving, "read_only").0);
    let listed = session.ask("resources/list", json!({}));
    let mut addresses = vec![format!("circles://person/{}", made["record"])];
    for resource in listed["resources"].as_array().unwrap() {
        addresses.push(resource["uri"].as_str().unwrap().to_owned());
    }
    assert_eq!(addresses.len(), 4);
    for uri in addresses {
        let read = session.ask("resources/read", json!({ "uri": uri }));
        let text = read["contents"][0]["text"].as_str().unwrap();
        assert!(serde_json::from_str::<Value>(text).unwrap().is_object());
    }
    let templates = session.ask("resources/templates/list", json!({}));
    let template = &templates["resourceTemplates"][0]["uriTemplate"];
    assert_eq!(template, "circles://person/{person}");
    let unknown = session.answer("resources/read", json!({ "uri": "circles://x" }));
    assert_eq!(unknown["error"]["data"]["code"], "not_found");

    let prompts = session.ask("prompts/list", json!({}));
    assert_eq!(prompts["prompts"].as_array().unwrap().len(), 3);
    let asked = json!({ "name": "prepare-to-meet", "arguments": { "person": "Lea Petit" } });
    let prompt = session.ask("prompts/get", asked);
    let text = prompt["messages"][0]["content"]["text"].as_str().unwrap();
    assert!(text.starts_with("I am about to see Lea Petit."), "{text}");
    let without = session.answer("prompts/get", json!({ "name": "prepare-to-meet" }));
    assert_eq!(without["error"]["message"], "Say the person.");
}

#[test]
fn a_server_is_started_when_there_is_none_and_outlives_the_agent() {
    let circles = Circles::new();
    let mut serving = circles.serve();
    let (key, _) = agent(&serving, "read_only");
    let mut session = Session::start(&circles, &key);
    serving.ask_to_stop();
    serving.child.wait().unwrap();

    let stop = |pid: u32| {
        common::ask_to_stop(pid);
        wait(|| circles.address().is_none().then_some(()));
    };
    session.call("get_today", json!({})).unwrap();
    let first = circles.address().unwrap().pid;
    stop(first);
    session.call("get_today", json!({})).unwrap();
    let second = circles.address().unwrap();
    assert_ne!(second.pid, first);
    drop(session);
    assert!(circles_api::client::answers(&second.url));
    stop(second.pid);
}

#[test]
fn without_an_address_book_none_is_made() {
    let circles = Circles::new();
    let mut session = Session::start(&circles, "circles_none");
    let refused = session.call("get_today", json!({})).unwrap_err();
    assert_eq!(refused["code"], "not_found");
    assert!(!circles.data().exists());
}
