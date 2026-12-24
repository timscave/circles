use circles_core::{
    Birthday, Fact, FactKind, Id, Mark, Organization, Partial, Person, Role, Study, format,
};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::organizations::place;
use super::{define_write, line, nothing_to_do, written};
use crate::draft::Draft;
use crate::names;
use crate::{Context, Plan, Problem, Ref, given};

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct AddRoleInput {
    pub person: Ref,
    #[serde(default)]
    pub title: String,
    /// By id or name. A name that is not there adds the organization.
    #[serde(default)]
    pub organization: Option<Ref>,
    /// Add the organization when its name only looks like one that is there.
    #[serde(default)]
    pub new_organization: bool,
    #[serde(default)]
    pub from: Option<Partial>,
    /// Nothing for a role that is still running.
    #[serde(default)]
    pub until: Option<Partial>,
}

define_write! {
    ADD_ROLE = add_role(AddRoleInput), Post "/people/{person}/roles", Add,
    "Add a role",
    "Adds what someone does or did, and where. A role with no end is their present one. A new job \
     is a new role: the old one is ended on its own."
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditRoleInput {
    pub person: Ref,
    /// The number of the role on the profile.
    pub entry: u32,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default, deserialize_with = "given")]
    pub organization: Option<Option<Ref>>,
    #[serde(default)]
    pub new_organization: bool,
    #[serde(default, deserialize_with = "given")]
    pub from: Option<Option<Partial>>,
    /// Null for one that is still running.
    #[serde(default, deserialize_with = "given")]
    pub until: Option<Option<Partial>>,
}

define_write! {
    EDIT_ROLE = edit_role(EditRoleInput), Patch "/people/{person}/roles/{entry}", Edit,
    "Edit a role",
    "Changes a role on a profile. What is not given stays as it is."
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct AddStudyInput {
    pub person: Ref,
    /// What they studied: `Master, supply chain`.
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub organization: Option<Ref>,
    #[serde(default)]
    pub new_organization: bool,
    #[serde(default)]
    pub from: Option<Partial>,
    #[serde(default)]
    pub until: Option<Partial>,
}

define_write! {
    ADD_STUDY = add_study(AddStudyInput), Post "/people/{person}/studies", Add,
    "Add a study",
    "Adds what someone studied, and where."
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditStudyInput {
    pub person: Ref,
    pub entry: u32,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default, deserialize_with = "given")]
    pub organization: Option<Option<Ref>>,
    #[serde(default)]
    pub new_organization: bool,
    #[serde(default, deserialize_with = "given")]
    pub from: Option<Option<Partial>>,
    #[serde(default, deserialize_with = "given")]
    pub until: Option<Option<Partial>>,
}

define_write! {
    EDIT_STUDY = edit_study(EditStudyInput), Patch "/people/{person}/studies/{entry}", Edit,
    "Edit a study",
    "Changes a study on a profile. What is not given stays as it is."
}

fn in_order(from: Option<Partial>, until: Option<Partial>) -> Result<(), Problem> {
    if let (Some(from), Some(until)) = (from, until)
        && until.last_day() < from.first_day()
    {
        return Err(Problem::invalid("It ends before it begins."));
    }
    Ok(())
}

fn no_entry(entry: u32) -> Problem {
    Problem::not_found(format!("There is no entry {entry} of that kind here."))
}

/// He looked at it, so it is checked.
fn check(mark: &mut Option<Mark>) {
    if let Some(mark) = mark {
        mark.checked = true;
    }
}

macro_rules! period_entry {
    ($add:ident($add_input:ty), $edit:ident($edit_input:ty), $kind:ident $list:ident,
     $new:literal, $what:literal) => {
        fn $add(input: $add_input, context: &Context<'_>) -> Result<Plan, Problem> {
            let person = names::person(context.book, &input.person)?;
            let mut draft = Draft::new(context);
            let at = match &input.organization {
                Some(named) => place(&mut draft, named, input.new_organization)?,
                None => None,
            };
            let one = $kind {
                entry: person.next_entry(),
                title: line(&input.title, "The title")?,
                at,
                from: input.from,
                until: input.until,
                mark: context.mark(),
            };
            if one.title.is_empty() && one.at.is_none() {
                return Err(Problem::invalid("Give a title or an organization."));
            }
            in_order(one.from, one.until)?;
            draft.edit::<Person>(person.id, |person| person.$list.push(one));
            let did = format!(concat!("Added ", $new, " to {}."), person.name);
            Ok(draft.plan(did, person.id))
        }

        fn $edit(input: $edit_input, context: &Context<'_>) -> Result<Plan, Problem> {
            let person = names::person(context.book, &input.person)?;
            let entry = input.entry;
            let found = person.$list.iter().find(|one| one.entry == entry);
            let before = found.ok_or_else(|| no_entry(entry))?;
            let mut draft = Draft::new(context);
            let mut one = before.clone();
            if let Some(title) = &input.title {
                one.title = line(title, "The title")?;
            }
            match &input.organization {
                Some(Some(named)) => {
                    one.at = place(&mut draft, named, input.new_organization)?;
                }
                Some(None) => one.at = None,
                None => {}
            }
            if let Some(from) = input.from {
                one.from = from;
            }
            if let Some(until) = input.until {
                one.until = until;
            }
            if one.title.is_empty() && one.at.is_none() {
                return Err(Problem::invalid("Give a title or an organization."));
            }
            in_order(one.from, one.until)?;
            if one == *before {
                return Err(nothing_to_do("Nothing to change."));
            }
            check(&mut one.mark);
            draft.edit::<Person>(person.id, |person| {
                for there in &mut person.$list {
                    if there.entry == entry {
                        *there = one.clone();
                    }
                }
            });
            let did = format!(concat!("Edited ", $what, " of {}."), person.name);
            Ok(draft.plan(did, person.id))
        }
    };
}
period_entry!(
    add_role(AddRoleInput),
    edit_role(EditRoleInput),
    Role roles,
    "a role",
    "a role"
);
period_entry!(
    add_study(AddStudyInput),
    edit_study(EditStudyInput),
    Study studies,
    "a study",
    "a study"
);

