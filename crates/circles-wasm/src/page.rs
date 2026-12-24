//! The address book as the page holds it: what the server confirmed, with the writes that wait for
//! their answer on top.
//!
//! There is one [`Book`], the one shown. What is confirmed is that book with the waiting writes
//! taken back, so nothing is ever copied. Taking a few changes back and putting them in again costs
//! as much as the changes, however large the address book is.
//!
//! The answer to a write and the change in the stream are two ways the same version comes, and
//! either may be first. While a write is sent and has no answer, what comes is kept and not taken
//! in: it may be that very write, and it would show twice.

use std::collections::BTreeMap;

use circles_core::{
    Book, Broken, Change, Delta, Entity, Id, InOrder, Moment, Organization, Person, Snapshot,
};
use circles_ops::{Code, Context, Plan, Problem, WriteResult, next_days};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::Call;

/// What the server gives to start from.
#[derive(Deserialize)]
pub struct Start {
    /// Where to follow the stream from.
    at: String,
    /// The moment it is for a server whose clock stands still.
    now: Option<Moment>,
    book: Snapshot,
}

/// Where the page stands, after everything that may move it.
#[derive(Debug, Serialize)]
pub struct Status<'a> {
    /// The version the server confirmed.
    pub version: u64,
    /// Another number each time what is shown may have changed.
    pub turn: u64,
    /// What the address book was loaded with.
    pub at: &'a str,
    pub fixed: Option<Moment>,
    /// The moment everything is shown for.
    pub now: Moment,
    /// A change did not fit: the page has to load the address book again.
    pub lost: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Stage {
    Queued,
    /// Sent, maybe more than once, with no answer yet.
    Sent,
    /// Done by the server, at this version.
    Done(u64),
    Refused,
}

struct Waiting {
    number: Id,
    call: Call,
    stage: Stage,
    /// What it does to the book as it is shown now. Nothing when it no longer can.
    changes: Vec<Change>,
    /// The record it makes or changes.
    record: Option<Id>,
}

/// The records a write makes have numbers below zero, these apart from those of the next write.
const APART: Id = 1_000_000;

/// The number of the first record a write makes.
fn first(number: Id) -> Id {
    -number * APART
}

/// The new records among some changes, in the order they were made.
fn made(changes: &[Change]) -> Vec<(Entity, Id)> {
    let new = changes.iter().filter(|change| change.is_new());
    let mut made: Vec<_> = new.map(|change| (change.entity(), change.id())).collect();
    made.sort_by_key(|&(_, id)| InOrder(id));
    made
}

/// The entries a write makes on a profile are numbered from here, far above those of the server: an
/// agent may add one at the same time, and it takes the very number this one was about to have.
const ENTRIES: Id = 1_000_000_000;
const ENTRIES_APART: Id = 1_000;

/// The numbers of the entries a change puts on a profile, in the order they were made.
fn new_entries(change: &mut Change) -> Vec<&mut u32> {
    fn of<T>(side: &mut Option<T>, entries: fn(&mut T) -> Vec<&mut u32>) -> Vec<&mut u32> {
        side.as_mut().map(entries).unwrap_or_default()
    }
    fn new<T>(delta: &mut Delta<T>, entries: fn(&mut T) -> Vec<&mut u32>) -> Vec<&mut u32> {
        let before = of(&mut delta.before, entries);
        let mut new = of(&mut delta.after, entries);
        new.retain(|entry| !before.contains(entry));
        new.sort_unstable();
        new
    }
    match change {
        Change::Person(delta) => new(delta, Person::entries_mut),
        Change::Organization(delta) => new(delta, Organization::entries_mut),
        _ => Vec::new(),
    }
}

/// The numbers the page gave, each with the server's and the version that came with.
#[derive(Default)]
struct Names(BTreeMap<Id, (Id, u64)>);

impl Names {
    /// Puts the server's numbers known at a version in place of the page's. False when one has
    /// none.
    fn put(&self, value: &mut Value, version: u64) -> bool {
        let named = match value {
            Value::Number(number) => number.as_i64(),
            // A part of an address is a text.
            Value::String(text) if text.starts_with('-') => text.parse().ok(),
            Value::Array(all) => return self.put_each(all.iter_mut(), version),
            Value::Object(fields) => return self.put_each(fields.values_mut(), version),
            _ => None,
        };
        let ours = |id: &Id| *id <= -APART || (value.is_number() && *id >= ENTRIES);
        let Some(named) = named.filter(ours) else {
            return true;
        };
        match self.0.get(&named) {
            Some(&(real, since)) if since <= version => {
                *value = real.into();
                true
            }
            _ => false,
        }
    }

