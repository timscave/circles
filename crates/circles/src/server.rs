//! `circles serve`: one server for a data directory, until it is asked to stop.

use std::future::Future;
use std::sync::Arc;
use std::time::Duration;

use circles_api::Api;
use circles_api::client::Address;
use circles_commands::{Clock, Commands, new_token};
use circles_ops::Problem;
use tokio::net::TcpListener;
use tokio::signal::unix::{SignalKind, signal};
use tokio::sync::oneshot;

use crate::place::Place;
use crate::settings;
use crate::stop::{Stop, failed};

/// How long a server that was started for an agent stays without anyone asking.
const UNUSED: Duration = Duration::from_secs(600);
/// How long the requests it has may take once it is asked to stop.
const LAST: Duration = Duration::from_secs(4);

/// The computer's clock, or one that stands still at `CIRCLES_NOW`.
pub(crate) fn clock() -> Result<Clock, Problem> {
    let Some(now) = std::env::var_os("CIRCLES_NOW").filter(|now| !now.is_empty()) else {
        return Ok(Clock::system());
    };
    now.to_str()
        .and_then(|now| now.parse().ok())
        .map(Clock::fixed)
        .ok_or_else(|| Problem::invalid("CIRCLES_NOW is not a moment like 2026-12-22T14:30."))
}

/// Ends when the system asks this process to stop.
fn asked_to_stop() -> std::io::Result<impl Future<Output = ()> + Send> {
    let mut interrupt = signal(SignalKind::interrupt())?;
    let mut terminate = signal(SignalKind::terminate())?;
    let mut hangup = signal(SignalKind::hangup())?;
    Ok(async move {
        tokio::select! {
            _ = interrupt.recv() => {}
            _ = terminate.recv() => {}
            _ = hangup.recv() => {}
        }
    })
}

/// The address book of a place whose lock this process has.
pub(crate) fn open(place: &Place) -> Result<Commands, Problem> {
    let nightly = settings::read(place)?.nightly;
    let commands = Commands::open(&place.book(), clock()?)?.with_copies(nightly);
    commands.start()?;
    Ok(commands)
}

/// Without a port it takes the one of the settings. 0 is any that is free.
pub(crate) fn serve(place: &Place, port: Option<u16>, quit_when_unused: bool) -> Result<(), Stop> {
    // What is wrong is said before anything is made.
    clock()?;
    let port = port.map_or_else(|| Ok(settings::read(place)?.port), Ok::<_, Problem>)?;
    place.make()?;
    let lock = place.lock()?;
    // Of a server that was killed.
    place.withdraw();
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()
        .map_err(|error| failed("The server cannot start", error))?;
    // Before the address is told: whoever reads it may ask to stop at once.
    let asked = runtime
        .block_on(async { asked_to_stop() })
        .map_err(|error| failed("The signals cannot be followed", error))?;

    let commands = Arc::new(open(place)?);
    let token = new_token();
    // An address only this computer reaches.
    let at = |error| failed(format!("Port {port} cannot be used"), error);
    let listener = runtime
        .block_on(TcpListener::bind(("127.0.0.1", port)))
        .map_err(at)?;
    let port = listener.local_addr().map_err(at)?.port();
    let api = Api::new(commands, token.clone());
    let unused = api.unused_for(UNUSED);
    let (stopping, stopped) = oneshot::channel();
    let until = async move {
        tokio::select! {
            () = asked => {}
            () = unused, if quit_when_unused => {}
        }
        let _ = stopping.send(());
    };
    let url = format!("http://127.0.0.1:{port}");
    println!(
        "Circles has the address book in {} at {url}. Ctrl C stops it.",
        place.folder().display(),
    );
    place.announce(&Address {
        pid: std::process::id(),
        port,
        url,
        token,
        version: env!("CARGO_PKG_VERSION").to_owned(),
    })?;
    let served = runtime.block_on(async {
        tokio::select! {
            served = api.serve(listener, until) => served,
            // A request that never ends does not keep it.
            () = async {
                let _ = stopped.await;
                tokio::time::sleep(LAST).await;
            } => Ok(()),
        }
    });
    place.withdraw();
    // What was being written ends before another server may have the file.
    drop(runtime);
    drop(lock);
    served.map_err(|error| failed("The server stopped", error).into())
}
