use circles_core::{Date, Event, EventHow, EventState, Id, Time, format};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::people::remove_event as take_out;
use super::{define_write, named, nothing_to_do, somebody};
use crate::draft::Draft;
use crate::names;
use crate::{Context, Plan, Problem, Ref, given};

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct AddEventInput {
    /// What they will do: `Lunch`, `First interview`.
    pub what: String,
    /// With whom, by id or name.
    pub with: Vec<Ref>,
    /// `in_person` when it is not said.
    #[serde(default)]
    pub how: Option<EventHow>,
    pub on: Date,
    /// The time it begins, when it is known.
    #[serde(default)]
    pub at: Option<Time>,
    /// The thread it is part of, by id or title.
    #[serde(default)]
    pub thread: Option<Ref>,
}

define_write! {
    ADD_EVENT = add_event(AddEventInput), Post "/events", Add,
    "Add an event",
    "Writes down a time he will be with one or more of his people. Until it is over it stands in \
     for their next contact. Nobody is invited: this is his own note."
}

/// `Thu 24 Dec, 10:00`.
fn when(context: &Context<'_>, on: Date, at: Option<Time>) -> String {
    let day = format::weekday(on, context.today());
    match at {
        Some(at) => format!("{day}, {at}"),
        None => day,
    }
}

fn add_event(input: AddEventInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let people = names::people(book, &input.with)?;
    somebody(&people, "An event")?;
    let thread = input.thread.as_ref();
    let thread = thread.map(|one| names::thread(book, one)).transpose()?;
    let mut draft = Draft::new(context);
    let event = Event {
        id: draft.id(),
        what: named(&input.what, "What it is")?,
        people: people.clone(),
        how: input.how.unwrap_or(EventHow::InPerson),
        on: input.on,
        at: input.at,
        thread: thread.map(|one| one.id),
        missed: false,
        mark: context.mark(),
    };
    let did = format!(
        "Added {} with {}, {}.",
        event.what,
        context.full_names(&people),
        when(context, event.on, event.at)
    );
    let id = draft.add(event);
    Ok(draft.plan(did, id).about(people))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditEventInput {
    pub event: Id,
    #[serde(default)]
    pub what: Option<String>,
    /// Everyone who comes.
    #[serde(default)]
    pub with: Option<Vec<Ref>>,
    #[serde(default)]
    pub how: Option<EventHow>,
    #[serde(default)]
    pub on: Option<Date>,
    /// Null when the time is not known.
    #[serde(default, deserialize_with = "given")]
    pub at: Option<Option<Time>>,
    #[serde(default, deserialize_with = "given")]
    pub thread: Option<Option<Ref>>,
}

define_write! {
    EDIT_EVENT = edit_event(EditEventInput), Patch "/events/{event}", Edit,
    "Edit an event",
    "Changes an event, its day or its time for one. What is not given stays as it is. An event that \
     did not happen and gets a new day is ahead again."
}

fn edit_event(input: EditEventInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let before = names::event(book, input.event)?;
    let mut one = before.clone();
    if let Some(what) = &input.what {
        one.what = named(what, "What it is")?;
    }
    if let Some(with) = &input.with {
        one.people = names::people(book, with)?;
        somebody(&one.people, "An event")?;
    }
    if let Some(how) = input.how {
        one.how = how;
    }
    if let Some(on) = input.on {
        one.on = on;
    }
    if let Some(at) = input.at {
        one.at = at;
    }
    if (one.on, one.at) != (before.on, before.at) {
        one.missed = false;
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
    let did = format!("Edited {}, {}.", one.what, when(context, one.on, one.at));
    let id = one.id;
    let mut draft = Draft::new(context);
    draft.add(one);
    Ok(draft.plan(did, id).about(people))
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EventInput {
    pub event: Id,
}

define_write! {
    EVENT_DID_NOT_HAPPEN = event_did_not_happen(EventInput), Post "/events/{event}/missed", Edit,
    "It did not happen",
    "Says that an event did not take place. Its people go back to their next contact by rhythm."
}

fn event_did_not_happen(input: EventInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let one = names::event(context.book, input.event)?;
    match context.book.event_state(one, context.now) {
        EventState::Missed => return Err(nothing_to_do("That is written down already.")),
        EventState::Logged => {
            return Err(
                Problem::refused("A conversation tells how it went, so it did happen.")
                    .next("Remove that conversation first."),
            );
        }
        EventState::Ahead | EventState::Over => {}
    }
    let mut draft = Draft::new(context);
    draft.edit::<Event>(one.id, |one| {
        one.missed = true;
        if let Some(mark) = &mut one.mark {
            mark.checked = true;
        }
    });
    Ok(draft
        .plan(format!("{} did not happen.", one.what), one.id)
        .about(one.people.iter().copied()))
}

define_write! {
    REMOVE_EVENT = remove_event(EventInput), Delete "/events/{event}", Remove,
    "Remove an event",
    "Takes an event away. A conversation that tells how it went stays."
}

fn remove_event(input: EventInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let one = names::event(context.book, input.event)?;
    let mut draft = Draft::new(context);
    take_out(&mut draft, one.id);
    let did = format!("Removed {}, {}.", one.what, when(context, one.on, one.at));
    Ok(draft.plan(did, None).about(one.people.iter().copied()))
}
