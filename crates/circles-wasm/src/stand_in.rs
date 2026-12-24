//! A stand-in for the server, for the mock mode and the tests of the page: the same operations on
//! an address book in memory. It keeps nothing, and has no keys of agents.

use std::collections::BTreeMap;

use circles_core::sample::{LARGE, SMALL, Size, generate};
use circles_core::{Book, Change, Id, Moment};
use circles_ops::{Code, Context, Envelope, Problem, WriteResult, next_days};
use serde::{Deserialize, Serialize};

use crate::{Call, written};

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Ask {
    /// Starts a server on a generated address book, or on one with nothing in it.
    Open {
        now: Moment,
        #[serde(default)]
        sample: Option<Sample>,
        /// Whether its clock stands still there.
        #[serde(default)]
        fixed: bool,
    },
    Now {
        now: Moment,
    },
    /// `GET /v1/snapshot`
    Snapshot,
    /// What `GET /v1/stream` has after an `at`.
    Missed {
        after: String,
    },
    /// A write, with the fields every write takes. An agent's when one is named.
    Write {
        call: Call,
        #[serde(default)]
        agent: Option<Id>,
    },
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Sample {
    Small,
    Large,
}

impl Sample {
    fn size(self) -> Size {
        match self {
            Self::Small => SMALL,
            Self::Large => LARGE,
        }
    }
}

/// A change as the stream has it.
#[derive(Serialize)]
struct Published {
    at: String,
    version: u64,
    did: String,
    agent: Option<Id>,
    patch: Vec<Change>,
}

#[derive(Serialize)]
struct Snapshot<'a> {
    at: String,
    now: Option<Moment>,
    book: &'a Book,
}

pub struct StandIn {
    book: Book,
    now: Moment,
    fixed: bool,
    published: Vec<Published>,
    /// The answers to the writes that had a key.
    answers: BTreeMap<String, WriteResult>,
}

fn place(version: u64) -> String {
    format!("stand-in-{version}")
}

pub fn answer(server: &mut Option<StandIn>, ask: Ask) -> Vec<u8> {
    if let Ask::Open { now, sample, fixed } = ask {
        let mut book = Book::default();
        if let Some(sample) = sample {
            book.apply(&generate(now.date, sample.size()))
                .expect("the sample is sound");
            book.version += 1;
        }
        *server = Some(StandIn {
            book,
            now,
            fixed,
            published: Vec::new(),
            answers: BTreeMap::new(),
        });
        return written(Ok(()));
    }
    let Some(server) = server else {
        return written::<()>(Err(Problem::new(
            Code::Internal,
            "No stand-in was started.",
        )));
    };
    match ask {
        Ask::Open { .. } => written(Ok(())),
        Ask::Now { now } => {
            server.now = now;
            written(Ok(()))
        }
        Ask::Snapshot => written(Ok(Snapshot {
            at: place(server.book.version),
            now: server.fixed.then_some(server.now),
            book: &server.book,
        })),
        Ask::Missed { after } => {
            let version = after.rsplit('-').next().and_then(|at| at.parse().ok());
            let missed = server.published.iter();
            let missed = missed.filter(|one| Some(one.version) > version);
            written(Ok(missed.collect::<Vec<_>>()))
        }
        Ask::Write { call, agent } => written(server.write(call, agent)),
    }
}

impl StandIn {
    fn write(&mut self, mut call: Call, agent: Option<Id>) -> Result<WriteResult, Problem> {
        let write = circles_ops::write(&call.name).ok_or_else(|| call.unknown())?;
        let envelope = Envelope::take(&mut call.input)?;
        let first = envelope.idempotency_key.as_ref();
        if let Some(first) = first.and_then(|key| self.answers.get(key)) {
            return Ok(first.clone());
        }
        let context = Context {
            next_id: self.book.last_id() + 1,
            agent,
            ..Context::reading(&self.book, self.now)
        };
        let plan = (write.plan)(call.input, &context)?;
        let internal =
            |broken: circles_core::Broken| Problem::new(Code::Internal, broken.to_string());
        if envelope.dry_run {
            return plan.dry_run(&mut self.book, self.now).map_err(internal);
        }
        if let Some(seen) = envelope.based_on {
            self.touched_since(seen, &plan.changes)?;
        }
        let before = next_days(&self.book, &plan.people, self.now);
        self.book.apply(&plan.changes).map_err(internal)?;
        self.book.version += 1;
        let version = self.book.version;
        let after = Context::reading(&self.book, self.now);
        let result = WriteResult {
            patch: envelope.patch.then(|| plan.changes.clone()),
            key: (call.name == "add_agent").then(|| "a-key-of-the-sample".to_owned()),
            ..plan.answer(&before, &after, version)
        };
        self.published.push(Published {
            at: place(version),
            version,
            did: plan.did,
            agent,
            patch: plan.changes,
        });
        if let Some(key) = envelope.idempotency_key {
            self.answers.insert(key, result.clone());
        }
        Ok(result)
    }

    fn touched_since(&self, seen: u64, changes: &[Change]) -> Result<(), Problem> {
        let touches = |one: &&Published| {
            let mut ids = one.patch.iter().map(Change::id);
            one.version > seen && ids.any(|id| changes.iter().any(|now| now.id() == id))
        };
        match self.published.iter().rfind(touches) {
            None => Ok(()),
            Some(last) => {
                let did = last.did.trim_end_matches('.');
                let message = format!("It changed in the meantime: {did}.");
                Err(Problem::new(Code::Stale, message).next("Look at it again first."))
            }
        }
    }
}
