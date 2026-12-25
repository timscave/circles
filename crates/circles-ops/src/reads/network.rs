use std::cmp::Reverse;
use std::collections::{HashMap, HashSet};

use circles_core::{Common, Id, InOrder, Tie, Weight, forces, names as words};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::define_read;
use crate::names;
use crate::views::{OrganizationRef, PersonRef};
use crate::{Context, Problem, Ref};

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetNetworkInput {
    /// The organizations are shown too. Two people who only share one are then each linked to it, and
    /// not to each other.
    #[serde(default)]
    pub organizations: bool,
}

/// Everyone, and who is linked to whom.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct NetworkView {
    /// Everyone, in the order he added them, those with no link too.
    pub people: Vec<NetworkPerson>,
    /// The organizations somebody has or had a role at, or studied at.
    pub organizations: Vec<OrganizationRef>,
    /// Between two people: the number of each.
    pub links: Ties,
    /// Between a person and an organization, in this order, whether the organizations are shown or
    /// not. `plain` is a role they have now, and `faint` one that ended or a study.
    pub places: Ties,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct NetworkPerson {
    pub id: Id,
    pub name: String,
    pub initials: String,
    pub circles: Vec<Id>,
}

/// Links by how much the records say of them. Ten years have many thousand, so each is two numbers.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct Ties {
    pub strong: Vec<(Id, Id)>,
    pub plain: Vec<(Id, Id)>,
    pub faint: Vec<(Id, Id)>,
}

impl Ties {
    fn of(links: impl Iterator<Item = ((Id, Id), Weight)>) -> Self {
        let mut ties = Self::default();
        for (link, weight) in links {
            let same = match weight {
                Weight::Strong => &mut ties.strong,
                Weight::Plain => &mut ties.plain,
                Weight::Faint => &mut ties.faint,
            };
            same.push(link);
        }
        ties
    }
}

define_read! {
    GET_NETWORK = get_network(GetNetworkInput) -> NetworkView, "/network",
    "The network",
    "Who among his people is linked to whom. Two people are linked when a conversation or an event \
     had both, when they share a thread or an organization, or when one is named in how he met the \
     other. `strong` is together three times or more, `faint` is a shared thread or organization \
     alone. `list_links` says why, for one person."
}

fn get_network(input: GetNetworkInput, context: &Context<'_>) -> Result<NetworkView, Problem> {
    let book = context.book;
    let places = Ties::of(book.people().flat_map(|one| {
        let links = one.organization_links().into_iter();
        links.map(|(organization, weight)| ((one.id, organization), weight))
    }));
    let all = places.plain.iter().chain(&places.faint);
    let named: HashSet<Id> = all.map(|&(_, organization)| organization).collect();
    let links = book.network(context.now, !input.organizations).into_iter();
    Ok(NetworkView {
        people: book
            .people()
            .map(|one| NetworkPerson {
                id: one.id,
                name: one.name.clone(),
                initials: words::initials(&one.name),
                circles: one.circles.clone(),
            })
            .collect(),
        organizations: book
            .organizations()
            .filter(|one| named.contains(&one.id))
            .filter_map(|one| context.organization_ref(one.id))
            .collect(),
        links: Ties::of(
            links.map(|((InOrder(one), InOrder(other)), weight)| ((one, other), weight)),
        ),
        places,
    })
}

/// How much each one holds the network together.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ForceList {
    /// Everyone who is linked, whoever has the most links first.
    pub people: Vec<ForceView>,
    /// The same for the organizations. None when they are not shown.
    pub organizations: Vec<ForceView>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct ForceView {
    pub id: Id,
    /// How many they are linked to.
    pub links: u32,
    /// How few steps they are from everyone else: 100 is whoever is nearest to all.
    pub reach: u8,
    /// How often they stand on the shortest way between two others: 100 is whoever does so most.
    pub bridge: u8,
}

define_read! {
    LIST_FORCES = list_forces(GetNetworkInput) -> ForceList, "/network/forces",
    "The force of each in the network",
    "How much each of his people holds the network together: how many they are linked to, how near \
     they are to everyone (`reach`) and how often they are the way from one to another (`bridge`). \
     Someone with few links and a large bridge joins people who would not meet without them."
}

