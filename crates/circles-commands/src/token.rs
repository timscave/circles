//! What lets someone in: the owner's token of one launch, and the keys of agents.

use sha2::{Digest, Sha256};

fn hex(bytes: &[u8]) -> String {
    use std::fmt::Write;
    bytes.iter().fold(String::new(), |mut text, byte| {
        let _ = write!(text, "{byte:02x}");
        text
    })
}

pub fn new_token() -> String {
    let mut bytes = [0; 32];
    getrandom::fill(&mut bytes).expect("the system has random numbers");
    hex(&bytes)
}

/// The key of an agent. Its beginning says what it is for whoever finds one.
pub fn new_key() -> String {
    format!("circles_{}", new_token())
}

/// What the file keeps of an agent's key.
pub(crate) fn hash(key: &str) -> String {
    hex(&Sha256::digest(key))
}
