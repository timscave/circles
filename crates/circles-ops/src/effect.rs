//! What a write does to the next contacts, which is what he wants to know after one.

use std::collections::BTreeMap;

use circles_core::{Book, Date, Id, InOrder, Moment};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::Context;
use crate::views::RhythmView;

/// Someone's next contact before and after a write.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct NextContact {
    pub person: Id,
    pub name: String,
    pub before: Option<Date>,
    pub after: Option<Date>,
    /// `21 Jan`, or `no rhythm`.
    pub text: String,
    /// The rhythm it follows after the write, and where that comes from.
    pub rhythm: RhythmView,
}

/// The next contact of each, to compare after the write.
pub fn next_days(book: &Book, people: &[Id], now: Moment) -> BTreeMap<InOrder, Option<Date>> {
    people
        .iter()
        .map(|&id| {
            let person = book.person(id);
            let next = person.and_then(|person| book.standing(person, now).next());
            (InOrder(id), next.map(|next| next.on))
        })
        .collect()
}

/// The next contacts after a write, for the people it concerned that are still there. The context
/// has the address book as the write leaves it.
pub fn next_contacts(
    before: &BTreeMap<InOrder, Option<Date>>,
    after: &Context<'_>,
) -> Vec<NextContact> {
    before
        .iter()
        .filter_map(|(&InOrder(id), &before)| {
            let person = after.book.person(id)?;
            let next = after.book.standing(person, after.now).next();
            let on = next.map(|next| next.on);
            Some(NextContact {
                person: id,
                name: person.name.clone(),
                before,
                after: on,
                text: on.map_or_else(|| "no rhythm".to_owned(), |on| after.day(on)),
                rhythm: after.rhythm_view(person),
            })
        })
        .collect()
}
