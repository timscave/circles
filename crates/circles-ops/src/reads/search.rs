use circles_core::{Book, Colour, Entity, Fact, FactKind, Id, Letters, Person, fold};
use memchr::memmem::Finder;
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::define_read;
use super::organizations::{Suggestion, suggest_organization, suggest_person};
use crate::names::role_line;
use crate::views::Part;
use crate::{Context, Problem};

/// What search looks through, in the order the groups are shown.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum GroupKind {
    Organizations,
    People,
    Threads,
    Promises,
    Conversations,
    Profiles,
}

impl GroupKind {
    const ALL: [Self; 6] = [
        Self::Organizations,
        Self::People,
        Self::Threads,
        Self::Promises,
        Self::Conversations,
        Self::Profiles,
    ];
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SearchInput {
    /// The words to look for. Each has to begin a word; capitals and accents do not count.
    pub text: String,
    /// How many of each group, 5 when it is not said, 200 at most.
    #[serde(default)]
    pub limit: Option<usize>,
    /// Only this group.
    #[serde(default)]
    pub group: Option<GroupKind>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct SearchResults {
    pub groups: Vec<Group>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct Group {
    pub kind: GroupKind,
    /// How many there are in all.
    pub total: usize,
    pub hits: Vec<Hit>,
}

/// One thing found, and where it leads.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct Hit {
    /// What opens: a person, an organization, a thread, or a conversation or promise of a person.
    pub entity: Entity,
    pub id: Id,
    /// The page it is on, for a promise or a conversation: its person.
    pub person: Option<Id>,
    /// The mark on the line, for a person or an organization.
    pub initials: Option<String>,
    /// The colour of the first circle of a person.
    pub colour: Option<Colour>,
    /// The day of a conversation: `9 Dec`.
    pub day: Option<String>,
    pub title: Vec<Part>,
    /// What stands beside or under it, with the words found.
    pub text: Vec<Part>,
    /// At the end of the line: `today`, `in 42 d`, `open`, `by 8 Jan`, `3 people`.
    pub end: String,
}

define_read! {
    SEARCH = search(SearchInput) -> SearchResults, "/search",
    "Search",
    "Looks through organizations, people, threads, promises, conversations and profiles, kept \
     promises and closed threads included. The latest come first."
}

const SHOWN: usize = 5;
const MOST: usize = 200;
/// The longest text shown around the first word found, in characters.
const AROUND: usize = 160;

/// The words of a search, folded.
struct Words {
    all: Vec<Word>,
    letters: Letters,
    /// Whether the letters of a text tell all there is to know.
    are_told: bool,
}

struct Word {
    text: String,
    /// Made once: a search looks for it in every text there is.
    finder: Finder<'static>,
}

impl Words {
    fn new(text: &str) -> Self {
        let words = fold(text);
        let all = words.split(' ').map(|word| Word {
            text: word.to_owned(),
            finder: Finder::new(word).into_owned(),
        });
        let letters = words.split(' ').map(Letters::of);
        Self {
            all: all.collect(),
            letters: letters.fold(Letters::default(), Letters::and),
            are_told: words.split(' ').all(Letters::tell),
        }
    }

    fn is_empty(&self) -> bool {
        self.all.iter().all(|word| word.text.is_empty())
    }

    /// Whether every word begins a word of what a record says.
    fn are_said(&self, book: &Book, id: Id) -> bool {
        book.letters(id).hold(self.letters) && (self.are_told || self.are_in(book.text(id)))
    }

    /// Whether every word begins a word of a folded text.
    fn are_in(&self, text: &str) -> bool {
        self.all.iter().all(|word| word.begins_one_of(text))
    }
}

impl Word {
    /// Whether it begins a word of a text.
    fn begins_one_of(&self, text: &str) -> bool {
        let mut from = 0;
        while let Some(found) = self.finder.find(&text.as_bytes()[from..]) {
            let at = from + found;
            if !text[..at].ends_with(char::is_alphanumeric) {
                return true;
            }
            from = at + 1;
        }
        false
    }
}

/// The text in parts, with the words found marked. A long one is cut around the first of them.
fn mark(text: &str, words: &Words) -> Vec<Part> {
    let mut hits: Vec<(usize, usize)> = Vec::new();
    let mut at = 0;
    let mut before = false;
    while at < text.len() {
        let letter = text[at..].chars().next().expect("a letter");
        if letter.is_alphanumeric() && !before {
            let hit = words
                .all
                .iter()
                .filter_map(|word| prefix(&text[at..], &word.text));
            if let Some(length) = hit.max() {
                hits.push((at, at + length));
            }
        }
        before = letter.is_alphanumeric();
        at += letter.len_utf8();
    }
    let (start, end) = cut(text, hits.first().map_or(0, |hit| hit.0));
    let mut parts = Vec::new();
    let mut plain = start;
    for (from, to) in hits
        .into_iter()
        .filter(|hit| hit.0 >= start && hit.1 <= end)
    {
        if from < plain {
            continue;
        }
        if plain < from {
            parts.push(Part::plain(&text[plain..from]));
        }
        parts.push(Part {
            hit: true,
            ..Part::plain(&text[from..to])
        });
        plain = to;
    }
    if plain < end {
        parts.push(Part::plain(&text[plain..end]));
    }
    if start > 0 {
        parts.insert(0, Part::plain("…"));
    }
    if end < text.len() {
        parts.push(Part::plain("…"));
    }
    parts
}

/// How much of a text a folded word covers, when the text begins with it.
fn prefix(text: &str, word: &str) -> Option<usize> {
    let mut folded = String::new();
    for (at, letter) in text.char_indices() {
        folded.push_str(&fold(letter.encode_utf8(&mut [0; 4])));
        if folded.len() >= word.len() {
            return folded.starts_with(word).then_some(at + letter.len_utf8());
        }
        if !word.starts_with(&folded) {
            return None;
        }
    }
    None
}

/// The stretch of a long text to show, with the first word found in it. It begins and ends between
/// words.
fn cut(text: &str, first: usize) -> (usize, usize) {
    let place = |chars: usize| {
        text.char_indices()
            .nth(chars)
            .map_or(text.len(), |(at, _)| at)
    };
    if text.chars().nth(AROUND).is_none() {
        return (0, text.len());
    }
    let before = text[..first].chars().count();
    let from = before.saturating_sub(AROUND / 3);
    let start = if from == 0 {
        0
    } else {
        let at = place(from);
        text[at..first].find(' ').map_or(at, |space| at + space + 1)
    };
    let end = place(from + AROUND);
    let end = match text[start..end].rfind(' ') {
        Some(space) if end < text.len() && start + space > first => start + space,
        _ => end,
    };
    (start, end)
}

/// The first lines found and how many there are in all.
fn collect<T>(
    all: impl Iterator<Item = T>,
    limit: usize,
    hit: impl Fn(T) -> Hit,
) -> (usize, Vec<Hit>) {
    let mut hits = Vec::new();
    let mut total = 0;
    for one in all {
        if total < limit {
            hits.push(hit(one));
        }
        total += 1;
    }
    (total, hits)
}

fn search(input: SearchInput, context: &Context<'_>) -> Result<SearchResults, Problem> {
    let words = Words::new(&input.text);
    if words.is_empty() {
        return Ok(SearchResults { groups: Vec::new() });
    }
    let limit = input.limit.unwrap_or(SHOWN).min(MOST);
    let wanted = |kind| input.group.is_none_or(|group| group == kind);
    let groups = GroupKind::ALL
        .into_iter()
        .filter(|&kind| wanted(kind))
        .filter_map(|kind| {
            let (total, hits) = context.group(kind, &words, limit);
            (total > 0).then_some(Group { kind, total, hits })
        })
        .collect();
    Ok(SearchResults { groups })
}

/// The latest conversation first, then those nobody talked to, by name.
fn latest_first<T>(mut all: Vec<T>, last: impl Fn(&T) -> Option<circles_core::Date>) -> Vec<T> {
    all.sort_by_cached_key(|one| std::cmp::Reverse(last(one)));
    all
}

/// The lines of a profile that hold the words, the name left out.
fn profile_hit<'a>(book: &Book, person: &'a Person, words: &Words) -> Option<&'a Fact> {
    let text = book.text(person.id);
    let (_, profile) = text.split_once('\n')?;
    if !words.are_in(profile) {
        return None;
    }
    // Every word in one line, else the first line that holds one.
    let holds = |fact: &&Fact, all: bool| {
        let line = fold(&fact.text);
        if all {
            words.are_in(&line)
        } else {
            words.all.iter().any(|word| word.begins_one_of(&line))
        }
    };
    let facts = &person.facts;
    facts
        .iter()
        .find(|fact| holds(fact, true))
        .or_else(|| facts.iter().find(|fact| holds(fact, false)))
}

