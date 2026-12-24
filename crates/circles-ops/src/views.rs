//! How records are shown: with their names, their dates in words and their links, so that a screen
//! and an agent read the same thing.

use circles_core::{
    Channel, Colour, Conversation, Date, Event, EventHow, EventState, Fact, How, Id, Mark,
    Organization, Owes, Person, Place, Promise, Ring, Role, Source, Standing, Study, Thread, Time,
    fold, format, names as words,
};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::Context;
use crate::names::{organization_line, place_name, role_line};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum RingState {
    Ahead,
    Today,
    Late,
}

/// The ring around the initials. `share` is what is gone of the time when it is ahead, and the
/// second lap when it is late, from 0 to 1.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct RingView {
    pub state: RingState,
    pub share: f64,
}

impl RingView {
    pub(crate) const TODAY: Self = Self {
        state: RingState::Today,
        share: 1.0,
    };
}

/// Someone, in the least room: enough to draw the initials and to say the name.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct PersonRef {
    pub id: Id,
    pub name: String,
    pub first_name: String,
    pub initials: String,
    /// The colour of the first circle. Nothing for someone in none.
    pub colour: Option<Colour>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct OrganizationRef {
    pub id: Id,
    pub name: String,
    pub initials: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct ThreadRef {
    pub id: Id,
    pub title: String,
    pub open: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct CircleRef {
    pub id: Id,
    pub name: String,
    pub colour: Colour,
}

/// The next contact with someone.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct NextView {
    pub on: Date,
    /// `24 Dec`.
    pub day: String,
    /// `in 2 d`, `today`, `3 d late`.
    pub short: String,
    /// `in 2 days`, `today`, `3 days late`.
    pub delay: String,
    /// How many days late, 0 when it is not.
    pub late: i32,
    /// The event that stands in for it.
    pub event: Option<EventRef>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct EventRef {
    pub id: Id,
    pub what: String,
    pub at: Option<Time>,
    /// The others who come, by first name.
    pub with: String,
}

/// Someone on a line of a list.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct PersonLine {
    #[serde(flatten)]
    pub person: PersonRef,
    /// `VP Engineering, Norvia`.
    pub role: String,
    pub ring: Option<RingView>,
    pub next: Option<NextView>,
}

/// Part of a text: plain, a word that was searched for, or a name that leads to someone.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct Part {
    pub text: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub hit: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub person: Option<Id>,
}

impl Part {
    pub fn plain(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            hit: false,
            person: None,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ConversationView {
    pub id: Id,
    pub on: Date,
    /// `24 Nov`.
    pub day: String,
    pub how: How,
    /// `In person`.
    pub how_text: String,
    pub said: String,
    pub people: Vec<PersonRef>,
    pub thread: Option<ThreadRef>,
    pub event: Option<Id>,
    /// The agent that recorded it.
    pub via: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum PromiseState {
    Open,
    Kept,
    LetGo,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct PromiseView {
    pub id: Id,
    pub what: String,
    pub owes: Owes,
    pub people: Vec<PersonRef>,
    /// `You promised Karim`, `Karim promised`, `Samir promised you`.
    pub who: String,
    /// The day he gave it. Nothing for "when you next talk".
    pub due: Option<Date>,
    /// `by 24 Dec`, `when you next talk`.
    pub by: String,
    /// The day it is due as things stand: its own, or the next contact.
    pub falls_on: Option<Date>,
    /// `in 2 days`, `3 days late`. Nothing when no day can be told, or once it is closed.
    pub delay: Option<String>,
    pub late: bool,
    pub state: PromiseState,
    pub closed_on: Option<Date>,
    /// `kept 18 Dec`, `let go 9 Dec`.
    pub closed: Option<String>,
    pub thread: Option<ThreadRef>,
    pub via: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct EventView {
    pub id: Id,
    pub what: String,
    pub people: Vec<PersonRef>,
    pub how: EventHow,
    pub on: Date,
    pub at: Option<Time>,
    /// `Thu 24 Dec`.
    pub day: String,
    pub state: EventState,
    /// `Ended 15:30`, once it is over and nobody said how it went.
    pub ended: Option<String>,
    pub thread: Option<ThreadRef>,
    /// The conversation that tells how it went.
    pub conversation: Option<Id>,
    pub via: Option<String>,
}

/// Where a role or a study was.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct PlaceView {
    pub name: String,
    /// Nothing for a name kept as text.
    pub organization: Option<Id>,
}

/// A role or a study on a profile.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct EntryView {
    pub entry: u32,
    pub title: String,
    pub at: Option<PlaceView>,
    /// `2023` or `2026-11`.
    pub from: Option<circles_core::Partial>,
    pub until: Option<circles_core::Partial>,
    /// `Nov 2026 – now`.
    pub period: String,
    pub via: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct FactView {
    pub entry: u32,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub label: String,
    pub text: String,
    pub via: Option<String>,
}

/// A rhythm in words, and where it comes from.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct RhythmView {
    pub days: Option<u16>,
    /// `Every 30 days`, `No rhythm`.
    pub text: String,
    /// `from Clients`, `their own`.
    pub from: String,
    /// Whether it was set for them alone.
    pub own: bool,
}

/// An organization on a line of a list.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct OrganizationLine {
    #[serde(flatten)]
    pub organization: OrganizationRef,
    pub kind: circles_core::OrganizationKind,
    /// `Software · Montréal`.
    pub line: String,
    /// Who is there now, or who studied there when nobody is.
    pub people: Vec<PersonRef>,
    /// `Nadia, Adil and Kenza`, `Karim and Reda studied here`.
    pub people_text: String,
    pub last: Option<Said>,
    pub open_threads: usize,
}

/// The last thing said, on the line of a thread or of an organization.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct Said {
    pub on: Date,
    pub day: String,
    /// The first name of who said it.
    pub who: String,
    pub text: String,
}

pub(crate) fn how_text(how: How) -> &'static str {
    match how {
        How::Call => "Call",
        How::InPerson => "In person",
        How::Message => "Message",
        How::Email => "Email",
    }
}

