//! What an agent can read without calling a tool.

use circles_ops::{Code, Problem};
use rmcp::model::{Resource, ResourceTemplate};
use serde_json::{Map, Value};

const JSON: &str = "application/json";

/// The address, the title, what it is, and the operation that answers.
const ALL: [(&str, &str, &str, &str); 3] = [
    (
        "circles://today",
        "Today",
        "Who to meet and to contact, what is coming up, and the promises that are due.",
        "get_today",
    ),
    (
        "circles://circles",
        "Circles",
        "The circles, each with its rhythm and how many people are in it.",
        "list_circles",
    ),
    (
        "circles://threads",
        "Threads",
        "The threads that are open, with their people.",
        "list_threads",
    ),
];

/// What a template names, and the operation that takes it.
const TEMPLATES: [(&str, &str, &str); 2] = [
    ("person", "Everything about one person.", "get_person"),
    (
        "organization",
        "Everything about one organization.",
        "get_organization",
    ),
];

pub(crate) fn all() -> Vec<Resource> {
    ALL.iter()
        .map(|&(uri, title, what, _)| {
            Resource::new(uri, title.to_lowercase())
                .with_title(title)
                .with_description(what)
                .with_mime_type(JSON)
        })
        .collect()
}

pub(crate) fn templates() -> Vec<ResourceTemplate> {
    TEMPLATES
        .iter()
        .map(|&(name, what, _)| {
            ResourceTemplate::new(format!("circles://{name}/{{{name}}}"), name)
                .with_description(format!("{what} By its number."))
                .with_mime_type(JSON)
        })
        .collect()
}

/// The operation that answers for an address, and its input.
pub(crate) fn find(uri: &str) -> Result<(&'static str, Map<String, Value>), Problem> {
    if let Some((.., operation)) = ALL.iter().find(|(own, ..)| *own == uri) {
        return Ok((operation, Map::new()));
    }
    let named = uri
        .strip_prefix("circles://")
        .and_then(|rest| rest.split_once('/'));
    named
        .and_then(|(name, id)| {
            let (name, _, operation) = TEMPLATES.iter().find(|(own, ..)| *own == name)?;
            let id: i64 = id.parse().ok()?;
            let input = Map::from_iter([((*name).to_owned(), Value::from(id))]);
            Some((*operation, input))
        })
        .ok_or_else(|| Problem::new(Code::NotFound, format!("There is no resource {uri}.")))
}
