//! The data directory: where it is, what is in it, and who has it.

use std::fs::{File, OpenOptions, TryLockError};
use std::io::Write;
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::time::Duration;

use circles_api::client::{Address, answers};
use circles_ops::{Code, Problem};

use crate::stop::{Stop, failed};

/// How long a server that is starting may take to answer.
pub(crate) const STARTING: Duration = Duration::from_secs(10);
/// How often it is looked for.
pub(crate) const LOOK: Duration = Duration::from_millis(20);

pub(crate) struct Place(PathBuf);

/// Held as long as this process has the address book. The system lets go of it when the process
/// ends, however it ends.
pub(crate) struct Lock {
    _file: File,
}

impl Place {
    /// The folder that was asked for, or the one of the environment, or the usual one.
    pub(crate) fn find(asked: Option<&Path>) -> Result<Self, Problem> {
        let from = |name: &str| {
            std::env::var_os(name)
                .filter(|value| !value.is_empty())
                .map(PathBuf::from)
        };
        // The standard says that one that is not absolute is to be ignored.
        let data = || from("XDG_DATA_HOME").filter(|data| data.is_absolute());
        asked
            .map(Path::to_owned)
            .or_else(|| from("CIRCLES_DATA_DIR"))
            .or_else(|| data().map(|data| data.join("circles")))
            .or_else(|| from("HOME").map(|home| home.join(".local/share/circles")))
            .map(Self)
            .ok_or_else(|| {
                Problem::invalid("There is no home folder to keep the address book in.")
                    .next("Say where with --data-dir.")
            })
    }

    pub(crate) fn folder(&self) -> &Path {
        &self.0
    }

    pub(crate) fn book(&self) -> PathBuf {
        self.0.join("circles.db")
    }

    pub(crate) fn settings(&self) -> PathBuf {
        self.0.join("circles.toml")
    }

    pub(crate) fn backups(&self) -> PathBuf {
        self.0.join("backups")
    }

    fn address_file(&self) -> PathBuf {
        self.0.join("server.json")
    }

    /// Makes the folder, for its owner alone.
    pub(crate) fn make(&self) -> Result<(), Problem> {
        std::fs::DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(&self.0)
            .map_err(|error| failed(format!("{} cannot be made", self.0.display()), error))
    }

    /// The server that says it has this address book, whether it still answers or not.
    fn address(&self) -> Option<Address> {
        let text = std::fs::read_to_string(self.address_file()).ok()?;
        serde_json::from_str(&text).ok()
    }

    /// The server that has this address book.
    pub(crate) fn server(&self) -> Option<Address> {
        self.address().filter(|address| answers(&address.url))
    }

    /// Refuses to go on where there is no address book, rather than make an empty one.
    pub(crate) fn needs_a_book(&self) -> Result<(), Problem> {
        if self.book().exists() {
            return Ok(());
        }
        Err(Problem::new(
            Code::NotFound,
            format!("There is no address book in {}.", self.0.display()),
        )
        .next("Open the app once, or say where it is with --data-dir."))
    }

    /// Says where the server is, to whoever has this account: whole or not at all.
    pub(crate) fn announce(&self, address: &Address) -> Result<(), Problem> {
        let path = self.address_file();
        let making = path.with_extension("making");
        let write = || {
            let _ = std::fs::remove_file(&making);
            OpenOptions::new()
                .write(true)
                .create_new(true)
                .mode(0o600)
                .open(&making)?
                .write_all(&serde_json::to_vec(address)?)?;
            std::fs::rename(&making, &path)
        };
        write().map_err(|error| failed(format!("{} cannot be written", path.display()), error))
    }

    /// Takes back what `announce` said. Only who has the lock may.
    pub(crate) fn withdraw(&self) {
        let _ = std::fs::remove_file(self.address_file());
    }

    /// Takes the address book. `None` when another process has it.
    pub(crate) fn try_lock(&self) -> Result<Option<Lock>, Problem> {
        let path = self.0.join("circles.lock");
        let fault = |error| failed(format!("{} cannot be locked", path.display()), error);
        let file = OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .mode(0o600)
            .open(&path)
            .map_err(fault)?;
        match file.try_lock() {
            Ok(()) => Ok(Some(Lock { _file: file })),
            Err(TryLockError::WouldBlock) => Ok(None),
            Err(TryLockError::Error(error)) => Err(fault(error)),
        }
    }

    /// Takes the address book, or says who has it.
    pub(crate) fn lock(&self) -> Result<Lock, Stop> {
        self.try_lock()?.ok_or_else(|| self.in_use())
    }

    pub(crate) fn in_use(&self) -> Stop {
        let who = self.address().map_or_else(
            || "Another circles has".to_owned(),
            |address| format!("A server has, process {}, at {},", address.pid, address.url),
        );
        Stop::InUse(format!("{who} the address book in {}.", self.0.display()))
    }
}
