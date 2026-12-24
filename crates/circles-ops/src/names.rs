//! Finding the one a caller means: by its number, or by its name whatever the capitals and accents.

use circles_core::{Book, Circle, Id, Organization, Person, Place, Thread, fold};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::{Candidate, Code, Problem};

/// How an input names a record: by its number, or by its name.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(untagged)]
pub enum Ref {
    Id(Id),
    Name(String),
}

impl From<Id> for Ref {
    fn from(id: Id) -> Self {
        Self::Id(id)
    }
}

impl Ref {
    /// The number, when it is one. A part of an address is always a text.
    fn id(&self) -> Option<Id> {
        match self {
            Self::Id(id) => Some(*id),
            Self::Name(name) => name.trim().parse().ok(),
        }
    }

    pub(crate) fn text(&self) -> String {
        match self {
            Self::Id(id) => id.to_string(),
            Self::Name(name) => name.trim().to_owned(),
        }
    }
}

/// How many candidates a refusal lists.
const CANDIDATES: usize = 8;

/// Whether every word typed begins a word of a folded text.
pub(crate) fn begins_words(text: &str, typed: &str) -> bool {
    begins_words_of(&[text], typed)
}

/// The same for several texts at once, without putting them into one.
pub(crate) fn begins_words_of(texts: &[&str], typed: &str) -> bool {
    let mut words = typed.split(' ');
    !typed.is_empty()
        && words.all(|word| {
            let mut there = texts.iter().flat_map(|text| text.split([' ', '-', '\'']));
            there.any(|one| one.starts_with(word))
        })
}

/// Finds the one a name means among folded names: the one called exactly that, else the only one
/// whose words begin so.
fn find<'a, T>(
    named: &str,
    what: &str,
    exact: Vec<&'a T>,
    all: impl Iterator<Item = (&'a str, &'a T)>,
    candidate: impl Fn(&T) -> Candidate,
) -> Result<&'a T, Problem> {
    let typed = fold(named);
    if typed.is_empty() {
        return Err(Problem::invalid(format!(
            "The name of the {what} is empty."
        )));
    }
    let found = if exact.is_empty() {
        all.filter(|(name, _)| begins_words(name, &typed))
            .map(|(_, one)| one)
            .collect()
    } else {
        exact
    };
    match found[..] {
        [one] => Ok(one),
        [] => Err(Problem::not_found(format!(
            "There is no {what} called {}.",
            named.trim()
        ))),
        _ => Err(Problem::new(
            Code::Ambiguous,
            format!("Several fit {}: say which.", named.trim()),
        )
        .next("Give the id of one of the candidates.")
        .candidates(
            found
                .iter()
                .take(CANDIDATES)
                .map(|one| candidate(one))
                .collect(),
        )),
    }
}

/// The name of the place a role or a study was at.
pub(crate) fn place_name<'a>(book: &'a Book, place: &'a Place) -> &'a str {
    match place {
        Place::Organization(id) => book.organization(*id).map_or("", |one| &one.name),
        Place::Name(name) => name,
    }
}

/// `VP Engineering, Norvia`, `Cousin`, or nothing.
pub(crate) fn role_line(book: &Book, person: &Person) -> String {
    let Some(role) = person.role() else {
        return String::new();
    };
    match &role.at {
        Some(place) if role.title.is_empty() => place_name(book, place).to_owned(),
        Some(place) => format!("{}, {}", role.title, place_name(book, place)),
        None => role.title.clone(),
    }
}

/// `Software · Montréal`.
pub(crate) fn organization_line(organization: &Organization) -> String {
    let parts = [organization.sector.as_str(), organization.city.as_str()];
    let parts: Vec<_> = parts.into_iter().filter(|part| !part.is_empty()).collect();
    parts.join(" · ")
}

pub(crate) fn person_candidate(book: &Book, person: &Person) -> Candidate {
    Candidate {
        id: person.id,
        name: person.name.clone(),
        about: role_line(book, person),
    }
}

