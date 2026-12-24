use circles_core::{
    Closed, Conversation, Date, Event, EventState, Fact, FactKind, How, Id, Owes, Person, Promise,
    fold,
};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::people::{new_person, remove_conversation as take_out};
use super::{define_write, long, nothing_to_do, past_or_today, somebody, written};
use crate::draft::Draft;
use crate::names;
use crate::{Context, Plan, Problem, Ref, given};

/// The first conversation of someone who is being added.
#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct FirstConversation {
    pub how: How,
    /// Today when it is not said.
    #[serde(default)]
    pub on: Option<Date>,
    #[serde(default)]
    pub said: String,
}

impl FirstConversation {
    pub(super) fn add_to(&self, draft: &mut Draft<'_>, person: Id) -> Result<(), Problem> {
        let context = draft.context;
        let id = draft.id();
        draft.add(Conversation {
            id,
            people: vec![person],
            how: self.how,
            on: past_or_today(self.on.unwrap_or(context.today()), context)?,
            said: long(&self.said, "What was said")?,
            thread: None,
            event: None,
            mark: context.mark(),
        });
        Ok(())
    }
}

/// A promise made in a conversation.
#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct NewPromise {
    pub what: String,
    /// `you` when he owes it, `them` when it is owed to him.
    pub owes: Owes,
    /// A day, or nothing for "when you next talk".
    #[serde(default)]
    pub due: Option<Date>,
    /// Whose it is, when there were several people.
    #[serde(default)]
    pub person: Option<Ref>,
}

/// Something to keep in mind about someone.
#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ToKeep {
    pub text: String,
    #[serde(default)]
    pub person: Option<Ref>,
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct LogConversationInput {
    /// Who it was with, by id or name.
    #[serde(default)]
    pub with: Vec<Ref>,
    /// The names of people who are not there yet: they are added.
    #[serde(default)]
    pub new_people: Vec<String>,
    pub how: How,
    /// Today when it is not said.
    #[serde(default)]
    pub on: Option<Date>,
    /// A line or two is enough.
    #[serde(default)]
    pub said: String,
    /// The thread it is part of, by id or title.
    #[serde(default)]
    pub thread: Option<Ref>,
    /// The event it tells about. Found by itself when there is one that day with the same people.
    #[serde(default)]
    pub event: Option<Id>,
    /// The promises made in it.
    #[serde(default)]
    pub promises: Vec<NewPromise>,
    #[serde(default)]
    pub keep_in_mind: Vec<ToKeep>,
    /// The open promises that turned out to be kept, by id.
    #[serde(default)]
    pub kept: Vec<Id>,
}

define_write! {
    LOG_CONVERSATION = log_conversation(LogConversationInput), Post "/conversations", Add,
    "Log a conversation",
    "Writes down one time they talked: with whom, how, when and what was said, with the promises \
     made, what to keep in mind and the promises kept since last time, all in one change. The next \
     contact starts again from it."
}

/// The one person a promise or a fact is about: the one named, else the only one there was.
fn whose(
    context: &Context<'_>,
    named: Option<&Ref>,
    people: &[Id],
    added: &[(String, Id)],
    what: &str,
) -> Result<Id, Problem> {
    match (named, people) {
        (Some(one), _) => {
            let new = match one {
                Ref::Name(name) => added.iter().find(|(new, _)| fold(new) == fold(name)),
                Ref::Id(_) => None,
            };
            let id = match new {
                Some(&(_, id)) => id,
                None => names::person(context.book, one)?.id,
            };
            if people.contains(&id) {
                Ok(id)
            } else {
                Err(Problem::invalid(format!(
                    "{} was not in this conversation.",
                    context.full_names(&[id])
                )))
            }
        }
        (None, [only]) => Ok(*only),
        (None, _) => Err(Problem::invalid(format!(
            "There were several people: say whose {what} it is."
        ))
        .next("Give `person` with it.")),
    }
}

