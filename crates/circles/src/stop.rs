//! Why a command ended without doing what it was asked, and the exit code that says so.

use std::fmt;

use circles_ops::{Code, Problem};

/// The exit codes. 2 is also for a command line that cannot be read.
pub(crate) mod exit {
    pub(crate) const REFUSED: u8 = 1;
    pub(crate) const USAGE: u8 = 2;
    pub(crate) const IN_USE: u8 = 3;
}

#[derive(Debug)]
pub(crate) enum Stop {
    /// The address book refused, or something failed.
    Problem(Problem),
    /// Another process has the data directory.
    InUse(String),
}

impl Stop {
    pub(crate) fn code(&self) -> u8 {
        match self {
            Self::Problem(problem) if problem.code == Code::Invalid => exit::USAGE,
            Self::Problem(_) => exit::REFUSED,
            Self::InUse(_) => exit::IN_USE,
        }
    }
}

impl fmt::Display for Stop {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Problem(problem) => problem.fmt(f),
            Self::InUse(who) => f.write_str(who),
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
