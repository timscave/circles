use circles_core::{Date, Id, InOrder, Outcome, Thread, format};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::define_read;
use crate::names::{self, organization_line};
use crate::views::{
    ConversationView, EventView, OrganizationRef, PersonLine, PersonRef, PromiseView, Said,
};
use crate::{Context, Problem, Ref};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum ThreadTab {
    #[default]
    Open,
    Closed,
}

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ListThreadsInput {
    #[serde(default)]
    pub tab: ThreadTab,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ThreadList {
    pub open: usize,
    pub closed: usize,
    pub threads: Vec<ThreadLine>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ThreadLine {
    pub id: Id,
    pub title: String,
    pub people: Vec<PersonRef>,
    /// `Karim Benali and Samir Ouazzani`, or first names when there are more.
    pub people_text: String,
    /// The last thing said that is part of it.
    pub last: Option<Said>,
    pub open_promises: usize,
    pub ended: Option<EndingView>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct EndingView {
    pub on: Date,
    pub outcome: Outcome,
    /// `Landed 18 Dec`.
    pub text: String,
    /// One line to remember.
    pub line: String,
}

define_read! {
    LIST_THREADS = list_threads(ListThreadsInput) -> ThreadList, "/threads",
    "Threads",
    "What he is trying to land that takes several people: its people, the last thing said and the \
     promises still open."
}

fn outcome(outcome: Outcome) -> &'static str {
    match outcome {
        Outcome::Landed => "Landed",
        Outcome::NotLanded => "Not landed",
        Outcome::Dropped => "Dropped",
    }
}

impl Context<'_> {
    fn ending(&self, thread: &Thread) -> Option<EndingView> {
        thread.ended.as_ref().map(|ended| EndingView {
            on: ended.on,
            outcome: ended.outcome,
            text: format!("{} {}", outcome(ended.outcome), self.day(ended.on)),
            line: ended.line.clone(),
        })
    }

    pub(crate) fn thread_line(&self, one: &Thread) -> ThreadLine {
        let last = self.book.thread_conversations(one.id).next();
        let promises = self.book.thread_promises(one.id);
        ThreadLine {
            id: one.id,
            title: one.title.clone(),
            people: self.people_refs(&one.people),
            people_text: if one.people.len() > 2 {
                self.first_names(&one.people)
            } else {
                self.full_names(&one.people)
            },
            last: last.map(|last| self.said(last, None)),
            open_promises: promises.filter(|one| one.closed.is_none()).count(),
            ended: self.ending(one),
        }
    }
}

fn list_threads(input: ListThreadsInput, context: &Context<'_>) -> Result<ThreadList, Problem> {
    let book = context.book;
    let open = book.threads().filter(|one| one.is_open()).count();
    let wanted = input.tab == ThreadTab::Open;
    let mut threads: Vec<_> = book
        .threads()
        .filter(|one| one.is_open() == wanted)
        .collect();
    // The latest to move first: the last conversation of an open one, the end of a closed one.
    threads.sort_by_cached_key(|one| {
        let moved = match &one.ended {
            Some(ended) => ended.on,
            None => book
                .thread_conversations(one.id)
                .next()
                .map_or(one.since, |last| last.on),
        };
        std::cmp::Reverse((moved, InOrder(one.id)))
    });
    Ok(ThreadList {
        open,
        closed: book.threads().len() - open,
        threads: threads
            .into_iter()
            .map(|one| context.thread_line(one))
            .collect(),
    })
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetThreadInput {
    /// By id or title.
    pub thread: Ref,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ThreadView {
    pub id: Id,
    pub title: String,
    pub open: bool,
    pub since: Date,
    /// `since 12 Nov · 4 conversations`.
    pub line: String,
    pub about: String,
    pub organization: Option<OrganizationRef>,
    /// `Software · Montréal`.
    pub organization_line: String,
    /// The rhythm it gives its people while it is open, in days.
    pub every: Option<u16>,
    pub people: Vec<PersonLine>,
    /// The ones made in it, the open ones first.
    pub promises: Vec<PromiseView>,
    pub open_promises: usize,
    /// The events still ahead.
    pub events: Vec<EventView>,
    pub conversations_total: usize,
    pub conversations: Vec<ConversationView>,
    pub ended: Option<EndingView>,
}

define_read! {
    GET_THREAD = get_thread(GetThreadInput) -> ThreadView, "/threads/{thread}",
    "One thread",
    "What it is about, its people and where each stands, its promises, the events ahead and the \
     conversations from everyone in it."
}

const CONVERSATIONS: usize = 30;

fn get_thread(input: GetThreadInput, context: &Context<'_>) -> Result<ThreadView, Problem> {
    let book = context.book;
    let one = names::thread(book, &input.thread)?;
    let open = book.by_due(book.thread_promises(one.id), context.now);
    let closed = book
        .thread_promises(one.id)
        .filter(|one| one.closed.is_some());
    let total = book.thread_conversations(one.id).count();
    let organization = one.organization.and_then(|id| book.organization(id));
    Ok(ThreadView {
        id: one.id,
        title: one.title.clone(),
        open: one.is_open(),
        since: one.since,
        line: format!(
            "since {} · {}",
            context.day(one.since),
            format::count(total, "conversation", "conversations")
        ),
        about: one.about.clone(),
        organization: one.organization.and_then(|id| context.organization_ref(id)),
        organization_line: organization.map(organization_line).unwrap_or_default(),
        every: one.every,
        people: one
            .people
            .iter()
            .filter_map(|&id| book.person(id))
            .map(|person| context.person_line(person))
            .collect(),
        open_promises: open.len(),
        promises: open
            .into_iter()
            .map(|(due, one)| context.promise_due_on(one, due))
            .chain(closed.map(|one| context.promise_view(one)))
            .collect(),
        events: {
            let mut ahead: Vec<_> = book
                .thread_events(one.id)
                .filter(|event| {
                    book.event_state(event, context.now) == circles_core::EventState::Ahead
                })
                .collect();
            ahead.sort_by_key(|event| (event.on, event.at, InOrder(event.id)));
            ahead
                .into_iter()
                .map(|event| context.event_view(event))
                .collect()
        },
        conversations_total: total,
        conversations: book
            .thread_conversations(one.id)
            .take(CONVERSATIONS)
            .map(|one| context.conversation_view(one))
            .collect(),
        ended: context.ending(one),
    })
}
