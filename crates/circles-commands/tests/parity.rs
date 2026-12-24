//! `docs/parity.json` says what every door has, and the registry is fit for each of them.

use circles_commands::ALL;
use serde_json::{Value, json};

const FILE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docs/parity.json");

#[test]
fn the_file_has_every_operation() {
    let operations: Vec<Value> = ALL
        .iter()
        .map(|one| {
            let definition = one.definition;
            json!({
                "name": definition.name,
                "route": format!("{} /v1{}", definition.method.word(), definition.path),
                "kind": definition.kind,
                // Without one, it is something an agent may never do.
                "tool": one.is_for_agents().then_some(definition.name),
            })
        })
        .collect();
    let written = serde_json::to_string_pretty(&operations).unwrap() + "\n";
    if std::env::var_os("CIRCLES_WRITE").is_some() {
        std::fs::write(FILE, &written).unwrap();
    }
    assert_eq!(
        std::fs::read_to_string(FILE).unwrap(),
        written,
        "run CIRCLES_WRITE=1 cargo test -p circles-commands --test parity"
    );
}

#[test]
fn every_operation_is_fit_for_every_door() {
    for one in ALL.iter() {
        let schema = one.input_schema();
        assert_eq!(schema["type"], "object", "{}", one.name());
        let fields = schema["properties"].as_object();
        let has_envelope = fields.is_some_and(|fields| fields.contains_key("dry_run"));
        assert_eq!(has_envelope, one.writes(), "{}", one.name());
        assert_eq!(one.output_schema()["type"], "object", "{}", one.name());
    }
}
