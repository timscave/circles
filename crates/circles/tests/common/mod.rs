//! Runs the `circles` binary on a data directory of its own.
#![allow(dead_code, unreachable_pub)]

use std::path::PathBuf;
use std::process::{Child, Command, Output, Stdio};
use std::time::{Duration, Instant};

use circles_api::client::{Address, Client};
use serde_json::Value;

pub struct Circles {
    folder: tempfile::TempDir,
}

/// What a command answered.
#[derive(Debug)]
pub struct Said {
    pub code: i32,
    pub out: String,
    pub err: String,
}

impl From<Output> for Said {
    fn from(output: Output) -> Self {
        let text = |bytes| String::from_utf8(bytes).unwrap();
        Self {
            code: output.status.code().unwrap_or(-1),
            out: text(output.stdout),
            err: text(output.stderr),
        }
    }
}

/// A server, killed when it is dropped.
pub struct Serving {
    pub child: Child,
    pub address: Address,
}

impl Drop for Serving {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// Asks a process to stop, as the system does.
pub fn ask_to_stop(pid: u32) {
    let pid = pid.to_string();
    let done = Command::new("kill").args(["-s", "TERM", &pid]).status();
    assert!(done.unwrap().success());
}

impl Serving {
    pub fn ask_to_stop(&self) {
        ask_to_stop(self.child.id());
    }

    pub fn client(&self) -> Client {
        Client::new(self.address.url.clone(), self.address.token.clone())
    }

    pub fn get(&self, path: &str) -> Value {
        serde_json::from_slice(&self.client().ask("GET", path, Vec::new()).unwrap()).unwrap()
    }

    pub fn send(&self, method: &str, path: &str, body: &Value) -> Value {
        let body = body.to_string().into_bytes();
        serde_json::from_slice(&self.client().ask(method, path, body).unwrap()).unwrap()
    }
}

impl Circles {
    pub fn new() -> Self {
        Self {
            folder: tempfile::tempdir().unwrap(),
        }
    }

    /// The data directory. It is not there before the first command makes it.
    pub fn data(&self) -> PathBuf {
        self.folder.path().join("data")
    }

    pub fn file(&self, name: &str) -> PathBuf {
        self.data().join(name)
    }

    pub fn command(&self, args: &[&str]) -> Command {
        let mut command = Command::new(env!("CARGO_BIN_EXE_circles"));
        command
            .args(args)
            .env("CIRCLES_DATA_DIR", self.data())
            .env("CIRCLES_NOW", "2026-12-22T14:30")
            .current_dir(self.folder.path())
            .stdin(Stdio::null());
        command
    }

    pub fn run(&self, args: &[&str]) -> Said {
        self.command(args).output().unwrap().into()
    }

    pub fn serve(&self) -> Serving {
        let mut command = self.command(&["serve"]);
        let child = command.stdout(Stdio::null()).stderr(Stdio::inherit());
        let child = child.spawn().unwrap();
        let address = wait(|| self.address().filter(|address| address.pid == child.id()));
        Serving { child, address }
    }

    pub fn address(&self) -> Option<Address> {
        let text = std::fs::read_to_string(self.file("server.json")).ok()?;
        serde_json::from_str(&text).ok()
    }
}

pub fn wait<T>(mut until: impl FnMut() -> Option<T>) -> T {
    let start = Instant::now();
    loop {
        if let Some(found) = until() {
            return found;
        }
        assert!(start.elapsed() < Duration::from_secs(20), "it never came");
        std::thread::sleep(Duration::from_millis(5));
    }
}
