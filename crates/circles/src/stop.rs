//! Why a command ended without doing what it was asked, and the exit code that says so.

use std::fmt;

use circles_ops::{Code, Problem};
use serde_json::Value;

/// The exit codes. 2 is also for a command line that cannot be read.
pub(crate) mod exit {
    pub(crate) const REFUSED: u8 = 1;
    pub(crate) const USAGE: u8 = 2;
    pub(crate) const IN_USE: u8 = 3;
    pub(crate) const WRONG: u8 = 4;
}

#[derive(Debug)]
pub(crate) enum Stop {
    /// The address book refused, or something failed.
    Problem(Problem),
    /// Another process has the data directory.
    InUse(String),
    /// Something in the file is not as it should be: the answer of the check.
    Wrong(Value),
}

impl Stop {
    pub(crate) fn code(&self) -> u8 {
        match self {
            Self::Problem(problem) if problem.code == Code::Invalid => exit::USAGE,
            Self::Problem(_) => exit::REFUSED,
            Self::InUse(_) => exit::IN_USE,
            Self::Wrong(_) => exit::WRONG,
        }
    }
}

impl From<Problem> for Stop {
    fn from(problem: Problem) -> Self {
        Self::Problem(problem)
    }
}

/// A file or the network failed at `what`.
pub(crate) fn failed(what: impl fmt::Display, error: impl fmt::Display) -> Problem {
    Problem::new(Code::Internal, format!("{what}: {error}."))
}
