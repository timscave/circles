//! What a write does to the next contacts, which is what he wants to know after one.

use std::collections::BTreeMap;

use circles_core::{Book, Date, Id, Moment, format};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

/// Someone's next contact before and after a write.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct NextContact {
    pub person: Id,
    pub name: String,
    pub before: Option<Date>,
    pub after: Option<Date>,
    /// `21 Jan`, or `no rhythm`.
    pub text: String,
}

/// The next contact of each, to compare after the write.
pub fn next_days(book: &Book, people: &[Id], now: Moment) -> BTreeMap<Id, Option<Date>> {
    people
        .iter()
        .map(|&id| {
            let person = book.person(id);
            let next = person.and_then(|person| book.standing(person, now).next());
            (id, next.map(|next| next.on))
        })
        .collect()
}

/// The next contacts after a write, for the people it concerned that are still there.
pub fn next_contacts(
    before: &BTreeMap<Id, Option<Date>>,
    book: &Book,
    now: Moment,
) -> Vec<NextContact> {
    before
        .iter()
        .filter_map(|(&id, &before)| {
            let person = book.person(id)?;
            let after = book.standing(person, now).next().map(|next| next.on);
            Some(NextContact {
                person: id,
                name: person.name.clone(),
                before,
                after,
                text: after.map_or_else(
                    || "no rhythm".to_owned(),
                    |after| format::day(after, now.date),
                ),
            })
        })
        .collect()
}