/// Whose profile a line belongs to: a person's or an organization's.
#[derive(Clone, Copy)]
enum Owner<'a> {
    Person(&'a Person),
    Organization(&'a Organization),
}

impl<'a> Owner<'a> {
    fn find(
        context: &Context<'a>,
        person: Option<&Ref>,
        organization: Option<&Ref>,
    ) -> Result<Self, Problem> {
        match (person, organization) {
            (Some(one), None) => names::person(context.book, one).map(Self::Person),
            (None, Some(one)) => names::organization(context.book, one).map(Self::Organization),
            _ => Err(Problem::invalid(
                "Give a person or an organization, and only one of them.",
            )),
        }
    }

    fn id(self) -> Id {
        match self {
            Self::Person(one) => one.id,
            Self::Organization(one) => one.id,
        }
    }

    fn name(self) -> &'a str {
        match self {
            Self::Person(one) => &one.name,
            Self::Organization(one) => &one.name,
        }
    }

    fn facts(self) -> &'a [Fact] {
        match self {
            Self::Person(one) => &one.facts,
            Self::Organization(one) => &one.facts,
        }
    }

    fn next_entry(self) -> u32 {
        match self {
            Self::Person(one) => one.next_entry(),
            Self::Organization(one) => one.next_entry(),
        }
    }

    /// An organization has no family.
    fn may_have(self, kind: FactKind) -> bool {
        matches!(self, Self::Person(_))
            || matches!(
                kind,
                FactKind::About | FactKind::KeepInMind | FactKind::GoodToKnow
            )
    }

    fn edit(self, draft: &mut Draft<'_>, edit: impl FnOnce(&mut Vec<Fact>)) {
        match self {
            Self::Person(one) => draft.edit::<Person>(one.id, |one| edit(&mut one.facts)),
            Self::Organization(one) => {
                draft.edit::<Organization>(one.id, |one| edit(&mut one.facts));
            }
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct AddFactInput {
    #[serde(default)]
    pub person: Option<Ref>,
    #[serde(default)]
    pub organization: Option<Ref>,
    pub kind: FactKind,
    /// What the line is about, as in `How they buy`. For what is good to know.
    #[serde(default)]
    pub label: String,
    pub text: String,
}

define_write! {
    ADD_FACT = add_fact(AddFactInput), Post "/facts", Add,
    "Add a fact",
    "Adds a line to the profile of a person or of an organization: about, keep_in_mind, skill, \
     language, family, interest or good_to_know. An organization has about, keep_in_mind and \
     good_to_know. There is one text `about`: when it is there, it is edited instead."
}

fn fact_words(kind: FactKind) -> &'static str {
    match kind {
        FactKind::About => "the text about",
        FactKind::KeepInMind => "what to keep in mind about",
        FactKind::Skill => "a skill of",
        FactKind::Language => "a language of",
        FactKind::Family => "the family of",
        FactKind::Interest => "an interest of",
        FactKind::GoodToKnow => "what is good to know about",
    }
}

fn add_fact(input: AddFactInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let owner = Owner::find(context, input.person.as_ref(), input.organization.as_ref())?;
    let kind = input.kind;
    if !owner.may_have(kind) {
        return Err(Problem::invalid(
            "An organization has about, keep_in_mind and good_to_know.",
        ));
    }
    let same_kind = |fact: &&Fact| fact.kind == kind;
    let mut there = owner.facts().iter().filter(same_kind);
    let text = written(&input.text, "The text")?;
    if kind == FactKind::About && there.clone().next().is_some() {
        return Err(
            Problem::refused(format!("There is a text about {} already.", owner.name()))
                .next("Edit that one with edit_fact, or add what is new as good_to_know."),
        );
    }
    let folded = circles_core::fold(&text);
    if there.any(|fact| circles_core::fold(&fact.text) == folded) {
        return Err(nothing_to_do("That is on the profile already."));
    }
    let fact = Fact {
        entry: owner.next_entry(),
        kind,
        label: line(&input.label, "The label")?,
        text,
        mark: context.mark(),
    };
    let mut draft = Draft::new(context);
    owner.edit(&mut draft, |facts| facts.push(fact));
    let did = format!("Added {} {}.", fact_words(kind), owner.name());
    Ok(draft.plan(did, owner.id()))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditFactInput {
    #[serde(default)]
    pub person: Option<Ref>,
    #[serde(default)]
    pub organization: Option<Ref>,
    pub entry: u32,
    #[serde(default)]
    pub label: Option<String>,
    #[serde(default)]
    pub text: Option<String>,
}

define_write! {
    EDIT_FACT = edit_fact(EditFactInput), Patch "/facts/{entry}", Edit,
    "Edit a fact",
    "Changes a line of a profile. What is not given stays as it is."
}

fn edit_fact(input: EditFactInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let owner = Owner::find(context, input.person.as_ref(), input.organization.as_ref())?;
    let entry = input.entry;
    let found = owner.facts().iter().find(|fact| fact.entry == entry);
    let before = found.ok_or_else(|| no_entry(entry))?;
    let mut fact = before.clone();
    if let Some(text) = &input.text {
        fact.text = written(text, "The text")?;
    }
    if let Some(label) = &input.label {
        fact.label = line(label, "The label")?;
    }
    if fact == *before {
        return Err(nothing_to_do("Nothing to change."));
    }
    check(&mut fact.mark);
    let did = format!("Edited {} {}.", fact_words(fact.kind), owner.name());
    let mut draft = Draft::new(context);
    owner.edit(&mut draft, |facts| {
        for there in facts {
            if there.entry == entry {
                *there = fact.clone();
            }
        }
    });
    Ok(draft.plan(did, owner.id()))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct RemoveEntryInput {
    #[serde(default)]
    pub person: Option<Ref>,
    #[serde(default)]
    pub organization: Option<Ref>,
    /// The number of a role, a study or a fact.
    pub entry: u32,
}

define_write! {
    REMOVE_ENTRY = remove_entry(RemoveEntryInput), Delete "/entries/{entry}", Remove,
    "Remove from a profile",
    "Takes a role, a study or a line off the profile of a person or an organization."
}

fn remove_entry(input: RemoveEntryInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let owner = Owner::find(context, input.person.as_ref(), input.organization.as_ref())?;
    let entry = input.entry;
    let fact = owner.facts().iter().any(|fact| fact.entry == entry);
    let period = match owner {
        Owner::Person(one) => {
            one.roles.iter().any(|role| role.entry == entry)
                || one.studies.iter().any(|study| study.entry == entry)
        }
        Owner::Organization(_) => false,
    };
    if !fact && !period {
        return Err(no_entry(entry));
    }
    let mut draft = Draft::new(context);
    owner.edit(&mut draft, |facts| facts.retain(|fact| fact.entry != entry));
    if let Owner::Person(one) = owner {
        draft.edit::<Person>(one.id, |one| {
            one.roles.retain(|role| role.entry != entry);
            one.studies.retain(|study| study.entry != entry);
        });
    }
    let did = format!("Removed a line from the profile of {}.", owner.name());
    Ok(draft.plan(did, owner.id()))
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SetBirthdayInput {
    pub person: Ref,
    /// `03-14`, or `1984-03-14` when the year is known. Null takes it away.
    pub birthday: Option<Birthday>,
}

define_write! {
    SET_BIRTHDAY = set_birthday(SetBirthdayInput), Put "/people/{person}/birthday", Add,
    "Set a birthday",
    "Writes down someone's birthday. An agent can add one and cannot change the one that is there."
}

fn set_birthday(input: SetBirthdayInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let person = names::person(context.book, &input.person)?;
    let name = &person.name;
    if person.birthday == input.birthday {
        return Err(nothing_to_do("Nothing to change."));
    }
    if context.agent.is_some()
        && let Some(there) = person.birthday
    {
        return Err(Problem::refused(format!(
            "The birthday of {name} is {} already.",
            format::birthday(there)
        ))
        .next("Tell him: only he changes it."));
    }
    let did = match input.birthday {
        Some(on) => format!("The birthday of {name} is {}.", format::birthday(on)),
        None => format!("Removed the birthday of {name}."),
    };
    let mark = context.mark().filter(|_| input.birthday.is_some());
    let mut draft = Draft::new(context);
    draft.edit::<Person>(person.id, |person| {
        person.birthday = input.birthday;
        person.birthday_mark = mark;
    });
    Ok(draft.plan(did, person.id))
}
