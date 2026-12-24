use circles_core::{
    Fact, FactKind, Id, Organization, OrganizationKind, Person, Place, Thread, fold,
};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::{define_write, line, named, nothing_to_do, written};
use crate::draft::Draft;
use crate::names::{self, begins_words, organization_candidate};
use crate::{Code, Context, Plan, Problem, Ref};

#[derive(Clone, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct AddOrganizationInput {
    pub name: String,
    /// `company` when it is not said.
    #[serde(default)]
    pub kind: Option<OrganizationKind>,
    #[serde(default)]
    pub sector: String,
    #[serde(default)]
    pub city: String,
    /// As he would say it: `About 300 people`.
    #[serde(default)]
    pub size: String,
    #[serde(default)]
    pub website: String,
    #[serde(default)]
    pub linkedin: String,
    #[serde(default)]
    pub address: String,
    /// Why it is here, or what to keep in mind about it.
    #[serde(default)]
    pub note: String,
    /// Add it even though its name looks like one that is there.
    #[serde(default)]
    pub another: bool,
}

define_write! {
    ADD_ORGANIZATION = add_organization(AddOrganizationInput), Post "/organizations", Add,
    "Add an organization",
    "Adds a company, a school, an association or a public body. It can stand empty until he knows \
     someone there. When a name looks like one that is there, it is refused with which: use that \
     one, or say `another`."
}

/// The organizations a typed name may mean: the one called exactly that, else those whose name has
/// its words, or whose words it has.
fn alike<'a>(context: &'a Context<'_>, name: &str) -> (Option<Id>, Vec<&'a Organization>) {
    let book = context.book;
    if let Some(same) = book.organizations_named(name).next() {
        return (Some(same.id), vec![same]);
    }
    let typed = fold(name);
    let alike = book.organizations().filter(|one| {
        let there = book.name_key(one.id);
        begins_words(there, &typed) || begins_words(&typed, there)
    });
    (None, alike.collect())
}

/// Where a role or a study is: the organization that is named, or a new one with that name. A name
/// that only looks like one that is there is asked about first.
pub(super) fn place(
    draft: &mut Draft<'_>,
    organization: &Ref,
    new: bool,
) -> Result<Option<Place>, Problem> {
    let context = draft.context;
    if let Ref::Id(_) = organization {
        let one = names::organization(context.book, organization)?;
        return Ok(Some(Place::Organization(one.id)));
    }
    let name = line(&organization.text(), "The name of the organization")?;
    if name.is_empty() {
        return Ok(None);
    }
    let (same, alike) = alike(context, &name);
    if let Some(id) = same {
        return Ok(Some(Place::Organization(id)));
    }
    if !new && !alike.is_empty() {
        return Err(looks_like(&name, &alike).next(
            "Give the id of the one you mean, or say `new_organization` to add it as another one.",
        ));
    }
    let id = draft.id();
    draft.add(Organization {
        mark: context.mark(),
        ..Organization::new(id, name, context.today())
    });
    Ok(Some(Place::Organization(id)))
}

fn looks_like(name: &str, alike: &[&Organization]) -> Problem {
    let candidates: Vec<_> = alike
        .iter()
        .take(8)
        .map(|one| organization_candidate(one))
        .collect();
    Problem::new(
        Code::Exists,
        format!("{name} looks like {}, which is there.", candidates[0].name),
    )
    .candidates(candidates)
}

fn add_organization(input: AddOrganizationInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let name = named(&input.name, "The name")?;
    let (same, alike) = alike(context, &name);
    if !input.another && !alike.is_empty() {
        let problem = match same {
            Some(_) => Problem::new(Code::Exists, format!("{} is already there.", alike[0].name))
                .candidates(vec![organization_candidate(alike[0])]),
            None => looks_like(&name, &alike),
        };
        return Err(problem.next("Use that one, or say `another` if it is another one."));
    }
    let mut draft = Draft::new(context);
    let id = draft.id();
    let mut one = Organization::new(id, name, context.today());
    one.mark = context.mark();
    one.kind = input.kind.unwrap_or(OrganizationKind::Company);
    one.sector = line(&input.sector, "The sector")?;
    one.city = line(&input.city, "The city")?;
    one.size = line(&input.size, "The size")?;
    one.website = line(&input.website, "The website")?;
    one.linkedin = line(&input.linkedin, "The LinkedIn link")?;
    one.address = line(&input.address, "The address")?;
    set_note(&mut one, &input.note, context)?;
    let did = format!("Added {}.", one.name);
    draft.add(one);
    Ok(draft.plan(did, id))
}

