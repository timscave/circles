use circles_core::{Conversation, Entity, Event, Id, Mark, Organization, Person, Promise, format};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::organizations::remove_organization;
use super::people::{remove_conversation, remove_event, remove_person};
use super::{define_write, nothing_to_do};
use crate::draft::Draft;
use crate::{Context, Plan, Problem, Ref};

#[derive(Clone, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct MarkCheckedInput {
    /// The records to mark, by id. All of them when none is given.
    #[serde(default)]
    pub records: Vec<Id>,
}

define_write! {
    MARK_CHECKED = mark_checked(MarkCheckedInput), Post "/recorded/checked", Edit,
    "Mark as checked",
    "Says that he has seen what agents recorded: it leaves Today and stays where it is."
}

fn check<'a>(marks: impl Iterator<Item = &'a mut Mark>) {
    marks.for_each(|mark| mark.checked = true);
}

/// The people an agent added with a conversation, while he has checked neither. They are one line on
/// Today.
pub(crate) fn new_people<'a>(
    context: &Context<'a>,
    conversation: &Conversation,
) -> impl Iterator<Item = &'a Person> {
    let book = context.book;
    let mark = conversation.mark.filter(|mark| !mark.checked);
    let people = conversation.people.clone().into_iter();
    people
        .filter_map(|id| book.person(id))
        .filter(move |person| person.mark.is_some() && person.mark == mark)
}

/// The unchecked promises an agent recorded with a conversation.
fn came_with(context: &Context<'_>, conversation: Id) -> Vec<Id> {
    let promises = context.book.conversation_promises(conversation);
    promises
        .filter(|one| one.conversation == Some(conversation))
        .filter(|one| one.mark.is_some_and(|mark| !mark.checked))
        .map(|one| one.id)
        .collect()
}

fn mark_checked(input: MarkCheckedInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let mut wanted = input.records.clone();
    for &id in &input.records {
        wanted.extend(came_with(context, id));
        if let Some(one) = book.conversation(id) {
            wanted.extend(new_people(context, one).map(|person| person.id));
        }
    }
    let all = wanted.is_empty();
    let records: Vec<_> = book
        .unchecked()
        .filter(|(_, id)| all || wanted.contains(id))
        .collect();
    if records.is_empty() {
        return Err(nothing_to_do("There is nothing to check."));
    }
    let mut draft = Draft::new(context);
    for &(entity, id) in &records {
        match entity {
            Entity::Person => draft.edit::<Person>(id, |one| check(one.marks_mut())),
            Entity::Organization => {
                draft.edit::<Organization>(id, |one| check(one.marks_mut()));
            }
            Entity::Conversation => {
                draft.edit::<Conversation>(id, |one| check(one.mark.iter_mut()));
            }
            Entity::Promise => draft.edit::<Promise>(id, |one| check(one.mark.iter_mut())),
            Entity::Event => draft.edit::<Event>(id, |one| check(one.mark.iter_mut())),
            Entity::Circle | Entity::Agent | Entity::Thread => {}
        }
    }
    let did = format!(
        "Checked {}.",
        format::count(records.len(), "record", "records")
    );
    Ok(draft.plan(did, None))
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct RemoveRecordedInput {
    pub record: Id,
}

define_write! {
    REMOVE_RECORDED = remove_recorded(RemoveRecordedInput), Delete "/recorded/{record}", Remove,
    "Remove what an agent recorded",
    "Takes away what an agent recorded and he has not checked: a conversation with the promises that \
     came with it and the people it added, a new person, or the lines it added to a profile."
}

fn remove_recorded(input: RemoveRecordedInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let book = context.book;
    let id = input.record;
    let unchecked = |mark: Option<&Mark>| mark.is_some_and(|mark| !mark.checked);
    let entity = book
        .unchecked()
        .find(|(_, one)| *one == id)
        .map(|(entity, _)| entity)
        .ok_or_else(|| nothing_to_do("There is nothing an agent recorded there."))?;
    let mut draft = Draft::new(context);
    let mut people = Vec::new();
    let did = match entity {
        Entity::Conversation => {
            let one = book.conversation(id).expect("a record of the index");
            people.clone_from(&one.people);
            remove_conversation(&mut draft, id);
            for promise in came_with(context, id) {
                draft.remove::<Promise>(promise);
            }
            // What it found kept was kept because this conversation said so.
            for promise in book.conversation_promises(id) {
                let closed = promise.closed.and_then(|closed| closed.conversation);
                if closed == Some(id) {
                    draft.edit::<Promise>(promise.id, |promise| promise.closed = None);
                }
            }
            let mut did = format!(
                "Removed the conversation with {} on {}.",
                context.full_names(&one.people),
                context.day(one.on)
            );
            for person in new_people(context, one) {
                // Someone he has talked to since stays.
                if book.person_conversations(person.id).nth(1).is_none() {
                    people.retain(|&id| id != person.id);
                    remove_person(&mut draft, person.id);
                    did = format!("{did} Deleted {}.", person.name);
                }
            }
            did
        }
        Entity::Promise => {
            draft.remove::<Promise>(id);
            "Removed the promise.".to_owned()
        }
        Entity::Event => {
            let one = book.event(id).expect("a record of the index");
            people.clone_from(&one.people);
            remove_event(&mut draft, id);
            format!("Removed {}.", one.what)
        }
        Entity::Person => {
            let one = book.person(id).expect("a record of the index");
            if unchecked(one.mark.as_ref()) {
                let input = serde_json::json!({ "person": Ref::Id(id) });
                return (super::people::DELETE_PERSON.plan)(input, context);
            }
            draft.edit::<Person>(id, |one| {
                one.roles.retain(|entry| !unchecked(entry.mark.as_ref()));
                one.studies.retain(|entry| !unchecked(entry.mark.as_ref()));
                one.facts.retain(|entry| !unchecked(entry.mark.as_ref()));
                if unchecked(one.birthday_mark.as_ref()) {
                    one.birthday = None;
                    one.birthday_mark = None;
                }
            });
            format!("Removed what was added to {}.", one.name)
        }
        Entity::Organization => {
            let one = book.organization(id).expect("a record of the index");
            if unchecked(one.mark.as_ref()) {
                remove_organization(&mut draft, one);
                format!("Deleted {}. Its people stay.", one.name)
            } else {
                draft.edit::<Organization>(id, |one| {
                    one.facts.retain(|fact| !unchecked(fact.mark.as_ref()));
                });
                format!("Removed what was added to {}.", one.name)
            }
        }
        Entity::Circle | Entity::Agent | Entity::Thread => {
            return Err(nothing_to_do("Agents do not record these."));
        }
    };
    Ok(draft.plan(did, None).about(people))
}
