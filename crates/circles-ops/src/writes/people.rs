use circles_core::{
    Channel, Conversation, Event, Fact, FactKind, Id, OwnRhythm, Person, Promise, Role, Thread,
    Wait,
};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::conversations::FirstConversation;
use super::organizations::place;
use super::{days, define_write, line, long, named, nothing_to_do, written};
use crate::draft::{Draft, Drafted};
use crate::names::{self, person_candidate};
use crate::{Code, Context, Plan, Problem, Ref, given};

#[derive(Clone, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct AddPersonInput {
    pub name: String,
    /// By id or name. The first gives the colour of the initials.
    #[serde(default)]
    pub circles: Vec<Ref>,
    /// What they do: `Operations Director`, or `Cousin`.
    #[serde(default)]
    pub role: String,
    /// Where they do it, by id or name.
    #[serde(default)]
    pub organization: Option<Ref>,
    /// Add the organization when its name only looks like one that is there.
    #[serde(default)]
    pub new_organization: bool,
    /// Where and through whom they met.
    #[serde(default)]
    pub how_met: String,
    /// The best way to reach them.
    #[serde(default)]
    pub channel: Option<Channel>,
    /// Where to reach them on it: an email address, a number, a name.
    #[serde(default)]
    pub address: String,
    #[serde(default)]
    pub city: String,
    #[serde(default)]
    pub linkedin: String,
    /// What to keep in mind about them.
    #[serde(default)]
    pub keep_in_mind: String,
    /// The first time they talked.
    #[serde(default)]
    pub conversation: Option<FirstConversation>,
    /// Add them even though someone has this name already.
    #[serde(default)]
    pub another: bool,
}

define_write! {
    ADD_PERSON = add_person(AddPersonInput), Post "/people", Add,
    "Add a person",
    "Adds someone to his people. A name and a circle are enough. When someone with that name is \
     there already, it is refused with who they are: use them, or say `another` when it is really \
     someone else."
}

/// Puts a new person in a draft, and says no when the name is there already.
pub(super) fn new_person(
    draft: &mut Draft<'_>,
    name: &str,
    another: bool,
) -> Result<Person, Problem> {
    let context = draft.context;
    let name = named(name, "The name")?;
    let same: Vec<_> = context
        .book
        .people_named(&name)
        .map(|one| person_candidate(context.book, one))
        .collect();
    if !another && !same.is_empty() {
        return Err(Problem::new(
            Code::Exists,
            format!("{} is already in People.", same[0].name),
        )
        .next("Use the one who is there, or say `another` if it is someone else.")
        .candidates(same));
    }
    Ok(Person {
        mark: context.mark(),
        ..Person::new(draft.id(), name, context.today())
    })
}

