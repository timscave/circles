use circles_core::{
    Entity, Fact, FactKind, Id, InOrder, Later, Mark, Moment, Person, format, names,
};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::{Page, define_read};
use crate::names::{organization_line, role_line};
use crate::views::{
    ConversationView, EventView, OrganizationRef, PersonLine, PersonRef, PromiseView, RingView,
    ThreadRef,
};
use crate::writes::new_people;
use crate::{Context, Problem};

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetTodayInput {
    /// How many people to contact, 50 when it is not said. `counts` always has them all.
    #[serde(default)]
    pub limit: Option<usize>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct TodayView {
    pub date: circles_core::Date,
    /// `Tue 22 Dec 2026`.
    pub day: String,
    pub counts: CountsView,
    pub to_meet: Vec<Meeting>,
    pub to_contact: Vec<ToContact>,
    pub later: Vec<LaterView>,
    pub coming_up: Vec<PersonLine>,
    /// The promises due this week, late ones included.
    pub promises: Vec<PromiseView>,
    pub recorded: Vec<Recorded>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct CountsView {
    pub to_meet: usize,
    pub to_contact: usize,
    /// The number beside Today: the first two together.
    pub beside_today: usize,
    pub promises_to_keep: usize,
    pub promised_to_you: usize,
}

/// An event of today, with who comes. One that is over asks how it went.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct Meeting {
    pub event: EventView,
    pub people: Vec<PersonLine>,
    /// The last conversation with any of them.
    pub last: Option<ConversationView>,
    /// What he promised them for when they next talk.
    pub promises: Vec<ToBringUp>,
    pub threads: Vec<ThreadRef>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ToContact {
    #[serde(flatten)]
    pub line: PersonLine,
    pub last: Option<ConversationView>,
    pub promises: Vec<ToBringUp>,
    pub threads: Vec<ThreadRef>,
}

/// A promise he made, on the line of whom he is about to talk to.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ToBringUp {
    #[serde(flatten)]
    pub promise: PromiseView,
    /// `You promised: bring the score`, and `You promised Nora: bring the score` where several
    /// people come.
    pub line: String,
}

/// An event or a birthday later this week.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct LaterView {
    pub on: circles_core::Date,
    /// `Thu 24 Dec`.
    pub day: String,
    pub event: Option<EventView>,
    pub birthday: Option<PersonRef>,
    /// `Yasmine Tazi’s birthday`, or what the event is.
    pub text: String,
}

/// Something an agent recorded that he has not checked.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct Recorded {
    pub entity: Entity,
    pub id: Id,
    /// Whom or what it is about.
    pub title: String,
    pub people: Vec<PersonRef>,
    pub organization: Option<OrganizationRef>,
    pub agent: String,
    pub at: Moment,
    /// `today 14:10`.
    pub when: String,
    pub text: String,
    /// What came with it: `New promise: send an outline of the talk, by 5 Jan`, `New person`.
    pub news: Vec<String>,
}

define_read! {
    GET_TODAY = get_today(GetTodayInput) -> TodayView, "/today",
    "Today",
    "What the day holds: who he meets, who to contact with the most late first, what comes later \
     this week, who comes due next, the promises due this week, and what agents recorded that he \
     has not checked. Read this each morning."
}

