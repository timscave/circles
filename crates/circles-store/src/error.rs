use std::fmt;

use circles_core::{Broken, Id};

pub type Result<T> = std::result::Result<T, StoreError>;

#[derive(Debug)]
pub enum StoreError {
    /// The file was written by a later version of the program.
    Newer {
        file: usize,
        known: usize,
    },
    /// These records changed since the version the write was based on.
    Stale(Vec<Id>),
    /// The changes do not fit the address book.
    Broken(Broken),
    /// Something in the file is not what this program writes there.
    Unreadable(String),
    Sql(rusqlite::Error),
    Io(std::io::Error),
}

impl fmt::Display for StoreError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Newer { file, known } => write!(
                f,
                "The address book was written by a later version of Circles (file version {file}, \
                 this one knows {known})."
            ),
            Self::Stale(_) => write!(f, "It changed in the meantime."),
            Self::Broken(broken) => {
                write!(f, "The change does not fit the address book: {broken}.")
            }
            Self::Unreadable(what) => write!(f, "The file cannot be read: {what}."),
            Self::Sql(error) => write!(f, "The file cannot be used: {error}."),
            Self::Io(error) => write!(f, "The file cannot be used: {error}."),
        }
    }
}

impl std::error::Error for StoreError {}

impl From<Broken> for StoreError {
    fn from(broken: Broken) -> Self {
        Self::Broken(broken)
    }
}

impl From<rusqlite::Error> for StoreError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Sql(error)
    }
}

impl From<std::io::Error> for StoreError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error)
    }
}

impl From<serde_json::Error> for StoreError {
    fn from(error: serde_json::Error) -> Self {
        Self::Unreadable(error.to_string())
    }
}
