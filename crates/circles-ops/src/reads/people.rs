use circles_core::{Birthday, Conversation, Date, Fact, FactKind, Id, Person, Place, fold, format};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::{Page, define_read};
use crate::names::{self, begins_words, begins_words_of};
use crate::views::{
    ChannelView, CircleRef, ConversationView, EntryView, FactView, Part, PersonLine, PlaceView,
    PromiseView, RhythmView, ThreadRef,
};
use crate::{Context, Problem, Ref, links};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum PeopleOrder {
    /// The most recent conversation first.
    #[default]
    LastConversation,
    Name,
    /// The soonest first, and those with no rhythm at the end.
    NextContact,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ListPeopleInput {
    /// Only the people of this circle, by id or name.
    #[serde(default)]
    pub circle: Option<Ref>,
    /// Part of a name, a role or an organization.
    #[serde(default)]
    pub filter: String,
    #[serde(default)]
    pub sort: PeopleOrder,
    #[serde(flatten)]
    pub page: Page,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct PeopleList {
    /// How many there are in all, before the filter.
    pub everyone: usize,
    /// How many fit the circle and the filter.
    pub total: usize,
    pub people: Vec<PersonLine>,
}

define_read! {
    LIST_PEOPLE = list_people(ListPeopleInput) -> PeopleList, "/people",
    "People",
    "Everyone, or one circle, or those a filter fits: name, role and organization, and the next \
     contact. The most recent conversation comes first unless `sort` says otherwise."
}

fn list_people(input: ListPeopleInput, context: &Context<'_>) -> Result<PeopleList, Problem> {
    let book = context.book;
    let circle = input.circle.as_ref();
    let circle = circle.map(|one| names::circle(book, one)).transpose()?;
    // The comma of `VP Engineering, Norvia` is in neither the role nor the organization.
    let typed = fold(&input.filter.replace(',', " "));
    // It is asked at every key, for everyone.
    let has_typed = |person: &Person| {
        let name = book.name_key(person.id);
        let Some(role) = person.role() else {
            return begins_words(name, &typed);
        };
        let title = fold(&role.title);
        match &role.at {
            Some(Place::Organization(id)) => {
                begins_words_of(&[name, &title, book.name_key(*id)], &typed)
            }
            Some(Place::Name(place)) => begins_words_of(&[name, &title, &fold(place)], &typed),
            None => begins_words_of(&[name, &title], &typed),
        }
    };
    let fits = |person: &&Person| {
        circle.is_none_or(|circle| person.circles.contains(&circle.id))
            && (typed.is_empty() || has_typed(person))
    };
    let mut people: Vec<&Person> = book.people_by_name().filter(fits).collect();
    match input.sort {
        PeopleOrder::Name => {}
        PeopleOrder::LastConversation => people.sort_by_cached_key(|person| {
            let last = book.last_conversation(person.id).map(|last| last.on);
            std::cmp::Reverse(last)
        }),
        PeopleOrder::NextContact => people.sort_by_cached_key(|person| {
            let next = book.standing(person, context.now).next();
            (next.is_none(), next.map(|next| next.on))
        }),
    }
    Ok(PeopleList {
        everyone: book.people().len(),
        total: people.len(),
        people: input
            .page
            .of(people.into_iter())
            .map(|person| context.person_line(person))
            .collect(),
    })
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetPersonInput {
    /// By id or name.
    pub person: Ref,
}

/// A person's page: the card, what is between them and him, and the profile.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct PersonView {
    #[serde(flatten)]
    pub line: PersonLine,
    pub circles: Vec<CircleRef>,
    /// The role that says who they are.
    pub works: Option<Works>,
    pub last: Option<ConversationView>,
    pub rhythm: RhythmView,
    /// The day "Wait a week" moved the next contact to, while it holds.
    pub waits_until: Option<Date>,
    /// The day "Wait a week" would move it to. Nothing when there is nothing to move.
    pub a_week_later: Option<Date>,
    /// The open threads they are in.
    pub threads: Vec<ThreadRef>,
    pub channel: Option<ChannelView>,
    pub address: String,
    pub city: String,
    pub linkedin: String,
    pub linkedin_link: Option<String>,
    pub how_met: String,
    /// The same, with the names of his people as links.
    pub how_met_parts: Vec<Part>,
    pub added_on: Date,
    pub keep_in_mind: Vec<FactView>,
    /// The open promises on both sides, the soonest first.
    pub promises: Vec<PromiseView>,
    pub conversations_total: usize,
    /// The latest ones.
    pub conversations: Vec<ConversationView>,
    pub profile: Profile,
    pub via: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct Works {
    pub entry: u32,
    pub title: String,
    pub at: Option<PlaceView>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct Profile {
    pub about: Option<FactView>,
    /// The running ones first, then the latest.
    pub roles: Vec<EntryView>,
    pub studies: Vec<EntryView>,
    pub skills: Vec<FactView>,
    pub languages: Vec<FactView>,
    pub birthday: Option<BirthdayView>,
    pub family: Vec<FactView>,
    pub interests: Vec<FactView>,
    pub good_to_know: Vec<FactView>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct BirthdayView {
    pub on: Birthday,
    /// `14 March`.
    pub text: String,
    pub via: Option<String>,
}

define_read! {
    GET_PERSON = get_person(GetPersonInput) -> PersonView, "/people/{person}",
    "One person",
    "Someone's card, what is between them and him (what to keep in mind, the open promises, the \
     latest conversations) and their profile."
}

/// The conversations a page comes with. The rest are asked for a part at a time.
const CONVERSATIONS: usize = 30;

pub(crate) fn facts(context: &Context<'_>, facts: &[Fact], kind: FactKind) -> Vec<FactView> {
    let of_kind = facts.iter().filter(|fact| fact.kind == kind);
    of_kind.map(|fact| context.fact_view(fact)).collect()
}

fn get_person(input: GetPersonInput, context: &Context<'_>) -> Result<PersonView, Problem> {
    let book = context.book;
    let person = names::person(book, &input.person)?;
    let standing = book.standing(person, context.now);
    let facts = |kind| facts(context, &person.facts, kind);
    let mut roles: Vec<_> = person.roles.iter().collect();
    // The latest first: one that runs comes before one that ended.
    roles.sort_by_key(|role| {
        let ended = role.until.map(circles_core::Partial::last_day);
        let began = role.from.map(circles_core::Partial::first_day);
        std::cmp::Reverse((ended.is_none(), ended, began))
    });
    let mut studies: Vec<_> = person.studies.iter().collect();
    studies.sort_by_key(|study| {
        let last = study.until.or(study.from);
        std::cmp::Reverse(last.map(circles_core::Partial::last_day))
    });
    let circles = person.circles.iter().filter_map(|&id| book.circle(id));
    let promises = book.by_due(book.person_promises(person.id), context.now);
    Ok(PersonView {
        line: context.line_of(person, &standing),
        circles: circles
            .map(|one| CircleRef {
                id: one.id,
                name: one.name.clone(),
                colour: one.colour,
            })
            .collect(),
        works: person.role().map(|role| Works {
            entry: role.entry,
            title: role.title.clone(),
            at: context.place_view(role.at.as_ref()),
        }),
        last: standing.last.map(|one| context.conversation_view(one)),
        rhythm: context.rhythm_view(person),
        waits_until: standing.waits_until,
        a_week_later: match standing.event {
            Some(_) => None,
            None => book.a_week_later(person, context.now),
        },
        threads: context.open_threads(person.id),
        channel: context.open_link(person),
        address: person.address.clone(),
        city: person.city.clone(),
        linkedin: person.linkedin.clone(),
        linkedin_link: links::profile(&person.linkedin),
        how_met: person.how_met.clone(),
        how_met_parts: context.linked(&person.how_met),
        added_on: person.added_on,
        keep_in_mind: facts(FactKind::KeepInMind),
        promises: promises
            .into_iter()
            .map(|(due, one)| context.promise_due_on(one, due))
            .collect(),
        conversations_total: book.person_conversations(person.id).count(),
        conversations: book
            .person_conversations(person.id)
            .take(CONVERSATIONS)
            .map(|one| context.conversation_view(one))
            .collect(),
        profile: Profile {
            about: facts(FactKind::About).pop(),
            roles: roles
                .into_iter()
                .map(|one| context.role_view(one))
                .collect(),
            studies: studies
                .into_iter()
                .map(|one| context.study_view(one))
                .collect(),
            skills: facts(FactKind::Skill),
            languages: facts(FactKind::Language),
            birthday: person.birthday.map(|on| BirthdayView {
                on,
                text: format::birthday(on),
                via: context.via(person.birthday_mark.as_ref()),
            }),
            family: facts(FactKind::Family),
            interests: facts(FactKind::Interest),
            good_to_know: facts(FactKind::GoodToKnow),
        },
        via: context.via(person.mark.as_ref()),
    })
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ListConversationsInput {
    /// Only the ones with this person.
    #[serde(default)]
    pub person: Option<Ref>,
    /// Only the ones that are part of this thread.
    #[serde(default)]
    pub thread: Option<Ref>,
    /// Only the ones with someone who was at this organization at the time.
    #[serde(default)]
    pub organization: Option<Ref>,
    #[serde(flatten)]
    pub page: Page,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ConversationList {
    pub total: usize,
    pub conversations: Vec<ConversationView>,
}

define_read! {
    LIST_CONVERSATIONS = list_conversations(ListConversationsInput) -> ConversationList,
    "/conversations",
    "Conversations",
    "What was said, the latest first: everything, or with one person, in one thread, or with the \
     people of an organization. One of the three at most."
}

pub(crate) fn conversation_page<'a>(
    context: &Context<'_>,
    page: Page,
    total: usize,
    all: impl Iterator<Item = &'a Conversation>,
) -> ConversationList {
    ConversationList {
        total,
        conversations: page
            .of(all)
            .map(|one| context.conversation_view(one))
            .collect(),
    }
}

fn list_conversations(
    input: ListConversationsInput,
    context: &Context<'_>,
) -> Result<ConversationList, Problem> {
    let book = context.book;
    let page = input.page;
    match (&input.person, &input.thread, &input.organization) {
        (None, None, None) => {
            let total = book.conversations().len();
            let all = book.latest_conversations();
            Ok(conversation_page(context, page, total, all))
        }
        (Some(person), None, None) => {
            let id = names::person(book, person)?.id;
            let total = book.person_conversations(id).count();
            let all = book.person_conversations(id);
            Ok(conversation_page(context, page, total, all))
        }
        (None, Some(thread), None) => {
            let id = names::thread(book, thread)?.id;
            let total = book.thread_conversations(id).count();
            let all = book.thread_conversations(id);
            Ok(conversation_page(context, page, total, all))
        }
        (None, None, Some(organization)) => {
            let id = names::organization(book, organization)?.id;
            let all = book.organization_conversations(id);
            Ok(conversation_page(context, page, all.len(), all.into_iter()))
        }
        _ => Err(Problem::invalid(
            "Give a person, a thread or an organization, and only one of them.",
        )),
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetConversationInput {
    pub conversation: Id,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ConversationDetail {
    #[serde(flatten)]
    pub conversation: ConversationView,
    /// The promises made in it, and the ones it found kept.
    pub promises: Vec<PromiseView>,
}

define_read! {
    GET_CONVERSATION = get_conversation(GetConversationInput) -> ConversationDetail,
    "/conversations/{conversation}",
    "One conversation",
    "A conversation with the promises made in it."
}

fn get_conversation(
    input: GetConversationInput,
    context: &Context<'_>,
) -> Result<ConversationDetail, Problem> {
    let one = names::conversation(context.book, input.conversation)?;
    let promises = context.book.conversation_promises(one.id);
    Ok(ConversationDetail {
        conversation: context.conversation_view(one),
        promises: promises.map(|one| context.promise_view(one)).collect(),
    })
}
