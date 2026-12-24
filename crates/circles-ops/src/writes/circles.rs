use circles_core::{Circle, Colour, Id, Person, fold, format};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::{days, define_write, named, nothing_to_do};
use crate::draft::Draft;
use crate::names;
use crate::{Code, Context, Plan, Problem, Ref, given};

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct AddCircleInput {
    pub name: String,
    /// One that is not used yet when it is not said.
    #[serde(default)]
    pub colour: Option<Colour>,
    /// Contact its people every so many days. Nothing for no rhythm.
    #[serde(default)]
    pub every: Option<u16>,
}

define_write! {
    ADD_CIRCLE = add_circle(AddCircleInput), Post "/circles", Edit,
    "Add a circle",
    "Adds a circle: people of one kind, with a rhythm in days or none."
}

fn free_name(context: &Context<'_>, name: &str, but: Option<Id>) -> Result<String, Problem> {
    let name = named(name, "The name")?;
    let folded = fold(&name);
    let mut circles = context.book.circles();
    if circles.any(|one| Some(one.id) != but && fold(&one.name) == folded) {
        return Err(Problem::new(
            Code::Exists,
            format!("There is a circle called {name} already."),
        ));
    }
    Ok(name)
}

fn add_circle(input: AddCircleInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let name = free_name(context, &input.name, None)?;
    let used = |colour: &Colour| context.book.circles().any(|one| one.colour == *colour);
    let free = Colour::ALL.iter().copied().find(|colour| !used(colour));
    let mut draft = Draft::new(context);
    let circle = Circle {
        id: draft.id(),
        name,
        colour: input.colour.or(free).unwrap_or(Colour::Slate),
        every: input.every.map(days).transpose()?,
    };
    let did = format!("Added {}, {}.", circle.name, format::rhythm(circle.every));
    let id = draft.add(circle);
    Ok(draft.plan(did, id))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditCircleInput {
    pub circle: Ref,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub colour: Option<Colour>,
    /// Null for no rhythm.
    #[serde(default, deserialize_with = "given")]
    pub every: Option<Option<u16>>,
}

define_write! {
    EDIT_CIRCLE = edit_circle(EditCircleInput), Patch "/circles/{circle}", Edit,
    "Edit a circle",
    "Changes a circle's name, colour or rhythm. What is not given stays as it is."
}

fn edit_circle(input: EditCircleInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let before = names::circle(context.book, &input.circle)?;
    let mut one = before.clone();
    if let Some(name) = &input.name {
        one.name = free_name(context, name, Some(one.id))?;
    }
    if let Some(colour) = input.colour {
        one.colour = colour;
    }
    if let Some(every) = input.every {
        one.every = every.map(days).transpose()?;
    }
    if one == *before {
        return Err(nothing_to_do("Nothing to change."));
    }
    let did = format!("Edited {}, {}.", one.name, format::rhythm(one.every));
    let id = one.id;
    let mut draft = Draft::new(context);
    draft.add(one);
    Ok(draft.plan(did, id))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct DeleteCircleInput {
    pub circle: Ref,
}

define_write! {
    DELETE_CIRCLE = delete_circle(DeleteCircleInput), Delete "/circles/{circle}", Remove,
    "Delete a circle",
    "Deletes a circle. Its people stay, without its rhythm."
}

fn delete_circle(input: DeleteCircleInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let one = names::circle(context.book, &input.circle)?;
    let mut draft = Draft::new(context);
    for person in context.book.circle_people(one.id) {
        draft.edit::<Person>(person.id, |person| {
            person.circles.retain(|&circle| circle != one.id);
        });
    }
    draft.remove::<Circle>(one.id);
    Ok(draft.plan(format!("Deleted {}. Its people stay.", one.name), None))
}
