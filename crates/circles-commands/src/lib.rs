//! The registry of operations, and the service that runs them on one address book.
//!
//! [`ALL`] has every operation once, from [`circles_ops`]. The routes, the MCP tools and the
//! documents are made from it. [`Commands`] runs them.

pub mod admin;
mod backups;
mod clock;
mod commands;
mod envelope;
mod registry;
pub mod sample;
mod token;

pub use backups::{Backups, Copy, Nightly, restore};
pub use clock::Clock;
pub use commands::{Caller, Commands, Published};
pub use envelope::{Envelope, WriteResult};
pub use registry::{ALL, Operation, Run, operation};
pub use token::{new_key, new_token};
