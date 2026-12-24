//! A generated address book of ten years, to measure on. The same day gives the same one every
//! time, and nobody in it exists.

use crate::{
    Birthday, Change, Channel, Circle, Closed, Colour, Conversation, Date, Ending, Event, EventHow,
    Fact, FactKind, How, Id, Organization, OrganizationKind, Outcome, Owes, Partial, Person, Place,
    Promise, Role, Thread, Time,
};

/// How many of each there are, and in how many days.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Size {
    pub days: u32,
    pub people: usize,
    pub organizations: usize,
    pub conversations: usize,
    pub promises: usize,
    pub threads: usize,
    pub events: usize,
}

/// Ten years of a busy life: what the time budgets are held on.
pub const LARGE: Size = Size {
    days: 3_650,
    people: 2_000,
    organizations: 500,
    conversations: 40_000,
    promises: 6_000,
    threads: 300,
    events: 5_000,
};

/// A first year of use: enough of everything to fill each screen.
pub const SMALL: Size = Size {
    days: 365,
    people: 60,
    organizations: 20,
    conversations: 700,
    promises: 90,
    threads: 12,
    events: 60,
};

const FIRST: [&str; 40] = [
    "Ada", "Bram", "Céline", "Dario", "Elif", "Femke", "Goran", "Hanna", "Idris", "Jonas", "Katya",
    "Loïc", "Mina", "Niels", "Oriane", "Pavel", "Quentin", "Rosa", "Stefan", "Tilda", "Ulla",
    "Viktor", "Wanda", "Ximena", "Yann", "Zoé", "Anselm", "Birgit", "Cosmo", "Delia", "Emil",
    "Flora", "Gaspard", "Heidi", "Ivo", "Janina", "Kilian", "Lotte", "Matteo", "Noor",
];
const LAST: [&str; 50] = [
    "Abel",
    "Brandt",
    "Castel",
    "Dahl",
    "Engel",
    "Fabre",
    "Grün",
    "Holm",
    "Iversen",
    "Jansen",
    "Keller",
    "Lorenz",
    "Marchetti",
    "Novak",
    "Olsen",
    "Pereira",
    "Quist",
    "Ribeiro",
    "Sorel",
    "Thorn",
    "Ulrich",
    "Vasseur",
    "Winter",
    "Xander",
    "Yilmaz",
    "Zeller",
    "Arnaud",
    "Bergström",
    "Colin",
    "Duval",
    "Ebner",
    "Falk",
    "Gauthier",
    "Hartmann",
    "Imhof",
    "Jourdan",
    "Krause",
    "Lindqvist",
    "Moreau",
    "Nyström",
    "Oster",
    "Prévost",
    "Rask",
    "Sandberg",
    "Tessier",
    "Urban",
    "Vogel",
    "Weber",
    "Yong",
    "Zimmer",
];
const KINDS: [&str; 10] = [
    "Mills",
    "Foundry",
    "Studio",
    "Logistics",
    "Press",
    "Institute",
    "Works",
    "Partners",
    "Energy",
    "Labs",
];
const ROLES: [&str; 12] = [
    "Buyer",
    "Head of operations",
    "Engineer",
    "Editor",
    "Director",
    "Recruiter",
    "Analyst",
    "Teacher",
    "Architect",
    "Head of sales",
    "Lawyer",
    "Producer",
];
const CITIES: [&str; 8] = [
    "Lyon", "Bremen", "Porto", "Ghent", "Turin", "Aarhus", "Graz", "Nantes",
];
const SAID: [&str; 16] = [
    "The project moves to spring, and the budget is approved.",
    "Their team grew to nine people.",
    "Back from a month away, and rested.",
    "Asked for a second offer with a smaller first step.",
    "The new office opens in the autumn.",
    "Talked about the talk they gave last week.",
    "Their daughter starts school this year.",
    "Wants to compare notes before the summer.",
    "The contract is signed, and the start is in two weeks.",
    "Looking for someone who knows warehouses.",
    "A short call, all is well.",
    "They are moving to a new system and it is slow.",
    "Lunch near the station. A good hour.",
    "The report is late because of the audit.",
    "Thinks about leaving for something smaller.",
    "Sent an article worth reading twice.",
];
const PROMISED: [&str; 8] = [
    "Send the report",
    "Share the contact",
    "Read the draft",
    "Send the price list",
    "Introduce a colleague",
    "Send the photos",
    "Answer about the date",
    "Review the plan",
];
const PLANNED: [&str; 6] = [
    "Lunch", "Coffee", "Kick-off", "Review", "Workshop", "Catch-up",
];