    /// Every one of them, even after one that has none.
    fn put_each<'a>(&self, all: impl Iterator<Item = &'a mut Value>, version: u64) -> bool {
        let mut found = true;
        for one in all {
            found &= self.put(one, version);
        }
        found
    }

    /// The records and the entries a write made here are the ones it made there.
    fn learn(&mut self, one: &mut Waiting, result: &mut WriteResult) {
        let version = result.version;
        let here = made(&one.changes);
        let there = made(result.patch.as_deref().unwrap_or_default());
        for &entity in Entity::ALL {
            let of = |all: &[(Entity, Id)]| -> Vec<Id> {
                let some = all.iter().filter(|(one, _)| *one == entity);
                some.map(|&(_, id)| id).collect()
            };
            let (here, there) = (of(&here), of(&there));
            // Someone it named may have been added in between. Which is which is then not told.
            if here.len() == there.len() {
                let there = there.into_iter().map(|id| (id, version));
                self.0.extend(here.into_iter().zip(there));
            }
        }
        if let (Some(here), Some(there)) = (one.record.filter(|&id| id < 0), result.record) {
            self.0.insert(here, (there, version));
        }
        for change in &mut one.changes {
            let real = self.0.get(&change.id()).map_or(change.id(), |&(id, _)| id);
            let here = new_entries(change);
            let mut patch = result.patch.iter_mut().flatten();
            let there = patch.find(|there| there.id() == real);
            let there = there.map(new_entries).unwrap_or_default();
            if here.len() == there.len() {
                let there = there.into_iter().map(|&mut entry| (entry.into(), version));
                self.0
                    .extend(here.into_iter().map(|&mut entry| entry.into()).zip(there));
            }
        }
    }
}

/// Empty until an address book is loaded.
pub struct Page {
    /// As it is shown. Its version is the one the server confirmed.
    book: Book,
    now: Moment,
    at: String,
    fixed: Option<Moment>,
    /// The writes that wait, in their order.
    waiting: Vec<Waiting>,
    /// Changes the server made that are not taken in yet, by version.
    arrived: BTreeMap<u64, Vec<Change>>,
    /// An address book loaded while a write had no answer.
    fresh: Option<Book>,
    real: Names,
    turn: u64,
    lost: bool,
}

impl Default for Page {
    fn default() -> Self {
        Self {
            book: Book::default(),
            now: Moment::FIRST,
            at: String::new(),
            fixed: None,
            waiting: Vec::new(),
            arrived: BTreeMap::new(),
            fresh: None,
            real: Names::default(),
            turn: 0,
            lost: false,
        }
    }
}

fn broken(broken: &Broken) -> Problem {
    Problem::new(Code::Internal, broken.to_string())
}

impl Page {
    pub fn load(&mut self, start: Start) -> Result<(), Problem> {
        self.fresh = Some(Book::load(start.book).map_err(|error| broken(&error))?);
        self.at = start.at;
        self.fixed = start.now;
        self.now = start.now.unwrap_or(self.now);
        self.lost = false;
        // The stream comes back with everything after it.
        self.arrived.clear();
        self.settle();
        Ok(())
    }