impl Context<'_> {
    fn group(&self, kind: GroupKind, words: &Words, limit: usize) -> (usize, Vec<Hit>) {
        let book = self.book;
        match kind {
            GroupKind::Organizations => {
                let all = book.organizations_by_name();
                let found = all.filter(|one| words.are_in(book.name_key(one.id)));
                let found = latest_first(found.collect(), |one| {
                    Some(book.organization_last(one.id)?.0.on)
                });
                collect(found.into_iter(), limit, |one| {
                    let line = self.organization_view(one);
                    Hit {
                        initials: Some(line.organization.initials),
                        title: mark(&one.name, words),
                        text: vec![Part::plain(line.line)],
                        end: circles_core::format::count(line.people.len(), "person", "people"),
                        ..Hit::new(Entity::Organization, one.id)
                    }
                })
            }
            GroupKind::People => {
                let all = book.people_by_name();
                let found = all.filter(|one| {
                    let name = book.name_key(one.id);
                    words.are_in(name) || {
                        let line = fold(&role_line(book, one));
                        let mut all = words.all.iter();
                        all.all(|word| word.begins_one_of(name) || word.begins_one_of(&line))
                    }
                });
                let found = latest_first(found.collect(), |one| {
                    Some(book.last_conversation(one.id)?.on)
                });
                collect(found.into_iter(), limit, |one| {
                    let line = self.person_line(one);
                    Hit {
                        initials: Some(line.person.initials),
                        colour: line.person.colour,
                        title: mark(&one.name, words),
                        text: mark(&line.role, words),
                        end: line.next.map(|next| next.short).unwrap_or_default(),
                        ..Hit::new(Entity::Person, one.id)
                    }
                })
            }
            GroupKind::Threads => {
                let found: Vec<_> = book
                    .threads()
                    .filter(|one| words.are_said(book, one.id))
                    .collect();
                let mut found = latest_first(found, |one| {
                    let last = book.thread_conversations(one.id).next();
                    Some(last.map_or(one.since, |last| last.on))
                });
                // The open ones before the closed ones.
                found.sort_by_key(|one| !one.is_open());
                collect(found.into_iter(), limit, |one| Hit {
                    title: mark(&one.title, words),
                    text: vec![Part::plain(self.first_names(&one.people))],
                    end: if one.is_open() { "open" } else { "closed" }.to_owned(),
                    ..Hit::new(Entity::Thread, one.id)
                })
            }
            GroupKind::Promises => {
                let open = book.by_due(book.open_promises(), self.now);
                let open = open.into_iter().map(|(_, one)| one);
                let found = open
                    .chain(book.closed_promises())
                    .filter(|one| words.are_said(book, one.id));
                collect(found, limit, |one| {
                    let view = self.promise_view(one);
                    let names = self.full_names(&one.people);
                    let who = match one.owes {
                        circles_core::Owes::You => format!("You promised {names}"),
                        circles_core::Owes::Them => format!("{names} promised you"),
                    };
                    Hit {
                        person: one.people.first().copied(),
                        title: mark(&one.what, words),
                        text: vec![Part::plain(who)],
                        end: view.closed.unwrap_or(view.by),
                        ..Hit::new(Entity::Promise, one.id)
                    }
                })
            }
            GroupKind::Conversations => {
                let found = book
                    .conversations_with(words.letters)
                    .filter(|&id| words.are_told || words.are_in(book.text(id)));
                collect(found, limit, |id| {
                    let one = book.conversation(id).expect("a conversation of the index");
                    Hit {
                        person: one.people.first().copied(),
                        day: Some(self.day(one.on)),
                        title: vec![Part::plain(self.full_names(&one.people))],
                        text: mark(&one.said, words),
                        ..Hit::new(Entity::Conversation, one.id)
                    }
                })
            }
            GroupKind::Profiles => {
                let people = book.people_by_name();
                let found = people.filter_map(|one| Some((one, profile_hit(book, one, words)?)));
                collect(found, limit, |(one, fact)| Hit {
                    initials: Some(circles_core::names::initials(&one.name)),
                    colour: self.person_ref(one).colour,
                    title: vec![Part::plain(&one.name)],
                    text: mark(&fact.text, words),
                    end: if fact.kind == FactKind::KeepInMind {
                        "Keep in mind".to_owned()
                    } else {
                        "Profile".to_owned()
                    },
                    ..Hit::new(Entity::Person, one.id)
                })
            }
        }
    }
}

