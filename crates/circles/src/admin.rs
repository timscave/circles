//! The commands that look after the address book as a file: making it, checking it, its copies, its
//! agents. Each goes through the server when one runs, and opens the file itself when none does.

use std::fs::OpenOptions;
use std::io::Write;
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;
use std::time::Instant;

use circles_api::client::Client;
use circles_commands::admin::{ADMIN, export};
use circles_commands::sample::{self, LARGE, Size};
use circles_commands::{Caller, Commands, operation, restore};
use circles_ops::{Code, Problem};
use circles_store::{FILE_VERSION, file_version};
use clap::{Arg, ArgAction, ArgMatches, Command};
use serde_json::{Map, Value, json};

use crate::place::{LOOK, Lock, Place, STARTING};
use crate::stop::{Stop, failed};
use crate::{server, settings};

/// A year or so of an address book, to look at.
const SMALL: Size = Size {
    people: 60,
    organizations: 20,
    conversations: 300,
    promises: 60,
    threads: 12,
    events: 40,
};

pub(crate) fn commands() -> Vec<Command> {
    let named = |name: &'static str, about: &'static str| {
        let agent = Arg::new("agent")
            .required(true)
            .value_parser(clap::value_parser!(i64))
            .help("Its number, as circles agents shows it");
        Command::new(name).about(about).arg(agent)
    };
    vec![
        Command::new("init")
            .about("Makes a data directory with a new address book and circles.toml"),
        Command::new("status").about("The file, what is in it, the server and the copies"),
        Command::new("migrate").about("Brings the file to this version, and keeps a copy of it"),
        Command::new("check")
            .about("Reads everything again and compares it. Exits with 4 when something is wrong"),
        Command::new("agents")
            .about("The agents and their last record")
            .subcommand(
                Command::new("add")
                    .about("Adds an agent and shows its key, once")
                    .arg(Arg::new("name").required(true))
                    .arg(
                        Arg::new("read-only")
                            .long("read-only")
                            .action(ArgAction::SetTrue)
                            .help("It may read and record without this"),
                    ),
            )
            .subcommand(named("pause", "Lets an agent do nothing for now"))
            .subcommand(named("resume", "Lets a paused agent go on"))
            .subcommand(named(
                "remove",
                "Shuts an agent out. What it recorded stays",
            )),
        Command::new("backup").about("Makes a copy now, beside the ones of the nights"),
        Command::new("restore")
            .about("Puts a copy back. What it replaces is kept beside the copies")
            .arg(
                Arg::new("copy")
                    .required(true)
                    .help("The name of a copy, or a file"),
            ),
        Command::new("export")
            .about("Writes everything to one file")
            .arg(
                Arg::new("to").long("to").value_name("FILE").help(
                    "Without it, circles-<date>.json in this folder. - is the standard output",
                ),
            ),
        Command::new("log")
            .about("The last changes, who made them and when")
            .arg(
                Arg::new("limit")
                    .long("limit")
                    .value_parser(clap::value_parser!(u32))
                    .default_value("20"),
            ),
        Command::new("seed")
            .about("Fills a data directory that has no address book yet with invented people")
            .arg(
                Arg::new("large")
                    .long("large")
                    .action(ArgAction::SetTrue)
                    .help("Ten years and 40 000 conversations, for measuring"),
            ),
    ]
}

/// The address book, through its server or as a file.
enum Near {
    Server(Client),
    File {
        commands: Box<Commands>,
        _lock: Lock,
    },
}

impl Near {
    fn reach(place: &Place) -> Result<Self, Stop> {
        place.needs_a_book()?;
        let begun = Instant::now();
        loop {
            if let Some(address) = place.server() {
                return Ok(Self::Server(Client::new(address.url, address.token)));
            }
            if let Some(lock) = place.try_lock()? {
                return Ok(Self::File {
                    commands: Box::new(server::open(place)?),
                    _lock: lock,
                });
            }
            // Something has it and does not answer: a server that starts or stops, or a command.
            if begun.elapsed() > STARTING {
                return Err(place.in_use());
            }
            std::thread::sleep(LOOK);
        }
    }

    /// One of the owner's operations, or one of the registry.
    fn ask(&self, name: &str, input: Value) -> Result<Value, Problem> {
        let admin = ADMIN.iter().find(|one| one.definition.name == name);
        match self {
            Self::File { commands, .. } => match admin {
                Some(admin) => (admin.run)(input, commands),
                None => commands.call(name, input, Caller::Owner),
            },
            Self::Server(client) => {
                let definition = admin
                    .map(|one| &one.definition)
                    .or_else(|| Some(&operation(name)?.definition))
                    .ok_or_else(|| Problem::new(Code::Internal, format!("There is no {name}.")))?;
                let input = match input {
                    Value::Object(fields) => fields,
                    _ => Map::new(),
                };
                client.run(definition, input)
            }
        }
    }

    fn export(&self) -> Result<Vec<u8>, Problem> {
        match self {
            Self::File { commands, .. } => export(commands),
            Self::Server(client) => client.ask("GET", "/v1/admin/export", Vec::new()),
        }
    }
}