fn log_conversation(input: LogConversationInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let mut draft = Draft::new(context);
    let mut people = names::people(book, &input.with)?;
    let mut notes = Vec::new();
    let mut added = Vec::new();
    for name in &input.new_people {
        let person = new_person(&mut draft, name, false)?;
        notes.push(format!("Added {}.", person.name));
        added.push((person.name.clone(), person.id));
        people.push(draft.add(person));
    }
    somebody(&people, "A conversation")?;
    let on = past_or_today(input.on.unwrap_or(context.today()), context)?;
    let thread = input.thread.as_ref();
    let mut thread = thread
        .map(|one| names::thread(book, one))
        .transpose()?
        .map(|one| one.id);
    let event = match input.event {
        Some(id) => Some(answerable(context, id)?),
        None => event_that_day(context, &people, on),
    };
    if let Some(event) = event {
        thread = thread.or(event.thread);
        if input.event.is_none() {
            notes.push(format!("It tells how \"{}\" went.", event.what));
        }
    }
    let id = draft.id();
    draft.add(Conversation {
        id,
        people: people.clone(),
        how: input.how,
        on,
        said: long(&input.said, "What was said")?,
        thread,
        event: event.map(|event| event.id),
        mark: context.mark(),
    });
    for promise in &input.promises {
        let person = whose(context, promise.person.as_ref(), &people, &added, "promise")?;
        let promise = Promise {
            id: draft.id(),
            what: written(&promise.what, "The promise")?,
            owes: promise.owes,
            people: vec![person],
            made_on: on,
            due: promise.due,
            thread,
            conversation: Some(id),
            closed: None,
            mark: context.mark(),
        };
        draft.add(promise);
    }
    for fact in &input.keep_in_mind {
        let person = whose(context, fact.person.as_ref(), &people, &added, "fact")?;
        let text = written(&fact.text, "What to keep in mind")?;
        let mark = context.mark();
        draft.edit::<Person>(person, |person| {
            person.facts.push(Fact {
                entry: person.next_entry(),
                kind: FactKind::KeepInMind,
                label: String::new(),
                text,
                mark,
            });
        });
    }
    for &kept in &input.kept {
        let promise = names::promise(book, kept)?;
        if promise.closed.is_some() {
            return Err(Problem::refused(format!(
                "\"{}\" is closed already.",
                promise.what
            )));
        }
        if !promise.people.iter().any(|id| people.contains(id)) {
            return Err(Problem::invalid(format!(
                "\"{}\" is not between you and the people of this conversation.",
                promise.what
            )));
        }
        draft.edit::<Promise>(kept, |promise| {
            promise.closed = Some(Closed {
                on,
                kept: true,
                conversation: Some(id),
            });
        });
    }
    let mut names = Vec::new();
    for &person in &people {
        names.extend(draft.get::<Person>(person).map(|one| one.name.clone()));
    }
    let names = circles_core::names::list(&names);
    let did = format!("Logged a conversation with {names}.");
    Ok(draft.plan(did, id).about(people).noting(notes))
}

/// The event a caller named, if a conversation can tell about it.
fn answerable<'a>(context: &Context<'a>, id: Id) -> Result<&'a Event, Problem> {
    let event = names::event(context.book, id)?;
    match context.book.event_state(event, context.now) {
        EventState::Logged => Err(Problem::refused(format!(
            "How \"{}\" went is written down already.",
            event.what
        ))
        .next("Edit that conversation.")),
        EventState::Missed => Err(Problem::refused(format!(
            "\"{}\" did not happen.",
            event.what
        ))),
        EventState::Ahead | EventState::Over => Ok(event),
    }
}

/// The event of a day that a conversation with these people tells about: one that has begun, with
/// someone of them, that nobody has answered for.
fn event_that_day<'a>(context: &Context<'a>, people: &[Id], on: Date) -> Option<&'a Event> {
    let book = context.book;
    let mut found = book.events_between(on, on).filter(|event| {
        let begun = event.begins().is_some_and(|begins| begins <= context.now)
            || event.ends() <= context.now;
        begun
            && event.people.iter().any(|id| people.contains(id))
            && matches!(
                book.event_state(event, context.now),
                EventState::Ahead | EventState::Over
            )
    });
    // With two that day, nobody can tell which: he says so himself.
    let one = found.next()?;
    found.next().is_none().then_some(one)
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditConversationInput {
    pub conversation: Id,
    /// Everyone it was with.
    #[serde(default)]
    pub with: Option<Vec<Ref>>,
    #[serde(default)]
    pub how: Option<How>,
    #[serde(default)]
    pub on: Option<Date>,
    #[serde(default)]
    pub said: Option<String>,
    /// Null takes it out of its thread.
    #[serde(default, deserialize_with = "given")]
    pub thread: Option<Option<Ref>>,
}

define_write! {
    EDIT_CONVERSATION = edit_conversation(EditConversationInput),
    Patch "/conversations/{conversation}", Edit,
    "Edit a conversation",
    "Changes a conversation. What is not given stays as it is. One that an agent recorded counts as \
     checked after it."
}

fn edit_conversation(input: EditConversationInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let before = names::conversation(book, input.conversation)?;
    let mut one = before.clone();
    if let Some(with) = &input.with {
        one.people = names::people(book, with)?;
        somebody(&one.people, "A conversation")?;
    }
    if let Some(how) = input.how {
        one.how = how;
    }
    if let Some(on) = input.on {
        one.on = past_or_today(on, context)?;
    }
    if let Some(said) = &input.said {
        one.said = long(said, "What was said")?;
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
    let people: Vec<Id> = before.people.iter().chain(&one.people).copied().collect();
    let did = format!(
        "Edited the conversation with {} on {}.",
        context.full_names(&one.people),
        context.day(one.on)
    );
    let id = one.id;
    let mut draft = Draft::new(context);
    draft.add(one);
    Ok(draft.plan(did, id).about(people))
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct RemoveConversationInput {
    pub conversation: Id,
}

define_write! {
    REMOVE_CONVERSATION = remove_conversation(RemoveConversationInput),
    Delete "/conversations/{conversation}", Remove,
    "Remove a conversation",
    "Takes a conversation away. The promises made in it stay."
}

fn remove_conversation(
    input: RemoveConversationInput,
    context: &Context<'_>,
) -> Result<Plan, Problem> {
    let one = names::conversation(context.book, input.conversation)?;
    let mut draft = Draft::new(context);
    take_out(&mut draft, one.id);
    let did = format!(
        "Removed the conversation with {} on {}.",
        context.full_names(&one.people),
        context.day(one.on)
    );
    Ok(draft.plan(did, None).about(one.people.iter().copied()))
}
