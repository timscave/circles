//! Runs the operations on one address book: reads side by side, writes one at a time.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, OnceLock, PoisonError, RwLock};

use circles_core::{Access, Agent, Book, Change, Circle, Colour, Id};
use circles_ops::{Code, Context, Kind, Plan, Problem, next_contacts, next_days};
use circles_store::{Entry, Logged, Once, Report, Store, StoreError};
use serde::Serialize;
use serde_json::Value;

use crate::backups::{Copying, Nightly};
use crate::registry::{Run, operation};
use crate::token::hash;
use crate::{Clock, Envelope, WriteResult, new_key};

/// Who asks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Caller {
    Owner,
    Agent(Id),
}

impl Caller {
    fn agent(self) -> Option<Id> {
        match self {
            Self::Owner => None,
            Self::Agent(id) => Some(id),
        }
    }
}

/// A change as the clients that follow get it: what it did to each record.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Published {
    pub version: u64,
    pub did: String,
    /// The agent that made it.
    pub agent: Option<Id>,
    pub patch: Vec<Change>,
}

impl From<Logged> for Published {
    fn from(logged: Logged) -> Self {
        Self {
            version: logged.version,
            did: logged.entry.did,
            agent: logged.entry.agent,
            patch: logged.changes,
        }
    }
}

type Follower = Box<dyn Fn(Published) + Send + Sync>;

pub struct Commands {
    path: PathBuf,
    clock: Clock,
    /// Held for the whole of a write. Always taken before the book.
    store: Mutex<Store>,
    book: RwLock<Book>,
    follower: OnceLock<Follower>,
    pub(crate) copying: Copying,
}

/// The circles of a new address book. He changes them in Settings.
const FIRST_CIRCLES: [(&str, Colour, Option<u16>); 6] = [
    ("Clients", Colour::Blue, Some(30)),
    ("Recruiters", Colour::Teal, Some(30)),
    ("Industry", Colour::Ochre, Some(42)),
    ("Peers", Colour::Violet, Some(60)),
    ("Mentors", Colour::Rust, Some(60)),
    ("Personal", Colour::Green, None),
];

/// The most changes a client catches up on one by one.
const MOST_MISSED: u32 = 500;

pub(crate) fn problem(error: StoreError) -> Problem {
    Problem::new(Code::Internal, error.to_string())
}

/// Says what was done last to a record that a write had seen before that.
fn stale(store: &Store, records: &[Id]) -> Result<Problem, Problem> {
    let last = match records.first() {
        Some(&record) => store.history(record).map_err(problem)?.pop(),
        None => None,
    };
    let last = last.map_or_else(
        || "It changed.".to_owned(),
        |last| last.entry.did.trim_end_matches('.').to_owned() + ".",
    );
    Ok(
        Problem::new(Code::Stale, format!("It changed in the meantime: {last}"))
            .next("Look at it again first."),
    )
}

fn to_value(answer: &impl Serialize) -> Result<Value, Problem> {
    serde_json::to_value(answer).map_err(|error| Problem::new(Code::Internal, error.to_string()))
}

impl Commands {
    /// Opens the file of an address book, and makes it when there is none.
    pub fn open(path: &Path, clock: Clock) -> Result<Self, Problem> {
        let (store, book) = Store::open(path).map_err(problem)?;
        Ok(Self {
            path: path.to_owned(),
            clock,
            store: Mutex::new(store),
            book: RwLock::new(book),
            follower: OnceLock::new(),
            copying: Copying::default(),
        })
    }

