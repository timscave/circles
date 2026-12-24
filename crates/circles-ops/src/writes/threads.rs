use circles_core::{Ending, Id, Outcome, Thread, format};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::organizations::place;
use super::{define_write, line, long, named, nothing_to_do, somebody};
use crate::draft::Draft;
use crate::names;
use crate::{Context, Plan, Problem, Ref, given};

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct StartThreadInput {
    /// What he is trying to land.
    pub title: String,
    /// Its people, by id or name.
    pub with: Vec<Ref>,
    #[serde(default)]
    pub about: String,
    /// The organization it concerns, by id or name. A name that is not there yet adds it.
    #[serde(default)]
    pub organization: Option<Ref>,
    /// The organization is another one than those with a name like it.
    #[serde(default)]
    pub new_organization: bool,
    /// Contact its people every 7, 14 or 30 days while it is open.
    #[serde(default)]
    pub every: Option<u16>,
}

define_write! {
    START_THREAD = start_thread(StartThreadInput), Post "/threads", Edit,
    "Start a thread",
    "Starts one thing he is trying to land that takes several people, such as a job or a project."
}

/// Every week, two weeks or month.
fn thread_rhythm(every: u16) -> Result<u16, Problem> {
    if [7, 14, 30].contains(&every) {
        Ok(every)
    } else {
        Err(Problem::invalid(
            "A thread has a rhythm of 7, 14 or 30 days.",
        ))
    }
}

fn start_thread(input: StartThreadInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let people = names::people(book, &input.with)?;
    somebody(&people, "A thread")?;
    let mut draft = Draft::new(context);
    let organization = match &input.organization {
        Some(named) => place(&mut draft, named, input.new_organization)?,
        None => None,
    };
    let thread = Thread {
        id: draft.id(),
        title: named(&input.title, "What you are trying to land")?,
        people: people.clone(),
        since: context.today(),
        about: long(&input.about, "What it is about")?,
        organization: organization.and_then(|at| at.organization()),
        every: input.every.map(thread_rhythm).transpose()?,
        ended: None,
    };
    let did = format!("Started {}.", thread.title);
    let id = draft.add(thread);
    Ok(draft.plan(did, id).about(people))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditThreadInput {
    pub thread: Ref,
    #[serde(default)]
    pub title: Option<String>,
    /// Everyone in it.
    #[serde(default)]
    pub with: Option<Vec<Ref>>,
    #[serde(default)]
    pub about: Option<String>,
    #[serde(default, deserialize_with = "given")]
    pub organization: Option<Option<Ref>>,
    /// The organization is another one than those with a name like it.
    #[serde(default)]
    pub new_organization: bool,
    /// 7, 14 or 30 days, or null for none.
    #[serde(default, deserialize_with = "given")]
    pub every: Option<Option<u16>>,
}

define_write! {
    EDIT_THREAD = edit_thread(EditThreadInput), Patch "/threads/{thread}", Edit,
    "Edit a thread",
    "Changes a thread: its people, what it is about, its organization, its rhythm. What is not \
     given stays as it is."
}

fn edit_thread(input: EditThreadInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let before = names::thread(book, &input.thread)?;
    let mut one = before.clone();
    let mut draft = Draft::new(context);
    if let Some(title) = &input.title {
        one.title = named(title, "What you are trying to land")?;
    }
    if let Some(with) = &input.with {
        one.people = names::people(book, with)?;
        somebody(&one.people, "A thread")?;
    }
    if let Some(about) = &input.about {
        one.about = long(about, "What it is about")?;
    }
    if let Some(organization) = &input.organization {
        let at = match organization {
            Some(named) => place(&mut draft, named, input.new_organization)?,
            None => None,
        };
        one.organization = at.and_then(|at| at.organization());
    }
    if let Some(every) = input.every {
        one.every = every.map(thread_rhythm).transpose()?;
    }
    if one == *before {
        return Err(nothing_to_do("Nothing to change."));
    }
    let people: Vec<Id> = before.people.iter().chain(&one.people).copied().collect();
    let did = format!("Edited {}.", one.title);
    let id = one.id;
    draft.add(one);
    Ok(draft.plan(did, id).about(people))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct CloseThreadInput {
    pub thread: Ref,
    pub outcome: Outcome,
    /// One line to remember.
    #[serde(default)]
    pub line: String,
}

define_write! {
    CLOSE_THREAD = close_thread(CloseThreadInput), Post "/threads/{thread}/close", Edit,
    "Close a thread",
    "Ends a thread: landed, not landed or dropped, with one line to remember. Its promises stay \
     open, and its people go back to the rhythm of their circles."
}

fn close_thread(input: CloseThreadInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let one = names::thread(book, &input.thread)?;
    if !one.is_open() {
        return Err(nothing_to_do("It is closed already."));
    }
    let ending = Ending {
        on: context.today(),
        outcome: input.outcome,
        line: line(&input.line, "The line to remember")?,
    };
    let open = book.thread_promises(one.id);
    let open = open.filter(|promise| promise.closed.is_none()).count();
    let note = (open > 0).then(|| {
        let promises = format::count(open, "promise stays", "promises stay");
        format!("{promises} open.")
    });
    let mut draft = Draft::new(context);
    draft.edit::<Thread>(one.id, |one| one.ended = Some(ending));
    Ok(draft
        .plan(format!("Closed {}.", one.title), one.id)
        .about(one.people.iter().copied())
        .noting(note))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ReopenThreadInput {
    pub thread: Ref,
}

define_write! {
    REOPEN_THREAD = reopen_thread(ReopenThreadInput), Post "/threads/{thread}/reopen", Edit,
    "Reopen a thread",
    "Opens a closed thread again, with its rhythm."
}

fn reopen_thread(input: ReopenThreadInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let one = names::thread(context.book, &input.thread)?;
    if one.is_open() {
        return Err(nothing_to_do("It is open."));
    }
    let mut draft = Draft::new(context);
    draft.edit::<Thread>(one.id, |one| one.ended = None);
    Ok(draft
        .plan(format!("Opened {} again.", one.title), one.id)
        .about(one.people.iter().copied()))
}