impl Hit {
    fn new(entity: Entity, id: Id) -> Self {
        Self {
            entity,
            id,
            person: None,
            initials: None,
            colour: None,
            day: None,
            title: Vec::new(),
            text: Vec::new(),
            end: String::new(),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum NameKind {
    People,
    Organizations,
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct FindNamesInput {
    pub kind: NameKind,
    /// What was typed so far.
    #[serde(default)]
    pub text: String,
    /// 5 when it is not said.
    #[serde(default)]
    pub limit: Option<usize>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct FoundNames {
    pub found: Vec<Suggestion>,
    /// Whether one is called exactly what was typed. If not, the name can be added.
    pub same: bool,
}

define_read! {
    FIND_NAMES = find_names(FindNamesInput) -> FoundNames, "/names",
    "Find a name",
    "The people or the organizations a typed name may mean, whatever its capitals and accents. Look \
     here before adding someone or an organization, so that nobody is there twice."
}

fn find_names(input: FindNamesInput, context: &Context<'_>) -> Result<FoundNames, Problem> {
    let book = context.book;
    let typed = fold(&input.text);
    let words = Words::new(&input.text);
    let limit = input.limit.unwrap_or(SHOWN).min(MOST);
    let fits = |id: Id| typed.is_empty() || words.are_in(book.name_key(id));
    // One that begins with what was typed comes before one that has it further on.
    let place = |id: Id| !book.name_key(id).starts_with(&typed);
    let mut found: Vec<Suggestion> = match input.kind {
        NameKind::People => {
            let mut all: Vec<_> = book.people_by_name().filter(|one| fits(one.id)).collect();
            if typed.is_empty() {
                all = latest_first(all, |one| Some(book.last_conversation(one.id)?.on));
            }
            all.sort_by_key(|one| place(one.id));
            all.into_iter()
                .take(limit)
                .map(|one| suggest_person(context, one, &typed))
                .collect()
        }
        NameKind::Organizations => {
            let all = book.organizations_by_name();
            let mut all: Vec<_> = all.filter(|one| fits(one.id)).collect();
            all.sort_by_key(|one| place(one.id));
            all.into_iter()
                .take(limit)
                .map(|one| suggest_organization(context, one, &typed))
                .collect()
        }
    };
    found.sort_by_key(|one| !one.same);
    Ok(FoundNames {
        same: found.iter().any(|one| one.same),
        found,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shown(text: &str, words: &str) -> String {
        let parts = mark(text, &Words::new(words));
        let parts = parts.iter().map(|part| {
            if part.hit {
                format!("[{}]", part.text)
            } else {
                part.text.clone()
            }
        });
        parts.collect()
    }

    #[test]
    fn the_words_found_are_marked() {
        assert_eq!(
            shown("His budget, budgets", "budget"),
            "His [budget], [budget]s"
        );
        assert_eq!(shown("Le Café de Zoé", "cafe zo"), "Le [Café] de [Zo]é");
        assert_eq!(shown("a rebudget", "budget"), "a rebudget");
        assert_eq!(shown("Straße", "strasse"), "Straße");
    }

    #[test]
    fn a_long_text_is_cut_around_the_first_word() {
        let long = format!("{}the budget {}", "before ".repeat(40), "after ".repeat(40));
        let text = shown(&long, "budget");
        assert!(
            text.starts_with("…before") && text.ends_with("after…"),
            "{text}"
        );
        assert!(text.contains("the [budget] after"));
        assert!(text.chars().count() <= AROUND + 4);
        // Cutting never falls inside a letter.
        shown(&"é".repeat(500), "e");
        shown(&"é ".repeat(500), "e");
    }

    #[test]
    fn a_word_is_found_where_one_begins() {
        let found = |text, word| Words::new(word).are_in(text);
        assert!(found("a rebudget budget", "budget"));
        assert!(found("l'old mill", "old"));
        assert!(found("éa-a-a", "a-a"));
        assert!(!found("mill", "ill"));
    }
}