fn status(place: &Place) -> Result<Value, Stop> {
    let mut status = Near::reach(place)?.ask("status", Value::Null)?;
    status["server"] = match place.server() {
        Some(address) => json!({
            "url": address.url, "pid": address.pid, "version": address.version,
        }),
        None => Value::Null,
    };
    Ok(status)
}

fn write_export(place: &Place, given: &ArgMatches) -> Result<Option<Value>, Stop> {
    let content = Near::reach(place)?.export()?;
    let to = given.get_one::<String>("to").cloned();
    if to.as_deref() == Some("-") {
        std::io::stdout()
            .write_all(&content)
            .map_err(|error| failed("The export cannot be written", error))?;
        return Ok(None);
    }
    let to = match to {
        Some(to) => to,
        None => format!("circles-{}.json", server::clock()?.now().date),
    };
    // Never over a file that is there.
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(&to)
        .and_then(|mut file| file.write_all(&content))
        .map_err(|error| failed(format!("{to} cannot be written"), error))?;
    Ok(Some(did(format!("Wrote everything to {to}."))))
}

fn did(what: String) -> Value {
    json!({ "did": what })
}

fn init(place: &Place) -> Result<Value, Stop> {
    place.make()?;
    let _lock = place.lock()?;
    let path = place.settings();
    if !path.exists() {
        std::fs::write(&path, settings::USUAL)
            .map_err(|error| failed(format!("{} cannot be written", path.display()), error))?;
    }
    let there = place.book().exists();
    server::open(place)?;
    let folder = place.folder().display();
    Ok(did(if there {
        format!("There is an address book in {folder} already. It was left as it is.")
    } else {
        format!("Made an address book in {folder}.")
    }))
}

fn migrate(place: &Place) -> Result<Value, Stop> {
    place.needs_a_book()?;
    let _lock = place.lock()?;
    let from = file_version(&place.book()).map_err(|error| failed("The file", error))?;
    server::open(place)?;
    Ok(did(if from == FILE_VERSION {
        format!("The file is at version {from} already.")
    } else {
        format!(
            "Brought the file from version {from} to version {FILE_VERSION}. A copy of it as it was \
             is beside it."
        )
    }))
}

fn seed(place: &Place, large: bool) -> Result<Value, Stop> {
    place.make()?;
    let _lock = place.lock()?;
    if place.book().exists() {
        return Err(Problem::refused("There is an address book here already.")
            .next("Say another folder with --data-dir.")
            .into());
    }
    let commands = Commands::open(&place.book(), server::clock()?)?;
    let size = if large { LARGE } else { SMALL };
    let people = sample::generate(commands.clock().now().date, size);
    commands.fill("Made the sample.", &people)?;
    let folder = place.folder().display();
    Ok(did(format!("Made an invented address book in {folder}.")))
}

fn put_back(place: &Place, which: &str) -> Result<Value, Stop> {
    let named = place.backups().join(which);
    let copy = if named.is_file() {
        named
    } else {
        Path::new(which).to_owned()
    };
    if !copy.is_file() {
        return Err(
            Problem::new(Code::NotFound, format!("There is no copy {which}."))
                .next("circles status has the last ones.")
                .into(),
        );
    }
    let _lock = place.lock()?;
    let kept = restore(&place.book(), &copy, server::clock()?.now())?;
    let mut said = format!("Put back {}.", copy.display());
    if let Some(kept) = kept {
        said += &format!(" What was there is in {}.", kept.display());
    }
    Ok(json!({
        "did": said,
        "next": "Look at circles agents: one that was removed since then is back.",
    }))
}

fn agents(place: &Place, given: &ArgMatches) -> Result<Value, Stop> {
    let near = Near::reach(place)?;
    let answer = match given.subcommand() {
        None => near.ask("list_agents", Value::Null)?,
        Some(("add", given)) => {
            let may = if given.get_flag("read-only") {
                "read_only"
            } else {
                "read_and_record"
            };
            near.ask(
                "add_agent",
                json!({ "name": given.get_one::<String>("name"), "may": may }),
            )?
        }
        Some((what, given)) => {
            let agent = given.get_one::<i64>("agent");
            near.ask(&format!("{what}_agent"), json!({ "agent": agent }))?
        }
    };
    Ok(answer)
}

/// Runs an admin command. Its answer is none when it has written it already.
pub(crate) fn run(place: &Place, name: &str, given: &ArgMatches) -> Result<Option<Value>, Stop> {
    Ok(Some(match name {
        "init" => init(place)?,
        "migrate" => migrate(place)?,
        "seed" => seed(place, given.get_flag("large"))?,
        "status" => status(place)?,
        "agents" => agents(place, given)?,
        "backup" => Near::reach(place)?.ask("back_up", Value::Null)?,
        "restore" => {
            let which = given.get_one::<String>("copy").map_or("", |one| one);
            put_back(place, which)?
        }
        "export" => return write_export(place, given),
        "log" => {
            let limit = given.get_one::<u32>("limit");
            Near::reach(place)?.ask("log", json!({ "limit": limit }))?
        }
        "check" => {
            let checked = Near::reach(place)?.ask("check", Value::Null)?;
            if checked["fine"] != true {
                return Err(Stop::Wrong(checked));
            }
            checked
        }
        _ => {
            return Err(Problem::invalid(format!("There is no command {name}.")).into());
        }
    }))
}