/// A small generator of numbers (SplitMix64): the same start gives the same ones for ever.
struct Dice(u64);

impl Dice {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut mixed = self.0;
        mixed = (mixed ^ (mixed >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        mixed = (mixed ^ (mixed >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        mixed ^ (mixed >> 31)
    }

    fn below(&mut self, most: usize) -> usize {
        usize::try_from(self.next() % most as u64).unwrap_or(0)
    }

    fn days(&mut self, most: u32) -> i32 {
        i32::try_from(self.next() % u64::from(most)).unwrap_or(0)
    }

    fn one_in(&mut self, many: usize) -> bool {
        self.below(many) == 0
    }

    fn of<T: Copy>(&mut self, all: &[T]) -> T {
        all[self.below(all.len())]
    }
}

struct Maker {
    dice: Dice,
    today: Date,
    days: u32,
    changes: Vec<Change>,
    next: Id,
}

impl Maker {
    fn id(&mut self) -> Id {
        self.next += 1;
        self.next
    }

    /// Someone, with a few people met far more often than the others.
    fn someone(&mut self, people: &[Id]) -> Id {
        let near = if self.dice.one_in(2) {
            people.len() / 20
        } else {
            people.len()
        };
        people[self.dice.below(near.max(1))]
    }

    fn company(&mut self, people: &[Id]) -> Vec<Id> {
        let mut with = vec![self.someone(people)];
        while self.dice.one_in(6) {
            let other = self.someone(people);
            if !with.contains(&other) {
                with.push(other);
            }
        }
        with
    }

    fn past(&mut self) -> Date {
        let days = self.dice.days(self.days);
        self.today.shifted(-days)
    }
}

/// The changes that make it, in an address book with nothing in it.
pub fn generate(today: Date, size: Size) -> Vec<Change> {
    let mut make = Maker {
        dice: Dice(2026),
        today,
        days: size.days,
        changes: Vec::new(),
        next: 0,
    };
    let circles = circles(&mut make);
    let organizations: Vec<Id> = (0..size.organizations)
        .map(|at| organization(&mut make, at))
        .collect();
    let people: Vec<Id> = (0..size.people)
        .map(|at| person(&mut make, at, &circles, &organizations))
        .collect();
    let threads: Vec<Id> = (0..size.threads)
        .map(|at| thread(&mut make, at, &people, &organizations))
        .collect();
    let mut told = Vec::new();
    for _ in 0..size.events {
        told.extend(event(&mut make, &people));
    }
    let mut talks = Vec::new();
    for at in 0..size.conversations {
        talks.push(conversation(&mut make, told.get(at), &people, &threads));
    }
    for _ in 0..size.promises {
        promise(&mut make, &talks);
    }
    make.changes
}

fn circles(make: &mut Maker) -> Vec<Id> {
    let all = [
        ("Clients", Colour::Blue, Some(30)),
        ("Suppliers", Colour::Teal, Some(60)),
        ("Colleagues", Colour::Ochre, Some(90)),
        ("Mentors", Colour::Violet, Some(120)),
        ("Old friends", Colour::Rust, None),
    ];
    let mut circles = Vec::new();
    for (name, colour, every) in all {
        let id = make.id();
        make.changes.push(Change::new(Circle {
            id,
            name: name.to_owned(),
            colour,
            every,
        }));
        circles.push(id);
    }
    circles
}

fn organization(make: &mut Maker, at: usize) -> Id {
    let id = make.id();
    let name = format!(
        "{} {}",
        LAST[at % LAST.len()],
        KINDS[at / LAST.len() % KINDS.len()]
    );
    let mut one = Organization::new(id, name, make.today.shifted(-3_650));
    one.kind = make.dice.of(OrganizationKind::ALL);
    one.city = make.dice.of(&CITIES).to_owned();
    make.changes.push(Change::new(one));
    id
}

fn person(make: &mut Maker, at: usize, circles: &[Id], organizations: &[Id]) -> Id {
    let id = make.id();
    // Each pair once: forty first names and fifty last ones make two thousand.
    let name = format!(
        "{} {}",
        FIRST[at % FIRST.len()],
        LAST[(at / FIRST.len() + at) % LAST.len()]
    );
    let mut one = Person::new(id, name, make.past());
    one.circles = vec![make.dice.of(circles)];
    if make.dice.one_in(4) {
        let other = make.dice.of(circles);
        if other != one.circles[0] {
            one.circles.push(other);
        }
    }
    one.city = make.dice.of(&CITIES).to_owned();
    one.channel = Some(make.dice.of(Channel::ALL));
    let mut from = make.today.year() - 1 - make.dice.days(12);
    let mut until = None;
    for _ in 0..=make.dice.below(3) {
        one.roles.push(Role {
            entry: one.next_entry(),
            title: make.dice.of(&ROLES).to_owned(),
            at: Some(Place::Organization(make.dice.of(organizations))),
            from: Partial::year(from),
            until,
            mark: None,
        });
        until = Partial::year(from);
        from -= 1 + make.dice.days(5);
    }
    for kind in [
        FactKind::KeepInMind,
        FactKind::Interest,
        FactKind::GoodToKnow,
    ] {
        if make.dice.one_in(2) {
            one.facts.push(Fact {
                entry: one.next_entry(),
                kind,
                label: String::new(),
                text: make.dice.of(&SAID).to_owned(),
                mark: None,
            });
        }
    }
    if make.dice.one_in(3) {
        let born = make.today.shifted(-9_000 - 5 * make.dice.days(2_000));
        one.birthday = Birthday::new(born.month().number(), born.day(), Some(born.year()));
    }
    make.changes.push(Change::new(one));
    id
}

fn thread(make: &mut Maker, at: usize, people: &[Id], organizations: &[Id]) -> Id {
    let id = make.id();
    let since = make.past();
    let with = make.company(people);
    let ended = (!at.is_multiple_of(25)).then(|| Ending {
        on: since.shifted(90).min(make.today),
        outcome: make.dice.of(Outcome::ALL),
        line: "A good outcome all in all.".to_owned(),
    });
    let one = Thread {
        id,
        title: format!("{} {}", make.dice.of(&PROMISED), at + 1),
        people: with,
        since,
        about: make.dice.of(&SAID).to_owned(),
        organization: Some(make.dice.of(organizations)),
        every: Some(make.dice.of(&[7, 14, 30])),
        ended,
    };
    make.changes.push(Change::new(one));
    id
}

/// An event, and what its conversation will be when it is over.
fn event(make: &mut Maker, people: &[Id]) -> Option<(Id, Vec<Id>, Date)> {
    let id = make.id();
    let with = make.company(people);
    // The last ones are ahead.
    let on = make.past().shifted(40);
    let hour = 8 + u8::try_from(make.dice.below(11)).unwrap_or(0);
    let missed = on < make.today && make.dice.one_in(20);
    make.changes.push(Change::new(Event {
        id,
        what: make.dice.of(&PLANNED).to_owned(),
        people: with.clone(),
        how: make.dice.of(EventHow::ALL),
        on,
        at: Time::new(hour, 30 * u8::from(make.dice.one_in(2))),
        thread: None,
        missed,
        mark: None,
    }));
    (on < make.today && !missed).then_some((id, with, on))
}

fn conversation(
    make: &mut Maker,
    told: Option<&(Id, Vec<Id>, Date)>,
    people: &[Id],
    threads: &[Id],
) -> (Id, Vec<Id>, Date) {
    let id = make.id();
    let (event, with, on) = match told {
        Some((event, with, on)) => (Some(*event), with.clone(), *on),
        None => (None, make.company(people), make.past()),
    };
    let mut said = make.dice.of(&SAID).to_owned();
    if make.dice.one_in(2) {
        said = format!("{said} {}", make.dice.of(&SAID));
    }
    make.changes.push(Change::new(Conversation {
        id,
        people: with.clone(),
        how: make.dice.of(How::ALL),
        on,
        said,
        thread: make.dice.one_in(12).then(|| make.dice.of(threads)),
        event,
        mark: None,
    }));
    (id, with, on)
}

fn promise(make: &mut Maker, talks: &[(Id, Vec<Id>, Date)]) {
    let id = make.id();
    let (talk, with, on) = &talks[make.dice.below(talks.len())];
    let old = make.today.since(*on) > 60;
    let closed = (old || make.dice.one_in(2)).then(|| Closed {
        on: on.shifted(make.dice.days(20)).min(make.today),
        kept: !make.dice.one_in(8),
        conversation: None,
    });
    make.changes.push(Change::new(Promise {
        id,
        what: format!("{} {id}", make.dice.of(&PROMISED)),
        owes: make.dice.of(Owes::ALL),
        people: vec![with[0]],
        made_on: *on,
        due: make
            .dice
            .one_in(3)
            .then(|| on.shifted(7 + make.dice.days(30))),
        thread: None,
        conversation: Some(*talk),
        closed,
        mark: None,
    }));
}
