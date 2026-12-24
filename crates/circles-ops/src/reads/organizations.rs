use circles_core::{Colour, Date, FactKind, Id, Tie, fold, format};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::{Page, define_read, people::facts};
use crate::names::{self, begins_words, organization_line, role_line};
use crate::views::{
    ConversationView, FactView, OrganizationLine, Part, PersonLine, PersonRef, PromiseView,
    ThreadRef, how_text, kind_text,
};
use crate::{Context, Problem, Ref, links};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum OrganizationOrder {
    #[default]
    LastConversation,
    Name,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ListOrganizationsInput {
    /// Part of a name or a city.
    #[serde(default)]
    pub filter: String,
    #[serde(default)]
    pub sort: OrganizationOrder,
    #[serde(flatten)]
    pub page: Page,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct OrganizationList {
    pub everything: usize,
    pub total: usize,
    pub organizations: Vec<OrganizationLine>,
}

define_read! {
    LIST_ORGANIZATIONS = list_organizations(ListOrganizationsInput) -> OrganizationList,
    "/organizations",
    "Organizations",
    "The companies, schools, associations and public bodies where his people work or studied, the \
     most recent conversation first."
}

fn list_organizations(
    input: ListOrganizationsInput,
    context: &Context<'_>,
) -> Result<OrganizationList, Problem> {
    let book = context.book;
    let typed = fold(&input.filter);
    let mut all: Vec<_> = book
        .organizations_by_name()
        .filter(|one| {
            let name = book.name_key(one.id);
            typed.is_empty() || begins_words(&format!("{name} {}", fold(&one.city)), &typed)
        })
        .collect();
    if input.sort == OrganizationOrder::LastConversation {
        all.sort_by_cached_key(|one| {
            let last = book.organization_last(one.id);
            std::cmp::Reverse(last.map(|(last, _)| last.on))
        });
    }
    Ok(OrganizationList {
        everything: book.organizations().len(),
        total: all.len(),
        organizations: input
            .page
            .of(all.into_iter())
            .map(|one| context.organization_view(one))
            .collect(),
    })
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetOrganizationInput {
    /// By id or name.
    pub organization: Ref,
}

/// An organization's page: its card, its people, what was said and what is known about it.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct OrganizationView {
    #[serde(flatten)]
    pub line: OrganizationLine,
    /// `Company`.
    pub kind_text: String,
    pub sector: String,
    pub city: String,
    pub size: String,
    pub website: String,
    pub website_link: Option<String>,
    pub linkedin: String,
    pub linkedin_link: Option<String>,
    pub address: String,
    pub last_talked: Option<LastTalked>,
    pub next_contact: Option<NextThere>,
    /// The open threads that name it.
    pub threads: Vec<ThreadRef>,
    /// Who has a role there now.
    pub here: Vec<Here>,
    /// Who had one, or studied there.
    pub before: Vec<Before>,
    pub keep_in_mind: Vec<FactView>,
    /// The same for its card while he knows nobody there: why it is here, with the people it names.
    pub why_here: Vec<Part>,
    /// The open promises with the people there now, the soonest first.
    pub promises: Vec<PromiseView>,
    pub conversations_total: usize,
    pub conversations: Vec<ConversationView>,
    pub about: Option<FactView>,
    pub good_to_know: Vec<FactView>,
    pub via: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct LastTalked {
    pub on: Date,
    pub day: String,
    pub how_text: String,
    pub with: PersonRef,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct NextThere {
    pub on: Date,
    /// `Thu 24 Dec` when it is an event, `24 Dec` otherwise.
    pub day: String,
    pub with: PersonRef,
    /// The time, when it is an event that has one.
    pub at: Option<circles_core::Time>,
    pub delay: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct Here {
    #[serde(flatten)]
    pub line: PersonLine,
    /// What they do there.
    pub title: String,
    pub last: Option<ConversationView>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct Before {
    #[serde(flatten)]
    pub line: PersonLine,
    /// `Operations Director here until October 2026.`
    pub was: String,
}

define_read! {
    GET_ORGANIZATION = get_organization(GetOrganizationInput) -> OrganizationView,
    "/organizations/{organization}",
    "One organization",
    "Its card, who is there now and who used to be, the promises and the conversations with them, \
     and what is known about it."
}

const CONVERSATIONS: usize = 30;

fn get_organization(
    input: GetOrganizationInput,
    context: &Context<'_>,
) -> Result<OrganizationView, Problem> {
    let book = context.book;
    let one = names::organization(book, &input.organization)?;
    let id = one.id;
    let last = book.organization_last(id);
    let next = book.organization_next(id, context.now);
    let conversations = book.organization_conversations(id);
    let threads = book.organization_threads(id);
    let promises = book.organization_promises(id, context.now);
    let facts = |kind| facts(context, &one.facts, kind);
    let keep_in_mind = facts(FactKind::KeepInMind);
    let is_empty = book.here_now(id).next().is_none() && book.here_before(id).next().is_none();
    let why_here = if is_empty {
        let notes: Vec<_> = keep_in_mind.iter().map(|fact| &*fact.text).collect();
        context.linked(&notes.join("\n"))
    } else {
        Vec::new()
    };
    Ok(OrganizationView {
        line: context.organization_view(one),
        kind_text: kind_text(one.kind).to_owned(),
        sector: one.sector.clone(),
        city: one.city.clone(),
        size: one.size.clone(),
        website: one.website.clone(),
        website_link: links::website(&one.website),
        linkedin: one.linkedin.clone(),
        linkedin_link: company(&one.linkedin),
        address: one.address.clone(),
        last_talked: last.map(|(last, person)| LastTalked {
            on: last.on,
            day: context.day(last.on),
            how_text: how_text(last.how).to_owned(),
            with: context.person_ref(person),
        }),
        next_contact: next.map(|(next, person)| NextThere {
            on: next.on,
            day: match next.event {
                Some(_) => format::weekday(next.on, context.today()),
                None => context.day(next.on),
            },
            with: context.person_ref(person),
            at: next.event.and_then(|id| book.event(id)?.at),
            delay: format::delay(next.on, context.today()),
        }),
        threads: threads
            .filter(|thread| thread.is_open())
            .map(|thread| context.thread_ref(thread))
            .collect(),
        here: book
            .here_now(id)
            .map(|(person, role)| Here {
                line: context.person_line(person),
                title: role.title.clone(),
                last: book
                    .last_conversation(person.id)
                    .map(|last| context.conversation_view(last)),
            })
            .collect(),
        before: book
            .here_before(id)
            .map(|(person, tie)| Before {
                line: context.person_line(person),
                was: was(tie),
            })
            .collect(),
        keep_in_mind,
        why_here,
        promises: promises
            .into_iter()
            .map(|(due, one)| context.promise_due_on(one, due))
            .collect(),
        conversations_total: conversations.len(),
        conversations: conversations
            .into_iter()
            .take(CONVERSATIONS)
            .map(|one| context.conversation_view(one))
            .collect(),
        about: facts(FactKind::About).pop(),
        good_to_know: facts(FactKind::GoodToKnow),
        via: context.via(one.mark.as_ref()),
    })
}

/// Its LinkedIn page: a bare name is a company there, where a person's would be a person.
fn company(text: &str) -> Option<String> {
    if text.contains('/') {
        links::profile(text)
    } else if text.is_empty() {
        None
    } else {
        links::profile(&format!("company/{text}"))
    }
}

fn was(tie: Tie<'_>) -> String {
    match tie {
        Tie::Role(role) => match role.until {
            Some(until) if role.title.is_empty() => {
                format!("Here until {}.", format::long_partial(until))
            }
            Some(until) => format!("{} here until {}.", role.title, format::long_partial(until)),
            None => role.title.clone(),
        },
        Tie::Study(study) => {
            let period = match (study.from, study.until) {
                (Some(from), None) => format::partial(from),
                (from, until) => format::period(from, until),
            };
            let what = if study.title.is_empty() {
                "Studied here".to_owned()
            } else {
                format!("Studied here: {}", study.title)
            };
            if period.is_empty() {
                format!("{what}.")
            } else {
                format!("{what}, {period}.")
            }
        }
    }
}

/// An organization or a person as a suggestion under a field.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct Suggestion {
    pub id: Id,
    pub name: String,
    pub initials: String,
    /// `Road freight · Casablanca · 3 people`, or a role.
    pub line: String,
    /// Whether it is called exactly what was typed.
    pub same: bool,
    /// The colour of the first circle of a person.
    pub colour: Option<Colour>,
}

pub(crate) fn suggest_organization(
    context: &Context<'_>,
    one: &circles_core::Organization,
    typed: &str,
) -> Suggestion {
    let there = context.book.here_now(one.id).count();
    let mut line = organization_line(one);
    if there > 0 || line.is_empty() {
        if !line.is_empty() {
            line.push_str(" · ");
        }
        line.push_str(&format::count(there, "person", "people"));
    }
    Suggestion {
        id: one.id,
        name: one.name.clone(),
        initials: circles_core::names::initials(&one.name),
        line,
        same: context.book.name_key(one.id) == typed,
        colour: None,
    }
}

pub(crate) fn suggest_person(
    context: &Context<'_>,
    one: &circles_core::Person,
    typed: &str,
) -> Suggestion {
    Suggestion {
        id: one.id,
        name: one.name.clone(),
        initials: circles_core::names::initials(&one.name),
        line: role_line(context.book, one),
        same: context.book.name_key(one.id) == typed,
        colour: context.person_ref(one).colour,
    }
}