fn get_today(input: GetTodayInput, context: &Context<'_>) -> Result<TodayView, Problem> {
    let book = context.book;
    let today = book.today(context.now);
    let first = Page {
        limit: input.limit,
        offset: None,
    };
    let bring_up = |ids: &[Id]| {
        let mut promises: Vec<_> = ids.iter().flat_map(|&id| book.to_bring_up(id)).collect();
        promises.sort_by_key(|one| InOrder(one.id));
        promises.dedup_by_key(|one| one.id);
        let views = promises.into_iter().map(|one| {
            let promise = context.promise_view(one);
            let whom = if ids.len() > 1 {
                promise.who.as_str()
            } else {
                "You promised"
            };
            let line = format!("{whom}: {}", inside(&one.what));
            ToBringUp { promise, line }
        });
        views.collect::<Vec<_>>()
    };
    Ok(TodayView {
        date: context.today(),
        day: format::header(context.today()),
        counts: CountsView {
            to_meet: today.counts.to_meet,
            to_contact: today.counts.to_contact,
            beside_today: today.counts.beside_today(),
            promises_to_keep: today.counts.to_keep,
            promised_to_you: today.counts.promised_to_you,
        },
        to_meet: today
            .to_meet
            .iter()
            .map(|(event, _)| {
                let people = event.people.iter().filter_map(|&id| book.person(id));
                let last = event
                    .people
                    .iter()
                    .filter_map(|&id| book.last_conversation(id));
                let mut threads: Vec<_> = context.thread_of(event.thread).into_iter().collect();
                for thread in event.people.iter().flat_map(|&id| context.open_threads(id)) {
                    if !threads.contains(&thread) {
                        threads.push(thread);
                    }
                }
                Meeting {
                    event: context.event_view(event),
                    people: people
                        .map(|one| {
                            let mut line = context.person_line(one);
                            if event.on == context.today() {
                                // They stay due today until he says how it went.
                                line.ring = line.ring.map(|_| RingView::TODAY);
                            }
                            line
                        })
                        .collect(),
                    last: last
                        .max_by_key(|one| (one.on, InOrder(one.id)))
                        .map(|one| context.conversation_view(one)),
                    promises: bring_up(&event.people),
                    threads,
                }
            })
            .collect(),
        to_contact: first
            .of(today.to_contact.iter())
            .map(|(person, standing)| ToContact {
                line: context.line_of(person, standing),
                last: standing.last.map(|one| context.conversation_view(one)),
                promises: bring_up(&[person.id]),
                threads: context.open_threads(person.id),
            })
            .collect(),
        later: today
            .later
            .iter()
            .map(|(on, one)| {
                let (event, birthday, text) = match one {
                    Later::Event(event) => {
                        (Some(context.event_view(event)), None, event.what.clone())
                    }
                    Later::Birthday(person) => (
                        None,
                        Some(context.person_ref(person)),
                        format!("{} birthday", names::possessive(&person.name)),
                    ),
                };
                LaterView {
                    on: *on,
                    day: format::weekday(*on, context.today()),
                    event,
                    birthday,
                    text,
                }
            })
            .collect(),
        coming_up: today
            .coming_up
            .iter()
            .map(|(person, standing)| context.line_of(person, standing))
            .collect(),
        promises: today
            .promises
            .iter()
            .map(|one| context.promise_due_on(one, one.due))
            .collect(),
        recorded: recorded(context),
    })
}

/// What agents recorded and he has not checked, the latest first. A promise made in a conversation
/// that is there too comes with it, and so does someone who was added with it.
pub(crate) fn recorded(context: &Context<'_>) -> Vec<Recorded> {
    let book = context.book;
    let mut all: Vec<_> = book
        .unchecked()
        .filter_map(|(entity, id)| match entity {
            Entity::Person => {
                let mut with = book.person_conversations(id);
                if with.any(|one| new_people(context, one).any(|person| person.id == id)) {
                    return None;
                }
                recorded_person(context, book.person(id)?)
            }
            Entity::Organization => {
                let one = book.organization(id)?;
                let mark = *one
                    .marks()
                    .filter(|mark| !mark.checked)
                    .max_by_key(|m| m.at)?;
                let new = one.mark.is_some_and(|mark| !mark.checked);
                let mut news = new_facts(&one.facts);
                let text = if new {
                    organization_line(one)
                } else {
                    String::new()
                };
                if new {
                    news.insert(0, "New organization".to_owned());
                }
                Some(Recorded {
                    title: one.name.clone(),
                    organization: context.organization_ref(id),
                    text,
                    news,
                    ..line(context, entity, id, mark)
                })
            }
            Entity::Conversation => {
                let one = book.conversation(id)?;
                let mut news: Vec<_> = new_people(context, one)
                    .map(|person| match one.people.len() {
                        1 => "New person".to_owned(),
                        _ => format!("New person: {}", person.name),
                    })
                    .collect();
                news.extend(promise_news(context, id));
                Some(Recorded {
                    title: context.full_names(&one.people),
                    people: context.people_refs(&one.people),
                    text: one.said.clone(),
                    news,
                    ..line(context, entity, id, one.mark?)
                })
            }
            Entity::Promise => {
                let one = book.promise(id)?;
                let conversation = one.conversation.and_then(|id| book.conversation(id));
                if conversation
                    .and_then(|one| one.mark)
                    .is_some_and(|mark| !mark.checked)
                {
                    return None;
                }
                Some(Recorded {
                    title: context.full_names(&one.people),
                    people: context.people_refs(&one.people),
                    text: String::new(),
                    news: vec![promise_line(context, one)],
                    ..line(context, entity, id, one.mark?)
                })
            }
            Entity::Event => {
                let one = book.event(id)?;
                let mut when = format::weekday(one.on, context.today());
                if let Some(at) = one.at {
                    when = format!("{when} {at}");
                }
                Some(Recorded {
                    title: context.full_names(&one.people),
                    people: context.people_refs(&one.people),
                    text: format!("{}, {when}", one.what),
                    news: vec!["New event".to_owned()],
                    ..line(context, entity, id, one.mark?)
                })
            }
            Entity::Circle | Entity::Agent | Entity::Thread => None,
        })
        .collect();
    all.sort_by_key(|one| std::cmp::Reverse((one.at, InOrder(one.id))));
    all
}