    /// Says when the copies are made and how many stay.
    pub fn with_copies(mut self, nightly: Nightly) -> Self {
        self.copying.nightly = nightly;
        self
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn clock(&self) -> &Clock {
        &self.clock
    }

    fn store(&self) -> MutexGuard<'_, Store> {
        self.store.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Tells about every change once, in the order of their versions. Only the first call counts.
    pub fn follow(&self, follower: impl Fn(Published) + Send + Sync + 'static) {
        let _ = self.follower.set(Box::new(follower));
    }

    /// Looks at the address book. No write changes it meanwhile.
    pub fn look<T>(&self, look: impl FnOnce(&Book) -> T) -> T {
        look(&self.book.read().unwrap_or_else(PoisonError::into_inner))
    }

    /// Compares the file with its changes and with the address book in memory.
    pub fn check(&self) -> Result<Report, Problem> {
        let store = self.store();
        self.look(|book| store.check(book)).map_err(problem)
    }

    /// The last changes, the newest first.
    pub(crate) fn log(&self, most: u32) -> Result<Vec<(u64, Entry)>, Problem> {
        self.store().last(most).map_err(problem)
    }

    /// Who has this key. None for one that is not known, or whose agent was removed.
    pub fn agent_of(&self, key: &str) -> Result<Option<Agent>, Problem> {
        let id = self.store().agent_of(&hash(key)).map_err(problem)?;
        Ok(id.and_then(|id| self.look(|book| book.agent(id).cloned())))
    }

    /// The changes after a version, for a client that lost its connection. None when they are too
    /// many, or when the version is not of this address book.
    pub fn missed(&self, version: u64) -> Result<Option<Vec<Published>>, Problem> {
        let store = self.store();
        if version > self.look(|book| book.version) {
            return Ok(None);
        }
        let missed = store.after(version, MOST_MISSED).map_err(problem)?;
        Ok(missed.map(|all| all.into_iter().map(Published::from).collect()))
    }

    /// Runs an operation. The input holds the fields of the envelope too, for a write.
    pub fn call(&self, name: &str, input: Value, caller: Caller) -> Result<Value, Problem> {
        let operation = operation(name).ok_or_else(|| {
            Problem::new(Code::NotFound, format!("There is no operation {name}."))
        })?;
        self.allow(operation.definition.kind, caller)?;
        match operation.run {
            Run::Read(answer) => self.look(|book| {
                answer(
                    input,
                    &Context {
                        book,
                        now: self.clock.now(),
                        next_id: 0,
                        agent: caller.agent(),
                    },
                )
            }),
            Run::Write(plan) => to_value(&self.write(name, input, caller, plan)?),
        }
    }

    /// Whether the caller may do this kind of thing.
    fn allow(&self, kind: Kind, caller: Caller) -> Result<(), Problem> {
        let Caller::Agent(id) = caller else {
            return Ok(());
        };
        let agent = self.look(|book| book.agent(id).cloned());
        let forbidden = |why: &str, next: &str| Err(Problem::new(Code::Forbidden, why).next(next));
        match agent {
            None => forbidden("This agent is not known.", "He adds it again in Settings."),
            Some(agent) if agent.removed => {
                forbidden("This agent was removed.", "He adds it again in Settings.")
            }
            Some(agent) if agent.paused => {
                forbidden("This agent is paused.", "He resumes it in Settings.")
            }
            Some(_) if !kind.is_for_agents() => forbidden(
                "Only he changes, closes or deletes.",
                "Tell him what to change.",
            ),
            Some(agent) if kind.writes() && agent.may != Access::ReadAndRecord => forbidden(
                "This agent may only read.",
                "He can let it record in Settings.",
            ),
            Some(_) => Ok(()),
        }
    }

    fn write(
        &self,
        name: &str,
        mut input: Value,
        caller: Caller,
        plan: impl FnOnce(Value, &Context<'_>) -> Result<Plan, Problem>,
    ) -> Result<WriteResult, Problem> {
        let envelope = Envelope::take(&mut input)?;
        let request = format!("{name} {input}");
        let mut store = self.store();
        if let Some(answer) = again(&store, &envelope, &request, caller)? {
            return Ok(answer);
        }
        let now = self.clock.now();
        let plan = self.look(|book| {
            let context = Context {
                book,
                now,
                next_id: book.last_id() + 1,
                agent: caller.agent(),
            };
            plan(input, &context)
        })?;

        let mut book = self.book.write().unwrap_or_else(PoisonError::into_inner);
        let (before, known) = (next_days(&book, &plan.people, now), book.last_id());
        let answer = |book: &Book, version| WriteResult {
            did: plan.did.clone(),
            version,
            dry_run: envelope.dry_run,
            record: plan.record.filter(|&id| !envelope.dry_run || id <= known),
            next_contacts: next_contacts(&before, book, now),
            notes: plan.notes.clone(),
            key: None,
            patch: envelope.patch.then(|| plan.changes.clone()),
        };
        if envelope.dry_run {
            return book
                .trial(&plan.changes, |book| answer(book, book.version))
                .map_err(|broken| problem(broken.into()));
        }
        let mut answered = None;
        let version = store
            .commit(
                &mut book,
                &plan.changes,
                envelope.based_on,
                |book, version| {
                    let answer = answered.insert(answer(book, version));
                    Entry {
                        at: now,
                        operation: name.to_owned(),
                        did: plan.did.clone(),
                        agent: caller.agent(),
                        reason: envelope.reason.clone(),
                        once: envelope.idempotency_key.clone().map(|key| Once {
                            key,
                            request,
                            answer: serde_json::to_string(answer).unwrap_or_default(),
                        }),
                    }
                },
            )
            .map_err(|error| match error {
                StoreError::Stale(records) => {
                    stale(&store, &records).unwrap_or_else(|problem| problem)
                }
                other => problem(other),
            })?;
        drop(book);
        let mut answer = answered.expect("a write that was made has its answer");
        match name {
            "add_agent" => {
                let key = new_key();
                let agent = plan.record.unwrap_or_default();
                store.keep_key(agent, &hash(&key)).map_err(problem)?;
                answer.key = Some(key);
            }
            "remove_agent" => store
                .drop_key(plan.record.unwrap_or_default())
                .map_err(problem)?,
            _ => {}
        }
        if let Some(follower) = self.follower.get() {
            follower(Published {
                version,
                did: plan.did,
                agent: caller.agent(),
                patch: plan.changes,
            });
        }
        // The next write waits until this one was told, so the clients get them in order.
        drop(store);
        Ok(answer)
    }

    /// Gives an address book nobody has used yet its first circles, which he changes as he likes.
    pub fn start(&self) -> Result<(), Problem> {
        if self.look(|book| book.version) > 0 {
            return Ok(());
        }
        let circles = FIRST_CIRCLES
            .iter()
            .zip(1..)
            .map(|(&(name, colour, every), id)| {
                Change::new(Circle {
                    id,
                    name: name.to_owned(),
                    colour,
                    every,
                })
            });
        self.fill("Started the address book.", &circles.collect::<Vec<_>>())
    }

    /// Fills an empty address book, in one change.
    pub fn fill(&self, did: &str, changes: &[Change]) -> Result<(), Problem> {
        let mut store = self.store();
        let mut book = self.book.write().unwrap_or_else(PoisonError::into_inner);
        if !book.is_empty() {
            return Err(Problem::refused("There is an address book here already."));
        }
        let entry = Entry {
            at: self.clock.now(),
            operation: "fill".to_owned(),
            did: did.to_owned(),
            agent: None,
            reason: None,
            once: None,
        };
        store
            .commit(&mut book, changes, None, |_, _| entry)
            .map_err(problem)?;
        Ok(())
    }
}

/// The first answer to a write that is sent a second time.
fn again(
    store: &Store,
    envelope: &Envelope,
    request: &str,
    caller: Caller,
) -> Result<Option<WriteResult>, Problem> {
    let Some(key) = envelope.idempotency_key.as_deref() else {
        return Ok(None);
    };
    let Some(first) = store.once(caller.agent(), key).map_err(problem)? else {
        return Ok(None);
    };
    if first.request != request {
        return Err(
            Problem::invalid("This idempotency key was used for another write.")
                .next("Choose another key."),
        );
    }
    serde_json::from_str(&first.answer)
        .map(Some)
        .map_err(|error| Problem::new(Code::Internal, error.to_string()))
}