fn add_person(input: AddPersonInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let mut draft = Draft::new(context);
    let mut person = new_person(&mut draft, &input.name, input.another)?;
    let id = person.id;
    person.circles = names::circles(context.book, &input.circles)?;
    person.how_met = long(&input.how_met, "How you met")?;
    person.channel = input.channel;
    person.address = line(&input.address, "The address")?;
    person.city = line(&input.city, "The city")?;
    person.linkedin = line(&input.linkedin, "The LinkedIn link")?;
    let title = line(&input.role, "The role")?;
    let at = match &input.organization {
        Some(organization) => place(&mut draft, organization, input.new_organization)?,
        None => None,
    };
    if !title.is_empty() || at.is_some() {
        person.roles.push(Role {
            entry: person.next_entry(),
            title,
            at,
            mark: context.mark(),
            ..Role::default()
        });
    }
    if !input.keep_in_mind.trim().is_empty() {
        person.facts.push(Fact {
            entry: person.next_entry(),
            kind: FactKind::KeepInMind,
            label: String::new(),
            text: written(&input.keep_in_mind, "What to keep in mind")?,
            mark: context.mark(),
        });
    }
    let name = person.name.clone();
    draft.add(person);
    if let Some(first) = input.conversation {
        first.add_to(&mut draft, id)?;
    }
    Ok(draft.plan(format!("Added {name}."), id).about([id]))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditPersonInput {
    pub person: Ref,
    #[serde(default)]
    pub name: Option<String>,
    /// All of their circles, the first for the colour.
    #[serde(default)]
    pub circles: Option<Vec<Ref>>,
    /// The title of their present role. Empty takes the title away.
    #[serde(default)]
    pub role: Option<String>,
    /// Where they are in their present role. Null takes it away.
    #[serde(default, deserialize_with = "given")]
    pub organization: Option<Option<Ref>>,
    #[serde(default)]
    pub new_organization: bool,
    #[serde(default)]
    pub how_met: Option<String>,
    #[serde(default, deserialize_with = "given")]
    pub channel: Option<Option<Channel>>,
    #[serde(default)]
    pub address: Option<String>,
    #[serde(default)]
    pub city: Option<String>,
    #[serde(default)]
    pub linkedin: Option<String>,
}

define_write! {
    EDIT_PERSON = edit_person(EditPersonInput), Patch "/people/{person}", Edit,
    "Edit the card",
    "Changes what is on someone's card. What is not given stays as it is."
}

fn edit_person(input: EditPersonInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let before = names::person(context.book, &input.person)?;
    let id = before.id;
    let mut draft = Draft::new(context);
    let mut person = before.clone();
    if let Some(name) = &input.name {
        person.name = named(name, "The name")?;
    }
    if let Some(circles) = &input.circles {
        person.circles = names::circles(context.book, circles)?;
    }
    for (given, field, what) in [
        (&input.address, &mut person.address, "The address"),
        (&input.city, &mut person.city, "The city"),
        (&input.linkedin, &mut person.linkedin, "The LinkedIn link"),
    ] {
        if let Some(text) = given {
            *field = line(text, what)?;
        }
    }
    if let Some(text) = &input.how_met {
        person.how_met = long(text, "How you met")?;
    }
    if let Some(channel) = input.channel {
        person.channel = channel;
    }
    if input.role.is_some() || input.organization.is_some() {
        edit_present_role(&mut draft, &mut person, &input)?;
    }
    if person == *before {
        return Err(nothing_to_do("Nothing to change."));
    }
    // He looked at it: what an agent recorded about them being there is checked.
    if let Some(mark) = &mut person.mark {
        mark.checked = true;
    }
    let name = person.name.clone();
    draft.add(person);
    Ok(draft.plan(format!("Edited {name}."), id).about([id]))
}

/// The role on the card is the one that says who they are. With none, it is a new one.
fn edit_present_role(
    draft: &mut Draft<'_>,
    person: &mut Person,
    input: &EditPersonInput,
) -> Result<(), Problem> {
    let at = match &input.organization {
        Some(Some(named)) => Some(place(draft, named, input.new_organization)?),
        Some(None) => Some(None),
        None => None,
    };
    let title = input.role.as_ref();
    let title = title.map(|text| line(text, "The role")).transpose()?;
    let present = person.role().map(|role| role.entry);
    let entry = present.unwrap_or_else(|| person.next_entry());
    if present.is_none() {
        person.roles.push(Role {
            entry,
            ..Role::default()
        });
    }
    let found = person.roles.iter_mut().find(|role| role.entry == entry);
    let role = found.expect("the role that is there");
    let before = role.clone();
    if let Some(title) = title {
        role.title = title;
    }
    if let Some(at) = at {
        role.at = at;
    }
    if *role != before
        && let Some(mark) = &mut role.mark
    {
        mark.checked = true;
    }
    if role.title.is_empty() && role.at.is_none() {
        person.roles.retain(|role| role.entry != entry);
    }
    Ok(())
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SetRhythmInput {
    pub person: Ref,
    /// Contact them every so many days, whatever their circles say.
    #[serde(default)]
    pub every: Option<u16>,
    /// Never put them on Today, whatever their circles say.
    #[serde(default)]
    pub never: bool,
}

define_write! {
    SET_RHYTHM = set_rhythm(SetRhythmInput), Put "/people/{person}/rhythm", Edit,
    "Set a rhythm of their own",
    "Gives someone a rhythm of their own in days, or none with `never`. With neither, they go back \
     to the rhythm of their circles and threads."
}

fn set_rhythm(input: SetRhythmInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let person = names::person(context.book, &input.person)?;
    let rhythm = match (input.every, input.never) {
        (Some(_), true) => {
            return Err(Problem::invalid(
                "Give a number of days or `never`, and not both.",
            ));
        }
        (Some(every), false) => Some(OwnRhythm::Days(days(every)?)),
        (None, true) => Some(OwnRhythm::Never),
        (None, false) => None,
    };
    if person.rhythm == rhythm {
        return Err(nothing_to_do("That is their rhythm already."));
    }
    let id = person.id;
    let name = &person.name;
    let did = match rhythm {
        Some(OwnRhythm::Days(days)) => format!(
            "{name} has a rhythm of their own: {}.",
            circles_core::format::rhythm(Some(days))
        ),
        Some(OwnRhythm::Never) => format!("{name} has no rhythm."),
        None => format!("{name} is back to the rhythm of their circles."),
    };
    let mut draft = Draft::new(context);
    draft.edit::<Person>(id, |person| person.rhythm = rhythm);
    Ok(draft.plan(did, id).about([id]))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct WaitAWeekInput {
    pub person: Ref,
}

define_write! {
    WAIT_A_WEEK = wait_a_week(WaitAWeekInput), Post "/people/{person}/wait", Edit,
    "Wait a week",
    "Moves someone's next contact seven days later, counted from today when it is already past. It \
     holds until they talk again."
}

fn wait_a_week(input: WaitAWeekInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let person = names::person(book, &input.person)?;
    let name = &person.name;
    let until = book.a_week_later(person, context.now).ok_or_else(|| {
        nothing_to_do(format!(
            "{name} has no rhythm, so there is nothing to move."
        ))
    })?;
    let wait = Wait {
        until,
        after: book.last_conversation(person.id).map(|last| last.id),
    };
    let did = format!("{name} can wait until {}.", context.day(until));
    let mut draft = Draft::new(context);
    draft.edit::<Person>(person.id, |person| person.wait = Some(wait));
    Ok(draft.plan(did, person.id).about([person.id]))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct DeletePersonInput {
    pub person: Ref,
}

define_write! {
    DELETE_PERSON = delete_person(DeletePersonInput), Delete "/people/{person}", Remove,
    "Delete a person",
    "Deletes someone, with the conversations, promises, threads and events that are only with them. \
     What is with others too stays with the others."
}

fn delete_person(input: DeletePersonInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let person = names::person(context.book, &input.person)?;
    let mut draft = Draft::new(context);
    let (others, notes) = remove_person(&mut draft, person.id);
    let did = format!("Deleted {}.", person.name);
    Ok(draft.plan(did, None).about(others).noting(notes))
}

/// Takes someone out of what is with others too, and says whether nobody is left there.
fn leave<T: Drafted>(
    draft: &mut Draft<'_>,
    record: Id,
    person: Id,
    people: impl Fn(&mut T) -> &mut Vec<Id>,
) -> bool {
    let mut empty = false;
    draft.edit::<T>(record, |one| {
        let people = people(one);
        people.retain(|&id| id != person);
        empty = people.is_empty();
    });
    empty
}

/// Removes someone and what is only with them. Answers with whom the rest is, and says what went and
/// what stayed.
pub(super) fn remove_person(draft: &mut Draft<'_>, id: Id) -> (Vec<Id>, Vec<String>) {
    let book = draft.context.book;
    let mut others = Vec::new();
    let mut gone = Tally::default();
    let mut kept = Tally::default();
    for one in book.person_conversations(id) {
        others.extend(&one.people);
        if leave::<Conversation>(draft, one.id, id, |one| &mut one.people) {
            remove_conversation(draft, one.id);
            gone.conversations += 1;
        } else {
            kept.conversations += 1;
        }
    }
    for one in book.person_promises(id) {
        if leave::<Promise>(draft, one.id, id, |one| &mut one.people) {
            draft.remove::<Promise>(one.id);
            gone.promises += 1;
        } else {
            kept.promises += 1;
        }
    }
    for one in book.person_events(id) {
        others.extend(&one.people);
        if leave::<Event>(draft, one.id, id, |one| &mut one.people) {
            remove_event(draft, one.id);
            gone.events += 1;
        } else {
            kept.events += 1;
        }
    }
    for one in book.person_threads(id) {
        if leave::<Thread>(draft, one.id, id, |one| &mut one.people) {
            remove_thread(draft, one.id);
            gone.threads += 1;
        } else {
            kept.threads += 1;
        }
    }
    draft.remove::<Person>(id);
    others.retain(|&other| other != id);
    let notes = [
        gone.said("Deleted with them"),
        kept.said("Kept with the others"),
    ];
    (others, notes.into_iter().flatten().collect())
}

#[derive(Default)]
struct Tally {
    conversations: usize,
    promises: usize,
    threads: usize,
    events: usize,
}

impl Tally {
    fn said(self, what: &str) -> Option<String> {
        let count = circles_core::format::count;
        let parts: Vec<_> = [
            (self.conversations, "conversation", "conversations"),
            (self.promises, "promise", "promises"),
            (self.threads, "thread", "threads"),
            (self.events, "event", "events"),
        ]
        .into_iter()
        .filter(|(number, ..)| *number > 0)
        .map(|(number, one, several)| count(number, one, several))
        .collect();
        (!parts.is_empty()).then(|| format!("{what}: {}.", circles_core::names::list(&parts)))
    }
}

/// Removes a conversation. The promises that came with it stay, on their own.
pub(super) fn remove_conversation(draft: &mut Draft<'_>, id: Id) {
    let book = draft.context.book;
    for promise in book.conversation_promises(id) {
        draft.edit::<Promise>(promise.id, |promise| {
            if promise.conversation == Some(id) {
                promise.conversation = None;
            }
            if let Some(closed) = &mut promise.closed
                && closed.conversation == Some(id)
            {
                closed.conversation = None;
            }
        });
    }
    draft.remove::<Conversation>(id);
}

/// Removes an event. The conversation that told how it went stays.
pub(super) fn remove_event(draft: &mut Draft<'_>, id: Id) {
    let book = draft.context.book;
    if let Some(told) = book.event_conversation(id) {
        draft.edit::<Conversation>(told.id, |one| one.event = None);
    }
    draft.remove::<Event>(id);
}

fn remove_thread(draft: &mut Draft<'_>, id: Id) {
    let book = draft.context.book;
    for one in book.thread_conversations(id) {
        draft.edit::<Conversation>(one.id, |one| one.thread = None);
    }
    for one in book.thread_promises(id) {
        draft.edit::<Promise>(one.id, |one| one.thread = None);
    }
    for one in book.thread_events(id) {
        draft.edit::<Event>(one.id, |one| one.thread = None);
    }
    draft.remove::<Thread>(id);
}