fn ring_view(ring: Ring) -> RingView {
    let (state, share) = match ring {
        Ring::Ahead(share) => (RingState::Ahead, share),
        Ring::Today => return RingView::TODAY,
        Ring::Late(share) => (RingState::Late, share),
    };
    RingView { state, share }
}

impl Context<'_> {
    pub(crate) fn day(&self, date: Date) -> String {
        format::day(date, self.today())
    }

    pub(crate) fn via(&self, mark: Option<&Mark>) -> Option<String> {
        let agent = self.book.agent(mark?.agent)?;
        Some(agent.name.clone())
    }

    pub(crate) fn person_ref(&self, person: &Person) -> PersonRef {
        let circle = person.circles.first();
        PersonRef {
            id: person.id,
            name: person.name.clone(),
            first_name: words::first_name(&person.name).to_owned(),
            initials: words::initials(&person.name),
            colour: circle.and_then(|&id| Some(self.book.circle(id)?.colour)),
        }
    }

    pub(crate) fn people_refs(&self, ids: &[Id]) -> Vec<PersonRef> {
        let people = ids.iter().filter_map(|&id| self.book.person(id));
        people.map(|person| self.person_ref(person)).collect()
    }

    /// `Karim and Samir`.
    pub(crate) fn first_names(&self, ids: &[Id]) -> String {
        let people = ids.iter().filter_map(|&id| self.book.person(id));
        let names: Vec<_> = people.map(|one| words::first_name(&one.name)).collect();
        words::list(&names)
    }

    pub(crate) fn full_names(&self, ids: &[Id]) -> String {
        let people = ids.iter().filter_map(|&id| self.book.person(id));
        let names: Vec<_> = people.map(|one| one.name.as_str()).collect();
        words::list(&names)
    }

    pub(crate) fn organization_ref(&self, id: Id) -> Option<OrganizationRef> {
        let one = self.book.organization(id)?;
        Some(OrganizationRef {
            id,
            name: one.name.clone(),
            initials: words::initials(&one.name),
        })
    }

    pub(crate) fn thread_ref(&self, thread: &Thread) -> ThreadRef {
        ThreadRef {
            id: thread.id,
            title: thread.title.clone(),
            open: thread.is_open(),
        }
    }

    pub(crate) fn thread_of(&self, id: Option<Id>) -> Option<ThreadRef> {
        Some(self.thread_ref(self.book.thread(id?)?))
    }

    /// The open threads someone is in.
    pub(crate) fn open_threads(&self, person: Id) -> Vec<ThreadRef> {
        let threads = self.book.person_threads(person);
        let open = threads.filter(|thread| thread.is_open());
        open.map(|thread| self.thread_ref(thread)).collect()
    }

    pub(crate) fn next_view(&self, person: Id, standing: &Standing<'_>) -> Option<NextView> {
        let next = standing.next()?;
        Some(NextView {
            on: next.on,
            day: self.day(next.on),
            short: format::short_delay(next.on, self.today()),
            delay: format::delay(next.on, self.today()),
            late: standing.late(),
            event: standing.event.map(|event| {
                let others: Vec<Id> = event
                    .people
                    .iter()
                    .copied()
                    .filter(|&id| id != person)
                    .collect();
                EventRef {
                    id: event.id,
                    what: event.what.clone(),
                    at: event.at,
                    with: self.first_names(&others),
                }
            }),
        })
    }

    pub(crate) fn person_line(&self, person: &Person) -> PersonLine {
        self.line_of(person, &self.book.standing(person, self.now))
    }

    pub(crate) fn line_of(&self, person: &Person, standing: &Standing<'_>) -> PersonLine {
        PersonLine {
            person: self.person_ref(person),
            role: role_line(self.book, person),
            ring: standing.ring(person).map(ring_view),
            next: self.next_view(person.id, standing),
        }
    }

    pub(crate) fn rhythm_view(&self, person: &Person) -> RhythmView {
        let rhythm = self.book.rhythm(person);
        let days = rhythm.map(|rhythm| rhythm.days);
        let from = match rhythm.map(|rhythm| rhythm.from) {
            Some(Source::Circle(id)) => {
                let name = self.book.circle(id).map_or("", |one| &one.name);
                format!("from {name}")
            }
            Some(Source::Thread(id)) => {
                let title = self.book.thread(id).map_or("", |one| &one.title);
                format!("from {title}")
            }
            Some(Source::Own) => "their own".to_owned(),
            None if person.rhythm.is_some() => "their own".to_owned(),
            None => String::new(),
        };
        RhythmView {
            days,
            text: format::capital(&format::rhythm(days)),
            from,
            own: person.rhythm.is_some(),
        }
    }

    pub(crate) fn conversation_view(&self, one: &Conversation) -> ConversationView {
        ConversationView {
            id: one.id,
            on: one.on,
            day: self.day(one.on),
            how: one.how,
            how_text: how_text(one.how).to_owned(),
            said: one.said.clone(),
            people: self.people_refs(&one.people),
            thread: self.thread_of(one.thread),
            event: one.event,
            via: self.via(one.mark.as_ref()),
        }
    }

    pub(crate) fn promise_view(&self, one: &Promise) -> PromiseView {
        let falls_on = match one.closed {
            Some(_) => None,
            None => self.book.promise_due(one, self.now),
        };
        self.promise_due_on(one, falls_on)
    }

    /// The same when the day it falls on is known already, as in a list put in order.
    pub(crate) fn promise_due_on(&self, one: &Promise, falls_on: Option<Date>) -> PromiseView {
        let names = self.first_names(&one.people);
        let today = self.today();
        PromiseView {
            id: one.id,
            what: one.what.clone(),
            owes: one.owes,
            people: self.people_refs(&one.people),
            who: match one.owes {
                Owes::You => format!("You promised {names}"),
                Owes::Them => format!("{names} promised you"),
            },
            due: one.due,
            by: format::due(one.due, today),
            falls_on,
            delay: falls_on.map(|on| format::delay(on, today)),
            late: falls_on.is_some_and(|on| on < today),
            state: match one.closed {
                None => PromiseState::Open,
                Some(closed) if closed.kept => PromiseState::Kept,
                Some(_) => PromiseState::LetGo,
            },
            closed_on: one.closed.map(|closed| closed.on),
            closed: one.closed.map(|closed| {
                let word = if closed.kept { "kept" } else { "let go" };
                format!("{word} {}", self.day(closed.on))
            }),
            thread: self.thread_of(one.thread),
            via: self.via(one.mark.as_ref()),
        }
    }

    pub(crate) fn event_view(&self, one: &Event) -> EventView {
        let state = self.book.event_state(one, self.now);
        let ends = one.ends();
        let ended = match one.at {
            // Yesterday's dinner did not end today.
            Some(_) if ends.date == self.today() => format!("Ended {}", ends.time),
            _ => format!("Was {}", format::weekday(one.on, self.today())),
        };
        EventView {
            id: one.id,
            what: one.what.clone(),
            people: self.people_refs(&one.people),
            how: one.how,
            on: one.on,
            at: one.at,
            day: format::weekday(one.on, self.today()),
            state,
            ended: (state == EventState::Over).then_some(ended),
            thread: self.thread_of(one.thread),
            conversation: self.book.event_conversation(one.id).map(|one| one.id),
            via: self.via(one.mark.as_ref()),
        }
    }

    pub(crate) fn place_view(&self, place: Option<&Place>) -> Option<PlaceView> {
        place.map(|place| PlaceView {
            name: place_name(self.book, place).to_owned(),
            organization: place.organization(),
        })
    }

    pub(crate) fn role_view(&self, one: &Role) -> EntryView {
        EntryView {
            entry: one.entry,
            title: one.title.clone(),
            at: self.place_view(one.at.as_ref()),
            from: one.from,
            until: one.until,
            period: format::period(one.from, one.until),
            via: self.via(one.mark.as_ref()),
        }
    }

    pub(crate) fn study_view(&self, one: &Study) -> EntryView {
        EntryView {
            entry: one.entry,
            title: one.title.clone(),
            at: self.place_view(one.at.as_ref()),
            from: one.from,
            until: one.until,
            // Studies end: with no end known, only the beginning is written.
            period: match (one.from, one.until) {
                (Some(from), None) => format::partial(from),
                (from, until) => format::period(from, until),
            },
            via: self.via(one.mark.as_ref()),
        }
    }

    pub(crate) fn fact_view(&self, one: &Fact) -> FactView {
        FactView {
            entry: one.entry,
            label: one.label.clone(),
            text: one.text.clone(),
            via: self.via(one.mark.as_ref()),
        }
    }

    pub(crate) fn organization_view(&self, one: &Organization) -> OrganizationLine {
        let book = self.book;
        let here: Vec<Id> = book.here_now(one.id).map(|(person, _)| person.id).collect();
        let studied: Vec<Id> = if here.is_empty() {
            let before = book.here_before(one.id);
            before
                .filter(|(_, tie)| matches!(tie, circles_core::Tie::Study(_)))
                .map(|(person, _)| person.id)
                .collect()
        } else {
            Vec::new()
        };
        let shown = if here.is_empty() { &studied } else { &here };
        let people = shown.iter().filter_map(|&id| book.person(id));
        let first: Vec<_> = people.map(|one| words::first_name(&one.name)).collect();
        let mut people_text = words::list_up_to(&first, 3);
        if !studied.is_empty() {
            people_text.push_str(" studied here");
        }
        OrganizationLine {
            organization: OrganizationRef {
                id: one.id,
                name: one.name.clone(),
                initials: words::initials(&one.name),
            },
            kind: one.kind,
            line: match organization_line(one) {
                line if line.is_empty() => kind_text(one.kind).to_owned(),
                line if one.sector.is_empty() => format!("{} · {line}", kind_text(one.kind)),
                line => line,
            },
            people: self.people_refs(shown),
            people_text,
            last: book
                .organization_last(one.id)
                .map(|(last, person)| self.said(last, Some(person.id))),
            open_threads: book
                .organization_threads(one.id)
                .filter(|thread| thread.is_open())
                .count(),
        }
    }

    /// The last thing said, by one of its people when it is known which, else by all of them.
    pub(crate) fn said(&self, one: &Conversation, by: Option<Id>) -> Said {
        let people = by.map_or_else(|| one.people.clone(), |id| vec![id]);
        Said {
            on: one.on,
            day: self.day(one.on),
            who: self.first_names(&people),
            text: one.said.clone(),
        }
    }

    /// A text with the full names of his people as parts that lead to them.
    pub(crate) fn linked(&self, text: &str) -> Vec<Part> {
        let mut parts = Vec::new();
        let mut plain = 0;
        let mut at = 0;
        while at < text.len() {
            let begins = text[at..].starts_with(char::is_alphabetic)
                && !text[..at].ends_with(char::is_alphanumeric);
            if let Some((end, id)) = begins.then(|| self.name_at(text, at)).flatten() {
                if plain < at {
                    parts.push(Part::plain(&text[plain..at]));
                }
                parts.push(Part {
                    person: Some(id),
                    ..Part::plain(&text[at..end])
                });
                at = end;
                plain = end;
            } else {
                at += text[at..].chars().next().map_or(1, char::len_utf8);
            }
        }
        if plain < text.len() {
            parts.push(Part::plain(&text[plain..]));
        }
        parts
    }

    /// The person whose full name, of two words or more, stands at a place in a text.
    fn name_at(&self, text: &str, at: usize) -> Option<(usize, Id)> {
        let mut found = None;
        let mut words = 0;
        let mut end = at;
        // No name in an address book is longer than this many words.
        for word in text[at..].split_inclusive(char::is_whitespace).take(6) {
            let bare = word
                .trim_end()
                .trim_end_matches([',', '.', ';', ':', ')', '’']);
            words += 1;
            let stop = end + bare.len();
            if words > 1 {
                let named = fold(&text[at..stop]);
                let mut people = self.book.people_named(&named);
                if let Some(person) = people.next()
                    && people.next().is_none()
                {
                    found = Some((stop, person.id));
                }
            }
            if bare.len() < word.trim_end().len() {
                break;
            }
            end += word.len();
        }
        found
    }

    pub(crate) fn open_link(&self, person: &Person) -> Option<ChannelView> {
        let channel = person.channel?;
        let name = crate::links::channel_name(channel);
        Some(ChannelView {
            channel,
            name: name.to_owned(),
            link: crate::links::channel(channel, &person.address, &person.linkedin),
        })
    }
}

/// The best way to reach someone.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct ChannelView {
    pub channel: Channel,
    pub name: String,
    /// What "Open Email" opens, when the address makes a link.
    pub link: Option<String>,
}

pub(crate) fn kind_text(kind: circles_core::OrganizationKind) -> &'static str {
    use circles_core::OrganizationKind::{Association, Company, PublicBody, School};
    match kind {
        Company => "Company",
        School => "School",
        Association => "Association",
        PublicBody => "Public body",
    }
}
