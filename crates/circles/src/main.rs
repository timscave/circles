//! The `circles` binary: the server, and what looks after its address book.

use std::path::PathBuf;
use std::process::ExitCode;

use clap::{Arg, ArgAction, ArgMatches, Command};

mod place;
mod reach;
mod server;
mod stop;

use place::Place;
use stop::Stop;

const AFTER: &str = "\
Exit codes: 0 done, 1 refused or failed, 2 not understood, 3 another process has the data directory.";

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
        .subcommand(
            Command::new("serve")
                .about("Runs the server on this computer until it is stopped")
                .arg(
                    Arg::new("port")
                        .long("port")
                        .value_parser(clap::value_parser!(u16))
                        .help("Without it, any port that is free"),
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
}

fn run(given: &ArgMatches) -> Result<(), Stop> {
    let place = Place::find(given.get_one::<PathBuf>("data-dir").map(PathBuf::as_path))?;
    match given.subcommand() {
        Some(("serve", given)) => {
            let port = given.get_one("port").copied().unwrap_or(0);
            server::serve(&place, port, given.get_flag("quit-when-unused"))
        }
        Some(("mcp", given)) => {
            let key = given.get_one::<String>("key").cloned();
            reach::mcp(place, key.or_else(|| std::env::var("CIRCLES_KEY").ok()))
        }
        _ => Ok(()),
    }
}

fn main() -> ExitCode {
    match run(&command_line().get_matches()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(stop) => {
            eprintln!("{stop}");
            ExitCode::from(stop.code())
        }
    }
}
