//! An answer as lines to read, for whoever did not ask for JSON.

use circles_ops::Problem;
use serde_json::Value;

fn text(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        Value::Null => "none".to_owned(),
        other => other.to_string(),
    }
}

fn status(answer: &Value) -> Vec<String> {
    let mut lines = vec![text(&answer["file"])];
    let counts = answer["counts"].as_object().into_iter().flatten();
    lines.extend(counts.map(|(name, count)| format!("{:>7} {name}", text(count))));
    lines.push(match &answer["server"] {
        Value::Null => "No server runs.".to_owned(),
        server => format!(
            "The server runs at {}, process {}, version {}.",
            text(&server["url"]),
            server["pid"],
            text(&server["version"])
        ),
    });
    lines.push(text(&answer["backups"]["text"]));
    lines.extend(answer["backups"]["trouble"].as_str().map(str::to_owned));
    lines
}

fn agents(all: &[Value]) -> Vec<String> {
    if all.is_empty() {
        return vec!["No agents yet.".to_owned()];
    }
    all.iter()
        .map(|one| {
            let paused = if one["paused"] == true {
                ", paused"
            } else {
                ""
            };
            format!(
                "{:>5} {}: {}{paused}, {}",
                text(&one["id"]),
                text(&one["name"]),
                text(&one["may_text"]).to_lowercase(),
                text(&one["line"])
            )
        })
        .collect()
}

fn log(changes: &[Value]) -> Vec<String> {
    changes
        .iter()
        .map(|one| {
            let via = one["via"].as_str().map(|via| format!(" via {via}"));
            format!(
                "{:<18}{}{}",
                text(&one["when"]),
                text(&one["did"]),
                via.unwrap_or_default()
            )
        })
        .collect()
}

fn check(answer: &Value) -> Vec<String> {
    let problems = answer["problems"].as_array().into_iter().flatten();
    let mut lines: Vec<_> = problems.map(text).collect();
    if lines.is_empty() {
        lines.push(format!(
            "Everything is as it should be: {} records, {} changes.",
            answer["records"], answer["changes"]
        ));
    }
    lines
}

pub(crate) fn answer(answer: &Value) -> String {
    let list = |name: &str| answer[name].as_array();
    let lines = if answer.get("counts").is_some() {
        status(answer)
    } else if answer.get("fine").is_some() {
        check(answer)
    } else if let Some(all) = list("agents") {
        agents(all)
    } else if let Some(changes) = list("changes") {
        log(changes)
    } else {
        // A sentence, the key of a new agent, and what to do next.
        ["did", "text", "key", "next"]
            .iter()
            .filter_map(|field| answer[field].as_str().map(str::to_owned))
            .collect()
    };
    lines.join("\n") + "\n"
}

pub(crate) fn problem(problem: &Problem) -> String {
    let mut lines = vec![problem.message.clone()];
    lines.extend(
        problem
            .candidates
            .iter()
            .map(|one| format!("{:>5} {}", one.id, one.name)),
    );
    lines.extend(problem.next.clone());
    lines.join("\n") + "\n"
}
