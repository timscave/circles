//! A copy of the address book every night, beside it. Each copy is opened and checked before it takes
//! its name, and holds up no write.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use circles_core::{Date, Moment, Time, format};
use circles_ops::{Code, Problem};
use circles_store::{Store, copy_file};
use schemars::JsonSchema;
use serde::Serialize;

use crate::Commands;
use crate::commands::problem;

/// When copies are made and how many stay.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Nightly {
    pub at: Time,
    pub keep: usize,
}

impl Default for Nightly {
    fn default() -> Self {
        Self {
            at: Time::new(3, 0).expect("three o'clock is a time"),
            keep: 30,
        }
    }
}

#[derive(Default)]
pub(crate) struct Copying {
    pub(crate) nightly: Nightly,
    /// Held while one is made. Has why the last one failed.
    failed: Mutex<Option<String>>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, JsonSchema)]
pub struct Copy {
    pub name: String,
    pub on: Date,
    /// The time it was made.
    pub at: Time,
    pub bytes: u64,
}

/// The copies, and how it goes with them.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, JsonSchema)]
pub struct Backups {
    /// `Every night, on this PC. Last one today 03:00.`
    pub text: String,
    /// Why the last one could not be made.
    pub trouble: Option<String>,
    pub folder: String,
    /// The newest first.
    pub copies: Vec<Copy>,
}

/// When a copy was made, from its name: `circles-2026-12-22-0300.db`.
fn made(name: &str) -> Option<Moment> {
    let (on, at) = name
        .strip_prefix("circles-")?
        .strip_suffix(".db")?
        .rsplit_once('-')?;
    let (hour, minute) = at.split_at_checked(2)?;
    Some(Moment::new(
        on.parse().ok()?,
        format!("{hour}:{minute}").parse().ok()?,
    ))
}

fn name(at: Moment) -> String {
    let (hour, minute) = (at.time.hour(), at.time.minute());
    format!("circles-{}-{hour:02}{minute:02}.db", at.date)
}

fn fault(error: impl std::fmt::Display) -> Problem {
    Problem::new(
        Code::Internal,
        format!("The copy could not be made: {error}."),
    )
}

/// The copies of a folder, the newest first.
fn copies(folder: &Path) -> Vec<Copy> {
    let mut copies: Vec<_> = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|file| {
            let name = file.file_name().into_string().ok()?;
            let at = made(&name)?;
            Some(Copy {
                on: at.date,
                at: at.time,
                bytes: file.metadata().ok()?.len(),
                name,
            })
        })
        .collect();
    copies.sort_by(|one, other| other.name.cmp(&one.name));
    copies
}

/// Copies the address book at `from`, and gives the copy its name once it was read back whole.
fn copy(from: &Path, to: &Path) -> Result<(), Problem> {
    let making = to.with_extension("making");
    let _ = fs::remove_file(&making);
    copy_file(from, &making).map_err(problem)?;
    let found = {
        let (store, book) = Store::open(&making).map_err(problem)?;
        store.check(&book).map_err(problem)?
    };
    if let Some(wrong) = found.problems.first() {
        let _ = fs::remove_file(&making);
        return Err(Problem::refused(format!("The copy is not whole. {wrong}")));
    }
    fs::rename(&making, to).map_err(fault)
}

impl Commands {
    fn folder(&self) -> PathBuf {
        self.path().with_file_name("backups")
    }

    pub fn backups(&self) -> Backups {
        let folder = self.folder();
        let copies = copies(&folder);
        let last = copies.first().map(|last| Moment::new(last.on, last.at));
        let today = self.clock().now().date;
        let last = last.map_or_else(
            || "None yet.".to_owned(),
            |at| format!("Last one {}.", format::moment(at, today)),
        );
        let failed = &self.copying.failed;
        Backups {
            text: format!("Every night, on this PC. {last}"),
            trouble: failed
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .clone(),
            folder: folder.display().to_string(),
            copies,
        }
    }

    /// Makes a copy now, and removes the oldest past the ones kept.
    pub fn back_up(&self) -> Result<(), Problem> {
        let mut failed = self
            .copying
            .failed
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let folder = self.folder();
        let done = fs::create_dir_all(&folder)
            .map_err(fault)
            .and_then(|()| copy(self.path(), &folder.join(name(self.clock().now()))));
        *failed = done.as_ref().err().map(ToString::to_string);
        done?;
        for old in copies(&folder).into_iter().skip(self.copying.nightly.keep) {
            let _ = fs::remove_file(folder.join(old.name));
        }
        Ok(())
    }

    /// Makes the copy of the last night when there is none, because no server ran then. An address
    /// book nobody has put anyone in has nothing to lose.
    pub fn back_up_when_due(&self) -> Result<(), Problem> {
        let now = self.clock().now();
        let tonight = Moment::new(now.date, self.copying.nightly.at);
        let night = if now >= tonight {
            tonight
        } else {
            Moment::new(now.date.shifted(-1), self.copying.nightly.at)
        };
        let is_there = copies(&self.folder()).iter().any(|copy| {
            let at = Moment::new(copy.on, copy.at);
            night <= at && at <= now
        });
        let is_empty =
            self.look(|book| book.people().len() == 0 && book.organizations().len() == 0);
        if is_there || is_empty {
            return Ok(());
        }
        self.back_up()
    }
}

/// Puts a copy in the place of the address book at `path`, which nothing may have open. The copy
/// stays, and so does what it replaces, whatever state that is in: says where.
pub fn restore(path: &Path, from: &Path, now: Moment) -> Result<Option<PathBuf>, Problem> {
    let whole = path.with_extension("restored");
    copy(from, &whole)?;
    let folder = path.with_file_name("backups");
    let mut kept = None;
    if path.exists() {
        fs::create_dir_all(&folder).map_err(fault)?;
        let place = folder.join(format!("replaced-{}", name(now)));
        // SQLite has files beside the file.
        for ending in ["", "-wal", "-shm"] {
            let beside = |path: &Path| {
                let mut name = path.as_os_str().to_owned();
                name.push(ending);
                PathBuf::from(name)
            };
            if beside(path).exists() {
                fs::rename(beside(path), beside(&place)).map_err(fault)?;
            }
        }
        kept = Some(place);
    }
    fs::rename(&whole, path).map_err(fault)?;
    Ok(kept)
}