    pub fn status(&self) -> Status<'_> {
        Status {
            version: self.book.version,
            turn: self.turn,
            at: &self.at,
            fixed: self.fixed,
            now: self.now,
            lost: self.lost,
        }
    }

    pub fn now(&self) -> Moment {
        self.now
    }

    pub fn set_now(&mut self, now: Moment) {
        self.take_back();
        self.now = now;
        self.show();
    }

    pub fn change(&mut self, version: u64, patch: Vec<Change>) {
        if version > self.book.version || self.fresh.is_some() {
            self.arrived.insert(version, patch);
            self.settle();
        }
    }

    /// Shows a write, and says what it does. One that is refused here does not wait.
    pub fn write(&mut self, number: Id, call: Call) -> Result<WriteResult, Problem> {
        let plan = self.plan_own(&call, number)?;
        let before = next_days(&self.book, &plan.people, self.now);
        let applied = self.book.apply(&plan.changes);
        applied.map_err(|error| broken(&error))?;
        self.turn += 1;
        let after = Context::reading(&self.book, self.now);
        let result = plan.answer(&before, &after, self.book.version);
        self.waiting.push(Waiting {
            number,
            call,
            stage: Stage::Queued,
            changes: plan.changes,
            record: plan.record,
        });
        Ok(result)
    }

    /// The input of a waiting write as the server knows its records. From here on it may be done.
    pub fn send(&mut self, number: Id) -> Result<Value, Problem> {
        let gone = || Problem::refused("This was not saved, because what it is about was not.");
        let mut waiting = self.waiting.iter_mut();
        let one = waiting.find(|one| one.number == number).ok_or_else(gone)?;
        let mut input = one.call.input.clone();
        // The server is ahead of what is confirmed here.
        if !self.real.put(&mut input, u64::MAX) {
            return Err(gone());
        }
        one.stage = Stage::Sent;
        Ok(input)
    }

    pub fn done(&mut self, number: Id, mut result: WriteResult) {
        if let Some(one) = self.waiting.iter_mut().find(|one| one.number == number) {
            one.stage = Stage::Done(result.version);
            self.real.learn(one, &mut result);
        }
        if let Some(patch) = result.patch.take()
            && result.version > self.book.version
        {
            self.arrived.entry(result.version).or_insert(patch);
        }
        self.settle();
    }

    pub fn refused(&mut self, number: Id) {
        if let Some(one) = self.waiting.iter_mut().find(|one| one.number == number) {
            one.stage = Stage::Refused;
        }
        self.settle();
    }

    pub fn read(&self, mut call: Call, to: &mut Vec<u8>) -> Result<(), Problem> {
        let read = circles_ops::read(&call.name).ok_or_else(|| call.unknown())?;
        self.real.put(&mut call.input, self.book.version);
        (read.write_answer)(call.input, &Context::reading(&self.book, self.now), to)
    }

    /// What a write would do to what is shown.
    pub fn preview(&mut self, call: &Call) -> Result<WriteResult, Problem> {
        // Above the numbers of every write that waits.
        let plan = self.plan(call, -1)?;
        let would = plan.dry_run(&mut self.book, self.now);
        would.map_err(|error| broken(&error))
    }

    fn plan(&self, call: &Call, next_id: Id) -> Result<Plan, Problem> {
        let write = circles_ops::write(&call.name).ok_or_else(|| call.unknown())?;
        let mut input = call.input.clone();
        self.real.put(&mut input, self.book.version);
        let context = Context {
            next_id,
            ..Context::reading(&self.book, self.now)
        };
        (write.plan)(input, &context)
    }

    /// The plan of a write of the page, with the page's numbers for all that is new in it.
    fn plan_own(&self, call: &Call, number: Id) -> Result<Plan, Problem> {
        let mut plan = self.plan(call, first(number))?;
        let new = plan.changes.iter_mut().flat_map(new_entries);
        for (entry, number) in new.zip(ENTRIES + number * ENTRIES_APART..) {
            *entry = number.try_into().unwrap_or(*entry);
        }
        Ok(plan)
    }

    /// Takes in what came, as far as it can.
    fn settle(&mut self) {
        if self.waiting.iter().any(|one| one.stage == Stage::Sent) {
            return;
        }
        self.take_back();
        if let Some(fresh) = self.fresh.take() {
            self.book = fresh;
        }
        while let Some(patch) = self.arrived.remove(&(self.book.version + 1)) {
            // The server proved it before it told.
            if self.book.apply(&patch).is_err() {
                self.lost = true;
                break;
            }
            self.book.version += 1;
        }
        let version = self.book.version;
        self.arrived.retain(|&at, _| at > version);
        self.waiting.retain(|one| match one.stage {
            Stage::Done(at) => at > version,
            Stage::Refused => false,
            Stage::Queued | Stage::Sent => true,
        });
        self.show();
    }

    /// Leaves the book as the server confirmed it.
    fn take_back(&mut self) {
        for one in self.waiting.iter_mut().rev() {
            self.book.take_back(&one.changes);
            one.changes.clear();
        }
    }

    /// Plans the waiting writes again, in their order, on what is confirmed.
    fn show(&mut self) {
        self.turn += 1;
        let mut waiting = std::mem::take(&mut self.waiting);
        for one in &mut waiting {
            if let Ok(plan) = self.plan_own(&one.call, one.number)
                && self.book.apply(&plan.changes).is_ok()
            {
                one.changes = plan.changes;
                one.record = plan.record;
            }
        }
        self.waiting = waiting;
    }

    /// What is confirmed, what is shown, and the writes between the two, as the records are called
    /// at the confirmed version.
    #[cfg(any(test, feature = "stand-in"))]
    pub fn held(&mut self) -> Value {
        let shown = serde_json::json!(self.book);
        self.take_back();
        let confirmed = serde_json::json!(self.book);
        self.show();
        let waiting: Vec<_> = self
            .waiting
            .iter()
            .map(|one| {
                let mut call = one.call.clone();
                self.real.put(&mut call.input, self.book.version);
                serde_json::json!({ "number": one.number, "call": call })
            })
            .collect();
        serde_json::json!({ "confirmed": confirmed, "shown": shown, "waiting": waiting })
    }
}
