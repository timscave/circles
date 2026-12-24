//! What only the owner does to the address book as a file: its state, the check, the copies, the
//! export. No agent has a tool or a route for any of it.

use circles_core::{Book, Id, Moment, format};
use circles_ops::{Code, Definition, Kind, Method, Nothing, Problem, read_input};
use schemars::{JsonSchema, Schema, schema_for};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::Commands;
use crate::backups::Backups;

/// One of them, with its route under `/v1/admin`.
pub struct Admin {
    pub definition: Definition,
    pub run: fn(Value, &Commands) -> Result<Value, Problem>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, JsonSchema)]
pub struct Counts {
    pub people: usize,
    pub organizations: usize,
    pub conversations: usize,
    pub promises: usize,
    pub threads: usize,
    pub events: usize,
    pub agents: usize,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, JsonSchema)]
pub struct Status {
    /// The file of the address book.
    pub file: String,
    /// The program that has it open, by its whole path: what an agent runs with `mcp`.
    pub program: String,
    /// How many changes were made to it.
    pub version: u64,
    pub counts: Counts,
    pub backups: Backups,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, JsonSchema)]
pub struct Checked {
    pub fine: bool,
    /// Each in a sentence.
    pub problems: Vec<String>,
    pub records: usize,
    pub changes: u64,
}

#[derive(Clone, Copy, Debug, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct GetLogInput {
    /// How many, 20 when it is not said.
    #[serde(default)]
    limit: Option<u32>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, JsonSchema)]
pub struct LogLine {
    pub version: u64,
    /// `today 14:10`.
    pub when: String,
    pub did: String,
    /// The name of the agent that made it.
    pub via: Option<String>,
    pub reason: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, JsonSchema)]
pub struct Log {
    /// The newest first.
    pub changes: Vec<LogLine>,
}

fn status(_: Nothing, commands: &Commands) -> Result<Status, Problem> {
    let program =
        std::env::current_exe().map_err(|error| Problem::new(Code::Internal, error.to_string()))?;
    Ok(commands.look(|book| Status {
        file: commands.path().display().to_string(),
        program: program.display().to_string(),
        version: book.version,
        counts: Counts {
            people: book.people().len(),
            organizations: book.organizations().len(),
            conversations: book.conversations().len(),
            promises: book.promises().len(),
            threads: book.threads().len(),
            events: book.events().len(),
            agents: book.agents().filter(|one| !one.removed).count(),
        },
        backups: commands.backups(),
    }))
}

fn check(_: Nothing, commands: &Commands) -> Result<Checked, Problem> {
    let found = commands.check()?;
    Ok(Checked {
        fine: found.problems.is_empty(),
        problems: found.problems,
        records: found.records,
        changes: found.changes,
    })
}

fn log(input: GetLogInput, commands: &Commands) -> Result<Log, Problem> {
    let lines = commands.log(input.limit.unwrap_or(20))?;
    let today = commands.clock().now().date;
    let name = |book: &Book, id: Id| book.agent(id).map(|one| one.name.clone());
    Ok(commands.look(|book| Log {
        changes: lines
            .into_iter()
            .map(|(version, entry)| LogLine {
                version,
                when: format::moment(entry.at, today),
                did: entry.did,
                via: entry.agent.and_then(|id| name(book, id)),
                reason: entry.reason,
            })
            .collect(),
    }))
}

fn back_up(_: Nothing, commands: &Commands) -> Result<Backups, Problem> {
    commands.back_up()?;
    Ok(commands.backups())
}

macro_rules! admin {
    ($name:ident($input:ty) -> $output:ty, $method:ident $path:literal, $kind:ident,
     $title:literal, $description:literal) => {
        Admin {
            definition: Definition {
                name: stringify!($name),
                method: Method::$method,
                path: $path,
                kind: Kind::$kind,
                title: $title,
                description: $description,
                input: || -> Schema { schema_for!($input) },
                output: Some(|| -> Schema { schema_for!($output) }),
            },
            run: |input, commands| {
                let answer = $name(read_input::<$input>(input)?, commands)?;
                serde_json::to_value(answer)
                    .map_err(|error| Problem::new(Code::Internal, error.to_string()))
            },
        }
    };
}

pub static ADMIN: [Admin; 4] = [
    admin! {
        status(Nothing) -> Status, Get "/admin/status", Read,
        "Status", "The file, what is in it, and its copies."
    },
    admin! {
        check(Nothing) -> Checked, Post "/admin/check", Read,
        "Check", "Reads everything again from the file and compares it."
    },
    admin! {
        log(GetLogInput) -> Log, Get "/admin/log", Read,
        "Log", "The last changes, who made them and when."
    },
    admin! {
        back_up(Nothing) -> Backups, Post "/admin/backups", Edit,
        "Back up now", "Makes a copy of the address book, beside the ones of the nights."
    },
];

/// Every record in one file, to open elsewhere. It has no key.
pub fn export(commands: &Commands) -> Result<Vec<u8>, Problem> {
    #[derive(Serialize)]
    struct Export<'a> {
        app: &'static str,
        app_version: &'static str,
        exported: Moment,
        address_book: &'a Book,
    }
    let exported = commands.clock().now();
    commands
        .look(|book| {
            serde_json::to_vec_pretty(&Export {
                app: "circles",
                app_version: env!("CARGO_PKG_VERSION"),
                exported,
                address_book: book,
            })
        })
        .map_err(|error| Problem::new(Code::Internal, error.to_string()))
}
