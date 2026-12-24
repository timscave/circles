//! An address book that is asked and told by name, as the server does it. Every name is made up
//! here.
#![allow(dead_code)]

use circles_core::{Book, Id, Moment, Snapshot};
use circles_ops::{Code, Context, Plan, Problem, next_contacts, next_days};
use serde_json::{Value, json};

pub struct Desk {
    pub book: Book,
    pub now: Moment,
    /// The agent that asks.
    pub agent: Option<Id>,
}

/// Tuesday 22 December 2026, 14:30, with a circle every thirty days and one with no rhythm.
pub fn desk() -> Desk {
    let mut desk = Desk {
        book: Book::default(),
        now: "2026-12-22T14:30".parse().unwrap(),
        agent: None,
    };
    desk.tell("add_circle", json!({ "name": "Clients", "every": 30 }));
    desk.tell("add_circle", json!({ "name": "Personal" }));
    desk
}

impl Desk {
    fn context(&self) -> Context<'_> {
        Context {
            book: &self.book,
            now: self.now,
            next_id: self.book.last_id() + 1,
            agent: self.agent,
        }
    }

    pub fn ask(&self, name: &str, input: Value) -> Value {
        self.try_ask(name, input).unwrap()
    }

    pub fn try_ask(&self, name: &str, input: Value) -> Result<Value, Problem> {
        let read = circles_ops::read(name).unwrap_or_else(|| panic!("no read {name}"));
        (read.answer)(input, &self.context())
    }

    pub fn plan(&self, name: &str, input: Value) -> Result<Plan, Problem> {
        let write = circles_ops::write(name).unwrap_or_else(|| panic!("no write {name}"));
        (write.plan)(input, &self.context())
    }

    /// Does a write, and gives back what it did.
    pub fn tell(&mut self, name: &str, input: Value) -> Plan {
        self.try_tell(name, input)
            .unwrap_or_else(|problem| panic!("{name}: {problem}"))
    }

    pub fn try_tell(&mut self, name: &str, input: Value) -> Result<Plan, Problem> {
        let plan = self.plan(name, input)?;
        assert!(!plan.changes.is_empty(), "{name} changes nothing");
        self.book
            .apply(&plan.changes)
            .unwrap_or_else(|broken| panic!("{name}: {broken}"));
        self.book.check().unwrap();
        Ok(plan)
    }

    /// Does a write and gives the record it made.
    pub fn id(&mut self, name: &str, input: Value) -> Id {
        self.tell(name, input).record.unwrap()
    }

    pub fn refused(&self, name: &str, input: Value) -> Problem {
        self.plan(name, input)
            .map(|plan| plan.did)
            .expect_err("it should be refused")
    }

    pub fn code(&self, name: &str, input: Value) -> Code {
        self.refused(name, input).code
    }

    /// Someone in Clients.
    pub fn client(&mut self, name: &str) -> Id {
        self.id(
            "add_person",
            json!({ "name": name, "circles": ["Clients"] }),
        )
    }

    /// `21 Jan`: what a write says of the next contact of someone.
    pub fn moves(&mut self, name: &str, input: Value) -> String {
        let plan = self.plan(name, input).unwrap();
        let before = next_days(&self.book, &plan.people, self.now);
        self.book.apply(&plan.changes).unwrap();
        let after = next_contacts(&before, &Context::reading(&self.book, self.now));
        let texts: Vec<_> = after.into_iter().map(|one| one.text).collect();
        texts.join(", ")
    }

    /// Lets an agent in, and has it ask from here on.
    pub fn as_agent(&mut self) -> Id {
        let id = self.id(
            "add_agent",
            json!({ "name": "Scribe", "may": "read_and_record" }),
        );
        self.agent = Some(id);
        id
    }

    pub fn as_him(&mut self) {
        self.agent = None;
    }

    /// Every record there is, to compare. The numbers that were given count for nothing.
    pub fn records(&self) -> Snapshot {
        let book = &self.book;
        Snapshot {
            circles: book.circles().cloned().collect(),
            agents: book.agents().cloned().collect(),
            organizations: book.organizations().cloned().collect(),
            people: book.people().cloned().collect(),
            threads: book.threads().cloned().collect(),
            events: book.events().cloned().collect(),
            conversations: book.conversations().cloned().collect(),
            promises: book.promises().cloned().collect(),
            ..Snapshot::default()
        }
    }
}