fn line(context: &Context<'_>, entity: Entity, id: Id, mark: Mark) -> Recorded {
    Recorded {
        entity,
        id,
        title: String::new(),
        people: Vec::new(),
        organization: None,
        agent: context.via(Some(&mark)).unwrap_or_default(),
        at: mark.at,
        when: format::moment(mark.at, context.today()),
        text: String::new(),
        news: Vec::new(),
    }
}

/// `Send` in the middle of a sentence is `send`. A word in capitals stays.
fn inside(text: &str) -> String {
    let mut letters = text.chars();
    match (letters.next(), letters.next()) {
        (Some(first), Some(second)) if first.is_uppercase() && second.is_lowercase() => {
            first.to_lowercase().chain(text.chars().skip(1)).collect()
        }
        _ => text.to_owned(),
    }
}

fn promise_line(context: &Context<'_>, one: &circles_core::Promise) -> String {
    let what = inside(&one.what);
    let by = format::due(one.due, context.today());
    match one.owes {
        circles_core::Owes::You => format!("New promise: {what}, {by}"),
        circles_core::Owes::Them => format!("New promise to you: {what}, {by}"),
    }
}

/// The promises an agent recorded with a conversation, and the ones it found kept.
fn promise_news(context: &Context<'_>, conversation: Id) -> Vec<String> {
    let promises = context.book.conversation_promises(conversation);
    promises
        .flat_map(|one| {
            let made = one.conversation == Some(conversation);
            let new = made && one.mark.is_some_and(|mark| !mark.checked);
            let closed = one.closed.and_then(|closed| closed.conversation);
            let kept = closed == Some(conversation);
            [
                new.then(|| promise_line(context, one)),
                kept.then(|| format!("Kept: {}", inside(&one.what))),
            ]
        })
        .flatten()
        .collect()
}

fn fact_name(kind: FactKind) -> &'static str {
    match kind {
        FactKind::About => "About",
        FactKind::KeepInMind => "Keep in mind",
        FactKind::Skill => "Skill",
        FactKind::Language => "Language",
        FactKind::Family => "Family",
        FactKind::Interest => "Interest",
        FactKind::GoodToKnow => "Good to know",
    }
}

fn new_facts(facts: &[Fact]) -> Vec<String> {
    facts
        .iter()
        .filter(|fact| fact.mark.is_some_and(|mark| !mark.checked))
        .map(|fact| {
            let name = if fact.label.is_empty() {
                fact_name(fact.kind)
            } else {
                &fact.label
            };
            format!("{name}: {}", fact.text)
        })
        .collect()
}

fn recorded_person(context: &Context<'_>, person: &Person) -> Option<Recorded> {
    let unchecked = |mark: Option<Mark>| mark.is_some_and(|mark| !mark.checked);
    let mark = *person
        .marks()
        .filter(|mark| !mark.checked)
        .max_by_key(|mark| mark.at)?;
    let new = unchecked(person.mark);
    let mut news = Vec::new();
    if new {
        news.push("New person".to_owned());
    } else {
        // What a new person came with is on their page: one line says enough.
        for role in person.roles.iter().filter(|role| unchecked(role.mark)) {
            let at = role.at.as_ref();
            let at = at.map(|at| crate::names::place_name(context.book, at));
            let words: Vec<_> = [role.title.as_str(), at.unwrap_or("")]
                .into_iter()
                .filter(|word| !word.is_empty())
                .collect();
            news.push(format!("New role: {}", words.join(", ")));
        }
        for study in person.studies.iter().filter(|study| unchecked(study.mark)) {
            news.push(format!("Studied: {}", study.title));
        }
        if let Some(born) = person.birthday.filter(|_| unchecked(person.birthday_mark)) {
            news.push(format!("Birthday: {}", format::birthday(born)));
        }
        news.extend(new_facts(&person.facts));
    }
    let text = match (new, person.how_met.is_empty()) {
        (true, false) => person.how_met.clone(),
        (true, true) => role_line(context.book, person),
        (false, _) => String::new(),
    };
    Some(Recorded {
        title: person.name.clone(),
        people: vec![context.person_ref(person)],
        text,
        news,
        ..line(context, Entity::Person, person.id, mark)
    })
}
