//! How `circles mcp` reaches the server: the one that has the address book, or one it starts.

use std::os::unix::process::CommandExt;
use std::process::{Child, Command, Stdio};
use std::sync::Arc;
use std::time::{Duration, Instant};

use circles_api::client::{Address, Client};
use circles_mcp::Reach;
use circles_ops::{Code, Problem};

use crate::place::Place;
use crate::stop::{Stop, exit, failed};

/// How long a server that is starting may take to answer.
const STARTING: Duration = Duration::from_secs(10);
/// How often it is looked for.
const LOOK: Duration = Duration::from_millis(20);

/// Starts a server that outlives this process.
fn start(place: &Place) -> Result<Child, Problem> {
    let program = std::env::current_exe().map_err(|error| failed("circles is not found", error))?;
    Command::new(program)
        .args(["serve", "--quit-when-unused", "--data-dir"])
        .arg(place.folder())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        // What stops the agent does not stop the server under it.
        .process_group(0)
        .spawn()
        .map_err(|error| failed("The server cannot start", error))
}

/// The server that has the address book, started in the background when there is none. That one stops
/// by itself once nobody has asked it anything for a while.
fn server_or_start(place: &Place) -> Result<Address, Problem> {
    if let Some(address) = place.server() {
        return Ok(address);
    }
    place.needs_a_book()?;
    let mut started = start(place)?;
    let begun = Instant::now();
    let found = loop {
        if let Some(address) = place.server() {
            break Some(address);
        }
        if let Ok(Some(ended)) = started.try_wait() {
            // Another one has the address book: it will answer, or it is on its way out.
            if ended.code() != Some(exit::IN_USE.into()) {
                break None;
            }
            started = start(place)?;
        }
        if begun.elapsed() > STARTING {
            break None;
        }
        std::thread::sleep(LOOK);
    };
    // It is this process's child: it is waited for, so that it does not stay as a dead one.
    std::thread::spawn(move || started.wait());
    found.ok_or_else(|| {
        Problem::new(Code::Internal, "The server did not start.").next("circles serve says why.")
    })
}

struct Here {
    place: Place,
    key: String,
}

impl Reach for Here {
    fn client(&self) -> Result<Client, Problem> {
        let address = server_or_start(&self.place)?;
        Ok(Client::new(address.url, self.key.clone()))
    }
}

/// `circles mcp`: always with the key of an agent, so that nothing one does is taken for the owner's.
pub(crate) fn mcp(place: Place, key: Option<String>) -> Result<(), Stop> {
    let key = key
        .map(|key| key.trim().to_owned())
        .filter(|key| key.starts_with("circles_"))
        .ok_or_else(|| {
            Problem::invalid("An agent needs its key.")
                .next("Make one in Settings, Agents, and give it as CIRCLES_KEY.")
        })?;
    circles_mcp::serve(Arc::new(Here { place, key }))
        .map_err(|error| failed("The agent was cut off", error).into())
}