/// Writes the note of the form: the first thing to keep in mind.
fn set_note(one: &mut Organization, note: &str, context: &Context<'_>) -> Result<(), Problem> {
    let is_note = |fact: &Fact| fact.kind == FactKind::KeepInMind;
    let there = one.facts.iter().position(is_note);
    if note.trim().is_empty() {
        there.map(|at| one.facts.remove(at));
        return Ok(());
    }
    let text = written(note, "The note")?;
    match there {
        Some(at) if one.facts[at].text == text => {}
        Some(at) => {
            let fact = &mut one.facts[at];
            fact.text = text;
            if let Some(mark) = &mut fact.mark {
                mark.checked = true;
            }
        }
        None => one.facts.push(Fact {
            entry: one.next_entry(),
            kind: FactKind::KeepInMind,
            label: String::new(),
            text,
            mark: context.mark(),
        }),
    }
    Ok(())
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditOrganizationInput {
    pub organization: Ref,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub kind: Option<OrganizationKind>,
    #[serde(default)]
    pub sector: Option<String>,
    #[serde(default)]
    pub city: Option<String>,
    #[serde(default)]
    pub size: Option<String>,
    #[serde(default)]
    pub website: Option<String>,
    #[serde(default)]
    pub linkedin: Option<String>,
    #[serde(default)]
    pub address: Option<String>,
    /// The first thing to keep in mind about it. An empty text takes it off.
    #[serde(default)]
    pub note: Option<String>,
}

define_write! {
    EDIT_ORGANIZATION = edit_organization(EditOrganizationInput),
    Patch "/organizations/{organization}", Edit,
    "Edit an organization",
    "Changes what is on an organization's card. What is not given stays as it is."
}

fn edit_organization(input: EditOrganizationInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let before = names::organization(context.book, &input.organization)?;
    let mut one = before.clone();
    if let Some(name) = &input.name {
        one.name = named(name, "The name")?;
    }
    if let Some(kind) = input.kind {
        one.kind = kind;
    }
    for (given, field, what) in [
        (&input.sector, &mut one.sector, "The sector"),
        (&input.city, &mut one.city, "The city"),
        (&input.size, &mut one.size, "The size"),
        (&input.website, &mut one.website, "The website"),
        (&input.linkedin, &mut one.linkedin, "The LinkedIn link"),
        (&input.address, &mut one.address, "The address"),
    ] {
        if let Some(text) = given {
            *field = line(text, what)?;
        }
    }
    if let Some(note) = &input.note {
        set_note(&mut one, note, context)?;
    }
    if one == *before {
        return Err(nothing_to_do("Nothing to change."));
    }
    if let Some(mark) = &mut one.mark {
        mark.checked = true;
    }
    let did = format!("Edited {}.", one.name);
    let id = one.id;
    let mut draft = Draft::new(context);
    draft.add(one);
    Ok(draft.plan(did, id))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct DeleteOrganizationInput {
    pub organization: Ref,
}

define_write! {
    DELETE_ORGANIZATION = delete_organization(DeleteOrganizationInput),
    Delete "/organizations/{organization}", Remove,
    "Delete an organization",
    "Deletes an organization. Its people stay, and their roles keep its name as text."
}

pub(super) fn remove_organization(draft: &mut Draft<'_>, one: &Organization) {
    let book = draft.context.book;
    let id = one.id;
    let to_text = |at: &mut Option<Place>| {
        if at.as_ref().and_then(Place::organization) == Some(id) {
            *at = Some(Place::Name(one.name.clone()));
        }
    };
    for person in book.organization_people(id) {
        draft.edit::<Person>(person.id, |person| {
            person
                .roles
                .iter_mut()
                .for_each(|role| to_text(&mut role.at));
            person
                .studies
                .iter_mut()
                .for_each(|study| to_text(&mut study.at));
        });
    }
    for thread in book.organization_threads(id) {
        draft.edit::<Thread>(thread.id, |thread| thread.organization = None);
    }
    draft.remove::<Organization>(id);
}

fn delete_organization(
    input: DeleteOrganizationInput,
    context: &Context<'_>,
) -> Result<Plan, Problem> {
    let one = names::organization(context.book, &input.organization)?;
    let mut draft = Draft::new(context);
    remove_organization(&mut draft, one);
    Ok(draft.plan(format!("Deleted {}. Its people stay.", one.name), None))
}
