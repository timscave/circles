use circles_core::{Id, Owes, Promise};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::{Page, define_read};
use crate::names;
use crate::views::PromiseView;
use crate::{Context, Problem, Ref};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum PromiseTab {
    #[default]
    Open,
    /// Kept or let go, the latest first.
    Kept,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ListPromisesInput {
    #[serde(default)]
    pub tab: PromiseTab,
    /// Only the ones he owes (`you`) or is owed (`them`).
    #[serde(default)]
    pub owes: Option<Owes>,
    /// Only the ones with this person.
    #[serde(default)]
    pub person: Option<Ref>,
    /// The page holds for each side.
    #[serde(flatten)]
    pub page: Page,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct PromiseLists {
    pub open: usize,
    pub kept: usize,
    pub you_promised_total: usize,
    pub you_promised: Vec<PromiseView>,
    pub promised_to_you_total: usize,
    pub promised_to_you: Vec<PromiseView>,
}

define_read! {
    LIST_PROMISES = list_promises(ListPromisesInput) -> PromiseLists, "/promises",
    "Promises",
    "What he owes and what is owed to him, the soonest first. A promise with no date is due with \
     the next contact. The `kept` tab has the ones that were kept or let go."
}

fn list_promises(input: ListPromisesInput, context: &Context<'_>) -> Result<PromiseLists, Problem> {
    let book = context.book;
    let person = input.person.as_ref();
    let person = person.map(|one| names::person(book, one)).transpose()?;
    let of = |one: &&Promise| person.is_none_or(|person| one.people.contains(&person.id));
    let open = book.open_promises().filter(of).count();
    let kept = book.closed_promises().filter(of).count();
    let all: Vec<_> = match input.tab {
        PromiseTab::Open => book.by_due(book.open_promises().filter(of), context.now),
        PromiseTab::Kept => book
            .closed_promises()
            .filter(of)
            .map(|one| (None, one))
            .collect(),
    };
    let side = |side: Owes| {
        if input.owes.is_some_and(|one| one != side) {
            return (0, Vec::new());
        }
        let these: Vec<_> = all.iter().filter(|(_, one)| one.owes == side).collect();
        let total = these.len();
        let views = input.page.of(these.into_iter());
        let views = views.map(|(due, one)| context.promise_due_on(one, *due));
        (total, views.collect())
    };
    let (you_promised_total, you_promised) = side(Owes::You);
    let (promised_to_you_total, promised_to_you) = side(Owes::Them);
    Ok(PromiseLists {
        open,
        kept,
        you_promised_total,
        you_promised,
        promised_to_you_total,
        promised_to_you,
    })
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetPromiseInput {
    pub promise: Id,
}

define_read! {
    GET_PROMISE = get_promise(GetPromiseInput) -> PromiseView, "/promises/{promise}",
    "One promise",
    "A promise, whether it is open, kept or let go."
}

fn get_promise(input: GetPromiseInput, context: &Context<'_>) -> Result<PromiseView, Problem> {
    let one = names::promise(context.book, input.promise)?;
    Ok(context.promise_view(one))
}
