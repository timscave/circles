use circles_core::{Closed, Date, Id, Owes, Promise, format};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::{define_write, nothing_to_do, somebody, written};
use crate::draft::Draft;
use crate::names;
use crate::{Context, Plan, Problem, Ref, given};

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct AddPromiseInput {
    pub what: String,
    /// `you` when he owes it, `them` when it is owed to him.
    pub owes: Owes,
    /// Whom it is between him and, by id or name. One person as a rule.
    pub with: Vec<Ref>,
    /// A day, or nothing for "when you next talk".
    #[serde(default)]
    pub due: Option<Date>,
    /// The thread it is part of, by id or title.
    #[serde(default)]
    pub thread: Option<Ref>,
}

define_write! {
    ADD_PROMISE = add_promise(AddPromiseInput), Post "/promises", Add,
    "Add a promise",
    "Writes down one thing owed between him and someone, in either direction. Without a date it is \
     due when they next talk."
}

fn add_promise(input: AddPromiseInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let people = names::people(book, &input.with)?;
    somebody(&people, "A promise")?;
    let thread = input.thread.as_ref();
    let thread = thread.map(|one| names::thread(book, one)).transpose()?;
    let what = written(&input.what, "The promise")?;
    let mut draft = Draft::new(context);
    let id = draft.id();
    let names = context.full_names(&people);
    let by = format::due(input.due, context.today());
    let did = match input.owes {
        Owes::You => format!("You promised {names}: {what}, {by}."),
        Owes::Them => format!("{names} promised you: {what}, {by}."),
    };
    draft.add(Promise {
        id,
        what,
        owes: input.owes,
        people,
        made_on: context.today(),
        due: input.due,
        thread: thread.map(|one| one.id),
        conversation: None,
        closed: None,
        mark: context.mark(),
    });
    Ok(draft.plan(did, id))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditPromiseInput {
    pub promise: Id,
    #[serde(default)]
    pub what: Option<String>,
    #[serde(default)]
    pub owes: Option<Owes>,
    #[serde(default)]
    pub with: Option<Vec<Ref>>,
    /// A day, or null for "when you next talk".
    #[serde(default, deserialize_with = "given")]
    pub due: Option<Option<Date>>,
    #[serde(default, deserialize_with = "given")]
    pub thread: Option<Option<Ref>>,
}

define_write! {
    EDIT_PROMISE = edit_promise(EditPromiseInput), Patch "/promises/{promise}", Edit,
    "Change a promise",
    "Changes a promise, its date for one. What is not given stays as it is."
}

fn edit_promise(input: EditPromiseInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let before = names::promise(book, input.promise)?;
    let mut one = before.clone();
    if let Some(what) = &input.what {
        one.what = written(what, "The promise")?;
    }
    if let Some(owes) = input.owes {
        one.owes = owes;
    }
    if let Some(with) = &input.with {
        one.people = names::people(book, with)?;
        somebody(&one.people, "A promise")?;
    }
    if let Some(due) = input.due {
        one.due = due;
    }
    if let Some(thread) = &input.thread {
        let thread = thread.as_ref().map(|one| names::thread(book, one));
        one.thread = thread.transpose()?.map(|one| one.id);
    }
    if let Some(mark) = &mut one.mark {
        mark.checked = true;
    }
    if one == *before {
        return Err(nothing_to_do("Nothing to change."));
    }
    let did = format!(
        "Changed the promise: {}, {}.",
        one.what,
        format::due(one.due, context.today())
    );
    let id = one.id;
    let mut draft = Draft::new(context);
    draft.add(one);
    Ok(draft.plan(did, id))
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct PromiseInput {
    pub promise: Id,
}

define_write! {
    KEEP_PROMISE = keep_promise(PromiseInput), Post "/promises/{promise}/keep", Edit,
    "Keep a promise",
    "Marks a promise as kept, whichever side it was on."
}

define_write! {
    LET_GO_PROMISE = let_go_promise(PromiseInput), Post "/promises/{promise}/let-go", Edit,
    "Let a promise go",
    "Closes a promise without keeping it."
}

define_write! {
    REOPEN_PROMISE = reopen_promise(PromiseInput), Post "/promises/{promise}/reopen", Edit,
    "Reopen a promise",
    "Puts a promise that was kept or let go back among the open ones."
}

define_write! {
    REMOVE_PROMISE = remove_promise(PromiseInput), Delete "/promises/{promise}", Remove,
    "Remove a promise",
    "Takes a promise away as if it had never been written down."
}

fn close(input: PromiseInput, context: &Context<'_>, kept: bool) -> Result<Plan, Problem> {
    let one = names::promise(context.book, input.promise)?;
    if one.closed.is_some_and(|closed| closed.kept == kept) {
        return Err(nothing_to_do(if kept {
            "It is kept already."
        } else {
            "It was let go already."
        }));
    }
    let word = if kept { "Kept" } else { "Let go" };
    let did = format!("{word}: {}.", one.what);
    let on = context.today();
    let mut draft = Draft::new(context);
    draft.edit::<Promise>(one.id, |one| {
        one.closed = Some(Closed {
            on,
            kept,
            conversation: None,
        });
        if let Some(mark) = &mut one.mark {
            mark.checked = true;
        }
    });
    Ok(draft.plan(did, one.id))
}

fn keep_promise(input: PromiseInput, context: &Context<'_>) -> Result<Plan, Problem> {
    close(input, context, true)
}

fn let_go_promise(input: PromiseInput, context: &Context<'_>) -> Result<Plan, Problem> {
    close(input, context, false)
}

fn reopen_promise(input: PromiseInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let one = names::promise(context.book, input.promise)?;
    if one.closed.is_none() {
        return Err(nothing_to_do("It is open."));
    }
    let mut draft = Draft::new(context);
    draft.edit::<Promise>(one.id, |one| one.closed = None);
    Ok(draft.plan(format!("Open again: {}.", one.what), one.id))
}

fn remove_promise(input: PromiseInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let one = names::promise(context.book, input.promise)?;
    let mut draft = Draft::new(context);
    draft.remove::<Promise>(one.id);
    Ok(draft.plan(format!("Removed the promise: {}.", one.what), None))
}