fn list_forces(input: GetNetworkInput, context: &Context<'_>) -> Result<ForceList, Problem> {
    let book = context.book;
    let people = book.people().map(|one| one.id);
    let mut all: Vec<Id> = people.collect();
    let count = all.len();
    if input.organizations {
        all.extend(book.organizations().map(|one| one.id));
    }
    #[expect(
        clippy::cast_possible_truncation,
        reason = "a book has far fewer records"
    )]
    let place: HashMap<Id, u32> = (all.iter().enumerate())
        .map(|(at, &id)| (id, at as u32))
        .collect();
    let mut links: Vec<_> = book
        .network(context.now, !input.organizations)
        .into_iter()
        .map(|((InOrder(one), InOrder(other)), _)| (place[&one], place[&other]))
        .collect();
    if input.organizations {
        links.extend(book.people().flat_map(|one| {
            let places = one.organization_links().into_iter();
            places.map(|(organization, _)| (place[&one.id], place[&organization]))
        }));
    }
    let forces = forces(all.len(), &links);
    let views = |from: usize, to: usize| {
        let each = all[from..to].iter().zip(&forces[from..to]);
        let linked = each.filter(|(_, force)| force.links > 0);
        let mut views: Vec<_> = linked
            .map(|(&id, &force)| ForceView {
                id,
                links: force.links,
                reach: force.reach,
                bridge: force.bridge,
            })
            .collect();
        views.sort_by_key(|one| Reverse(one.links));
        views
    };
    Ok(ForceList {
        people: views(0, count),
        organizations: views(count, all.len()),
    })
}

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ListLinksInput {
    /// By id or name.
    pub person: Ref,
    /// The organizations are shown too, after the people. Two people who only share one are then not
    /// linked to each other.
    #[serde(default)]
    pub organizations: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct LinkList {
    /// The strongest first, and the organizations at the end.
    pub links: Vec<LinkedTo>,
}

/// Whom or what someone is linked to: a person or an organization.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct LinkedTo {
    pub person: Option<PersonRef>,
    pub organization: Option<OrganizationRef>,
    pub weight: Weight,
    /// `Together 5 times, last on 10 Dec · both in The spring concert`.
    pub why: String,
}

define_read! {
    LIST_LINKS = list_links(ListLinksInput) -> LinkList, "/people/{person}/links",
    "Who someone is linked to",
    "The people someone is linked to, and why: the times they were together with him, how he met \
     them, the threads and the organizations they share."
}

fn list_links(input: ListLinksInput, context: &Context<'_>) -> Result<LinkList, Problem> {
    let book = context.book;
    let person = names::person(book, &input.person)?;
    let mut linked: Vec<_> = book
        .links_of(person, context.now)
        .into_iter()
        .filter_map(|(InOrder(other), common)| {
            let weight = common.weight(!input.organizations)?;
            Some((book.person(other)?, common, weight))
        })
        .collect();
    linked.sort_by_cached_key(|(other, common, weight)| {
        let strongest = Reverse((*weight, common.times, common.last));
        (strongest, book.name_key(other.id).to_owned())
    });
    let mut links: Vec<_> = linked
        .into_iter()
        .map(|(other, common, weight)| LinkedTo {
            person: Some(context.person_ref(other)),
            organization: None,
            weight,
            why: context.why_linked(&common, !input.organizations),
        })
        .collect();
    if input.organizations {
        let mut places = person.organization_links();
        places.sort_by_key(|&(_, weight)| Reverse(weight));
        links.extend(places.into_iter().map(|(id, weight)| LinkedTo {
            person: None,
            organization: context.organization_ref(id),
            weight,
            why: match (person.role_now(id), person.tie_before(id)) {
                (Some(role), _) if role.title.is_empty() => "Here now".to_owned(),
                (Some(role), _) => role.title.clone(),
                (None, Some(Tie::Study(_))) => "Studied here".to_owned(),
                (None, _) => "Used to be here".to_owned(),
            },
        }));
    }
    Ok(LinkList { links })
}

impl Context<'_> {
    /// Why two people are linked, the strongest reason first.
    fn why_linked(&self, common: &Common, with_organizations: bool) -> String {
        let mut reasons = Vec::new();
        if let Some(last) = common.last {
            let day = self.day(last);
            reasons.push(match common.times {
                1 => format!("Together once, on {day}"),
                2 => format!("Together twice, last on {day}"),
                times => format!("Together {times} times, last on {day}"),
            });
        }
        for one in common.met.iter().filter_map(|&id| self.book.person(id)) {
            let name = words::first_name(&one.name);
            reasons.push(format!("How you met {name}: “{}”", one.how_met));
        }
        let mut threads: Vec<_> = common
            .threads
            .iter()
            .filter_map(|&id| self.book.thread(id))
            .collect();
        threads.sort_by_key(|one| Reverse((one.is_open(), one.since, InOrder(one.id))));
        reasons.extend(both("in", threads.iter().map(|one| one.title.as_str())));
        if with_organizations {
            let shared = common.organizations.iter();
            let shared = shared.filter_map(|&id| self.book.organization(id));
            reasons.extend(both("at", shared.map(|one| one.name.as_str())));
        }
        for reason in reasons.iter_mut().skip(1) {
            // They all begin with a letter of the English alphabet.
            reason[..1].make_ascii_lowercase();
        }
        reasons.join(" · ")
    }
}

/// `Both in The spring concert and 1 more`.
fn both<'a>(how: &str, mut names: impl Iterator<Item = &'a str>) -> Option<String> {
    let first = names.next()?;
    let more = names.count();
    Some(match more {
        0 => format!("Both {how} {first}"),
        _ => format!("Both {how} {first} and {more} more"),
    })
}
