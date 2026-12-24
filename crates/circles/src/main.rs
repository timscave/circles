//! The `circles` binary: the server, and what looks after its address book.

use std::io::Write;
use std::path::PathBuf;
use std::process::ExitCode;

use clap::{Arg, ArgAction, ArgMatches, Command};
use serde_json::{Value, json};

mod admin;
mod place;
mod print;
mod reach;
mod server;
mod settings;
mod stop;

use place::Place;
use stop::Stop;

const AFTER: &str = "\
Exit codes: 0 done, 1 refused or failed, 2 not understood, 3 another process has the data directory, \
4 the check found something.";

fn command_line() -> Command {
    Command::new("circles")
        .version(env!("CARGO_PKG_VERSION"))
        .about("Stay close to the people who matter")
        .after_help(AFTER)
        .subcommand_required(true)
        .arg_required_else_help(true)
        .arg(
            Arg::new("data-dir")
                .long("data-dir")
                .global(true)
                .value_name("FOLDER")
                .value_parser(clap::value_parser!(PathBuf))
                .help("Where the address book is. Without it: $CIRCLES_DATA_DIR, or ~/.local/share/circles"),
        )
        .arg(
            Arg::new("json")
                .long("json")
                .global(true)
                .action(ArgAction::SetTrue)
                .help("Answer in JSON"),
        )
        .subcommand(
            Command::new("serve")
                .about("Runs the server on this computer until it is stopped")
                .arg(
                    Arg::new("port")
                        .long("port")
                        .value_parser(clap::value_parser!(u16))
                        .help("Without it, the one of circles.toml, or any that is free"),
                )
                .arg(
                    Arg::new("quit-when-unused")
                        .long("quit-when-unused")
                        .action(ArgAction::SetTrue)
                        .help("Stop after ten minutes in which nobody asked anything"),
                ),
        )
        .subcommand(
            Command::new("mcp")
                .about("Lets an agent on this computer read and record, over MCP")
                .arg(
                    Arg::new("key")
                        .long("key")
                        .value_name("KEY")
                        .help("The key of the agent, from Settings. Without it: $CIRCLES_KEY, which other programs cannot see"),
                ),
        )
        .subcommands(admin::commands())
}

/// What a command answers. None when it has written it already.
fn run(given: &ArgMatches) -> Result<Option<Value>, Stop> {
    let place = Place::find(given.get_one::<PathBuf>("data-dir").map(PathBuf::as_path))?;
    match given.subcommand() {
        Some(("serve", given)) => {
            let port = given.get_one("port").copied();
            server::serve(&place, port, given.get_flag("quit-when-unused")).map(|()| None)
        }
        Some(("mcp", given)) => {
            let key = given.get_one::<String>("key").cloned();
            reach::mcp(place, key.or_else(|| std::env::var("CIRCLES_KEY").ok())).map(|()| None)
        }
        Some((name, given)) => admin::run(&place, name, given),
        None => Ok(None),
    }
}

fn pretty(value: &Value) -> String {
    serde_json::to_string_pretty(value).unwrap_or_else(|_| value.to_string()) + "\n"
}

fn say(answer: &Value, as_json: bool) {
    let text = if as_json {
        pretty(answer)
    } else {
        print::answer(answer)
    };
    // A reader that left, like `head`, is no failure.
    let _ = std::io::stdout().write_all(text.as_bytes());
}

fn main() -> ExitCode {
    let given = command_line().get_matches();
    let as_json = given.get_flag("json");
    match run(&given) {
        Ok(answer) => {
            if let Some(answer) = answer {
                say(&answer, as_json);
            }
            ExitCode::SUCCESS
        }
        Err(stop) => {
            let code = stop.code();
            match stop {
                Stop::Problem(problem) if as_json => eprint!("{}", pretty(&json!(problem))),
                Stop::Problem(problem) => eprint!("{}", print::problem(&problem)),
                Stop::InUse(who) if as_json => {
                    eprint!("{}", pretty(&json!({ "code": "in_use", "message": who })));
                }
                Stop::InUse(who) => eprintln!("{who}"),
                Stop::Wrong(checked) => say(&checked, as_json),
            }
            ExitCode::from(code)
        }
    }
}