pub(crate) fn organization_candidate(organization: &Organization) -> Candidate {
    Candidate {
        id: organization.id,
        name: organization.name.clone(),
        about: organization_line(organization),
    }
}

fn no_number(id: Id, what: &str) -> Problem {
    Problem::not_found(format!("There is no {what} with the id {id}."))
}

pub fn person<'a>(book: &'a Book, named: &Ref) -> Result<&'a Person, Problem> {
    if let Some(id) = named.id() {
        return book.person(id).ok_or_else(|| no_number(id, "person"));
    }
    let name = named.text();
    find(
        &name,
        "person",
        book.people_named(&name).collect(),
        book.people().map(|one| (book.name_key(one.id), one)),
        |one| person_candidate(book, one),
    )
    .map_err(|problem| match problem.code {
        Code::NotFound => problem.next("Look with find_names, or add them with add_person."),
        _ => problem,
    })
}

/// Several people, each once, in the order they were given.
pub(crate) fn people(book: &Book, named: &[Ref]) -> Result<Vec<Id>, Problem> {
    let mut ids = Vec::with_capacity(named.len());
    for one in named {
        let id = person(book, one)?.id;
        if !ids.contains(&id) {
            ids.push(id);
        }
    }
    Ok(ids)
}

pub fn organization<'a>(book: &'a Book, named: &Ref) -> Result<&'a Organization, Problem> {
    if let Some(id) = named.id() {
        return book
            .organization(id)
            .ok_or_else(|| no_number(id, "organization"));
    }
    let name = named.text();
    find(
        &name,
        "organization",
        book.organizations_named(&name).collect(),
        book.organizations().map(|one| (book.name_key(one.id), one)),
        organization_candidate,
    )
}

pub fn thread<'a>(book: &'a Book, named: &Ref) -> Result<&'a Thread, Problem> {
    if let Some(id) = named.id() {
        return book.thread(id).ok_or_else(|| no_number(id, "thread"));
    }
    let name = named.text();
    let typed = fold(&name);
    let exact = book
        .threads()
        .filter(|one| book.name_key(one.id) == typed)
        .collect();
    find(
        &name,
        "thread",
        exact,
        book.threads().map(|one| (book.name_key(one.id), one)),
        |one| Candidate {
            id: one.id,
            name: one.title.clone(),
            about: if one.is_open() { "open" } else { "closed" }.to_owned(),
        },
    )
}

pub(crate) fn circle<'a>(book: &'a Book, named: &Ref) -> Result<&'a Circle, Problem> {
    if let Some(id) = named.id() {
        return book.circle(id).ok_or_else(|| no_number(id, "circle"));
    }
    let name = named.text();
    let folded = fold(&name);
    book.circles()
        .find(|one| fold(&one.name) == folded)
        .ok_or_else(|| {
            let all: Vec<_> = book.circles().map(|one| one.name.as_str()).collect();
            let problem = Problem::not_found(format!("There is no circle called {name}."));
            if all.is_empty() {
                problem
            } else {
                problem.next(format!("There are {}.", circles_core::names::list(&all)))
            }
        })
}

pub(crate) fn circles(book: &Book, named: &[Ref]) -> Result<Vec<Id>, Problem> {
    let mut ids = Vec::with_capacity(named.len());
    for one in named {
        let id = circle(book, one)?.id;
        if !ids.contains(&id) {
            ids.push(id);
        }
    }
    Ok(ids)
}

macro_rules! by_number {
    ($($find:ident $kind:ident $what:literal;)*) => {$(
        pub(crate) fn $find(book: &Book, id: Id) -> Result<&circles_core::$kind, Problem> {
            book.$find(id).ok_or_else(|| no_number(id, $what))
        }
    )*};
}
by_number! {
    conversation Conversation "conversation";
    promise Promise "promise";
    event Event "event";
    agent Agent "agent";
}
