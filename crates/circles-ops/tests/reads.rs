//! What the address book answers.
mod common;

use circles_ops::Code;
use common::{Desk, desk};
use serde_json::{Value, json};

/// Three people, an organization, a thread, promises and conversations.
fn full() -> Desk {
    let mut desk = desk();
    desk.now = "2026-11-20T10:00".parse().unwrap();
    desk.tell(
        "add_person",
        json!({ "name": "Léa Petit", "circles": ["Clients"], "role": "Buyer",
                "organization": "Northwind Mills", "how_met": "Through Tom Weiss.",
                "channel": "email", "address": "lea@example.com" }),
    );
    desk.client("Tom Weiss");
    desk.tell(
        "add_person",
        json!({ "name": "Nora Blum", "circles": ["Personal"] }),
    );
    desk.tell(
        "start_thread",
        json!({ "title": "Spring supply", "with": ["Léa Petit", "Tom Weiss"],
                "organization": "Northwind Mills" }),
    );
    desk.tell(
        "log_conversation",
        json!({ "with": ["Léa Petit"], "how": "call", "said": "The mill reopens in spring.",
                "thread": "Spring supply",
                "promises": [{ "what": "Send the price list", "owes": "you", "due": "2026-12-01" },
                             { "what": "The new samples", "owes": "them" }] }),
    );
    desk.now = "2026-12-22T14:30".parse().unwrap();
    desk
}

fn names(lines: &Value) -> Vec<&str> {
    let lines = lines.as_array().unwrap();
    lines
        .iter()
        .map(|one| one["name"].as_str().unwrap())
        .collect()
}

#[test]
fn today_says_who_and_what_to_bring_up() {
    let mut desk = full();
    desk.tell(
        "add_event",
        json!({ "what": "Lunch", "with": ["Nora Blum"], "on": "2026-12-22", "at": "18:00" }),
    );
    let whenever =
        json!({ "what": "The name of the school", "owes": "you", "with": ["Léa Petit"] });
    desk.tell("add_promise", whenever);
    let today = desk.ask("get_today", json!({}));
    assert_eq!(today["day"], "Tue 22 Dec 2026");
    assert_eq!(names(&today["to_contact"]), ["Léa Petit", "Tom Weiss"]);
    let lea = &today["to_contact"][0];
    assert_eq!(lea["next"]["delay"], "2 days late");
    // What he owes with no date is brought up; the promises with one have their own list.
    assert_eq!(lea["promises"].as_array().unwrap().len(), 1);
    assert_eq!(lea["promises"][0]["what"], "The name of the school");
    assert_eq!(today["to_meet"][0]["event"]["what"], "Lunch");
    assert_eq!(names(&today["to_meet"][0]["people"]), ["Nora Blum"]);
}

#[test]
fn who_he_met_today_is_due_today_until_he_says_how_it_went() {
    let mut desk = full();
    let lunch =
        json!({ "what": "Lunch", "with": ["Tom Weiss"], "on": "2026-12-22", "at": "12:00" });
    desk.tell("add_event", lunch);
    let today = desk.ask("get_today", json!({}));
    assert_eq!(today["to_meet"][0]["event"]["ended"], "Ended 12:30");
    assert_eq!(
        today["to_meet"][0]["people"][0]["ring"],
        json!({ "state": "today", "share": 1.0 })
    );
}

#[test]
fn today_says_whom_he_promised_where_several_people_come() {
    let mut desk = full();
    let whenever =
        json!({ "what": "Send the name of the school", "owes": "you", "with": ["Léa Petit"] });
    desk.tell("add_promise", whenever);
    let line = |today: &Value, list: &str| today[list][0]["promises"][0]["line"].clone();
    let today = desk.ask("get_today", json!({}));
    assert_eq!(
        line(&today, "to_contact"),
        "You promised: send the name of the school"
    );
    let lunch = json!({ "what": "Lunch", "with": ["Léa Petit", "Nora Blum"], "on": "2026-12-22" });
    desk.tell("add_event", lunch);
    let today = desk.ask("get_today", json!({}));
    assert_eq!(
        line(&today, "to_meet"),
        "You promised Léa: send the name of the school"
    );
}

#[test]
fn a_card_holds_what_a_glance_needs() {
    let desk = full();
    let lea = desk.ask("get_person", json!({ "person": "lea petit" }));
    assert_eq!(lea["role"], "Buyer, Northwind Mills");
    assert_eq!(lea["rhythm"]["text"], "Every 30 days");
    assert_eq!(lea["channel"]["link"], "mailto:lea@example.com");
    // Who is named in how they met is a link to them.
    let tom = desk.book.people_named("Tom Weiss").next().unwrap().id;
    let met = lea["how_met_parts"].as_array().unwrap();
    assert!(met.iter().any(|part| part["person"] == tom), "{met:?}");
}

#[test]
fn lists_are_filtered_and_come_in_parts() {
    let desk = full();
    let all = desk.ask("list_people", json!({}));
    assert_eq!(all["total"], 3);
    let clients = desk.ask(
        "list_people",
        json!({ "circle": "Clients", "filter": "lea" }),
    );
    assert_eq!(names(&clients["people"]), ["Léa Petit"]);
    assert_eq!(clients["everyone"], 3);
    let filtered = |filter: &str| {
        let list = desk.ask("list_people", json!({ "filter": filter }));
        names(&list["people"]).join(", ")
    };
    for part in ["buy", "north", "mills lea", "Buyer, Northwind Mills"] {
        assert_eq!(filtered(part), "Léa Petit", "{part}");
    }
    assert_eq!(filtered("lea weiss"), "");
    let second = desk.ask(
        "list_people",
        json!({ "sort": "name", "limit": 1, "offset": 1 }),
    );
    assert_eq!(names(&second["people"]), ["Nora Blum"]);
    assert_eq!(second["total"], 3);
}

#[test]
fn promises_are_on_the_side_that_owes_them() {
    let desk = full();
    let lists = desk.ask("list_promises", json!({}));
    assert_eq!(lists["you_promised"][0]["what"], "Send the price list");
    assert_eq!(lists["you_promised"][0]["late"], true);
    assert_eq!(lists["promised_to_you"][0]["what"], "The new samples");
    assert_eq!(lists["open"], 2);
}

#[test]
fn one_promise_is_the_same_as_in_its_list_open_or_closed() {
    let mut desk = full();
    let open = desk.ask("list_promises", json!({}))["you_promised"][0].clone();
    let it = json!({ "promise": open["id"] });
    assert_eq!(desk.ask("get_promise", it.clone()), open);
    desk.tell("keep_promise", it.clone());
    let kept = desk.ask("list_promises", json!({ "tab": "kept" }))["you_promised"][0].clone();
    assert_eq!(kept["closed"], "kept 22 Dec");
    assert_eq!(desk.ask("get_promise", it), kept);
}

#[test]
fn an_organization_shows_what_was_said_there() {
    let desk = full();
    let one = desk.ask("get_organization", json!({ "organization": "northwind" }));
    assert_eq!(names(&one["here"]), ["Léa Petit"]);
    assert_eq!(one["next_contact"]["on"], "2026-12-20");
}

#[test]
fn an_organization_where_he_knows_nobody_says_why_it_is_here() {
    let mut desk = full();
    let tom = desk.book.people_named("Tom Weiss").next().unwrap().id;
    let note = "Tom Weiss says they look for a miller.";
    desk.tell(
        "add_organization",
        json!({ "name": "Old Mill", "note": note }),
    );
    let one = |desk: &Desk| desk.ask("get_organization", json!({ "organization": "Old Mill" }));
    assert_eq!(
        one(&desk)["why_here"],
        json!([
            { "text": "Tom Weiss", "person": tom },
            { "text": " says they look for a miller." },
        ])
    );
    desk.tell(
        "add_role",
        json!({ "person": tom, "title": "Miller", "organization": "Old Mill" }),
    );
    assert_eq!(one(&desk)["why_here"], json!([]));
    assert_eq!(one(&desk)["keep_in_mind"][0]["text"], note);
}

#[test]
fn search_ignores_accents_and_looks_everywhere() {
    let desk = full();
    let kinds = |text: &str| -> Vec<String> {
        let found = desk.ask("search", json!({ "text": text }));
        let groups = found["groups"].as_array().unwrap().iter();
        groups
            .filter(|group| group["total"] != 0)
            .map(|group| group["kind"].as_str().unwrap().to_owned())
            .collect()
    };
    assert_eq!(kinds("LEA pet"), ["people"]);
    assert_eq!(kinds("price list"), ["promises"]);
    assert_eq!(kinds("mill reopens"), ["conversations"]);
    assert!(kinds("spring").contains(&"threads".to_owned()));
    assert!(kinds("nothing like it").is_empty());
}

#[test]
fn a_name_is_found_as_it_is_typed() {
    let desk = full();
    let found = desk.ask("find_names", json!({ "kind": "people", "text": "le" }));
    assert_eq!(names(&found["found"]), ["Léa Petit"]);
    assert_eq!(found["same"], false);
    let found = desk.ask(
        "find_names",
        json!({ "kind": "people", "text": "lea petit" }),
    );
    assert_eq!(found["same"], true);
}

#[test]
fn a_thread_tells_its_story() {
    let desk = full();
    let one = desk.ask("get_thread", json!({ "thread": "spring" }));
    assert_eq!(one["open_promises"], 2);
    assert_eq!(names(&one["people"]), ["Léa Petit", "Tom Weiss"]);
}

#[test]
fn a_week_says_where_its_events_stand() {
    let mut desk = full();
    for at in [Some("17:00"), Some("17:30"), None] {
        let event =
            json!({ "what": "Tasting", "with": ["Tom Weiss"], "on": "2026-12-24", "at": at });
        desk.tell("add_event", event);
    }
    let week = desk.ask("get_calendar", json!({ "view": "week" }));
    let slots = week["days"][3]["slots"].as_array().unwrap();
    assert_eq!(slots.len(), 2);
    assert_eq!(slots[0]["top"], 0.75);
    assert_eq!(
        (&slots[1]["lane"], &slots[1]["lanes"]),
        (&json!(1), &json!(2))
    );
    let two_weeks = desk.ask("get_calendar", json!({}));
    assert_eq!(two_weeks["days"][3]["slots"], json!([]));
}

#[test]
fn what_is_not_there_is_said_with_a_code() {
    let desk = full();
    for (read, input, code) in [
        ("get_person", json!({ "person": 999 }), Code::NotFound),
        ("get_person", json!({}), Code::Invalid),
        ("get_event", json!({ "event": 999 }), Code::NotFound),
        ("get_promise", json!({ "promise": 999 }), Code::NotFound),
        ("list_people", json!({ "circle": "Nobody" }), Code::NotFound),
    ] {
        assert_eq!(desk.try_ask(read, input).unwrap_err().code, code, "{read}");
    }
}

/// Who someone is linked to, with the weight and the reasons.
fn links(desk: &Desk, person: &str, organizations: bool) -> Vec<(String, String, String)> {
    let input = json!({ "person": person, "organizations": organizations });
    let answer = desk.ask("list_links", input);
    let links = answer["links"].as_array().unwrap().iter();
    let text = |value: &Value| value.as_str().unwrap().to_owned();
    links
        .map(|one| {
            let other = if one["person"].is_null() {
                &one["organization"]
            } else {
                &one["person"]
            };
            (
                text(&other["name"]),
                text(&one["weight"]),
                text(&one["why"]),
            )
        })
        .collect()
}

fn link(name: &str, weight: &str, why: &str) -> (String, String, String) {
    (name.to_owned(), weight.to_owned(), why.to_owned())
}

#[test]
fn a_link_says_why() {
    let mut desk = full();
    let met = "How you met Léa: “Through Tom Weiss.” · both in Spring supply";
    assert_eq!(
        links(&desk, "Tom Weiss", false),
        [link("Léa Petit", "plain", met)]
    );
    assert_eq!(links(&desk, "Nora Blum", false), []);

    let role =
        json!({ "person": "Nora Blum", "title": "Buyer", "organization": "Northwind Mills" });
    desk.tell("add_role", role);
    desk.tell(
        "start_thread",
        json!({ "title": "The fair", "with": ["Tom Weiss", "Léa Petit"] }),
    );
    for on in ["2026-10-02", "2026-11-14", "2026-12-10"] {
        let talk = json!({ "with": ["Léa Petit", "Tom Weiss"], "how": "in_person", "on": on });
        desk.tell("log_conversation", talk);
    }
    let often = "Together 3 times, last on 10 Dec · how you met Léa: “Through Tom Weiss.” · \
                 both in The fair and 1 more";
    let at = "Both at Northwind Mills";
    let people = [
        link("Tom Weiss", "strong", often),
        link("Nora Blum", "faint", at),
    ];
    assert_eq!(links(&desk, "Léa Petit", false), people);
    let with_organizations = [
        link("Tom Weiss", "strong", often),
        link("Northwind Mills", "plain", "Buyer"),
    ];
    assert_eq!(links(&desk, "Léa Petit", true), with_organizations);
}

#[test]
fn the_network_has_everyone_and_every_link() {
    let mut desk = full();
    let network = desk.ask("get_network", json!({}));
    let id = |name: &str| {
        let people = network["people"].as_array().unwrap();
        assert_eq!(people.len(), 3);
        let one = people.iter().find(|one| one["name"] == name).unwrap();
        one["id"].as_i64().unwrap()
    };
    assert_eq!(names(&network["organizations"]), ["Northwind Mills"]);
    let (lea, tom) = (id("Léa Petit"), id("Tom Weiss"));
    let pair = [lea.min(tom), lea.max(tom)];
    let links = json!({ "strong": [], "plain": [pair], "faint": [] });
    assert_eq!(network["links"], links);
    let mill = &network["organizations"][0]["id"];
    let places = json!({ "strong": [], "plain": [[lea, mill]], "faint": [] });
    assert_eq!(network["places"], places);

    // Two who only share an organization are linked to each other, or each to it.
    let role =
        json!({ "person": "Nora Blum", "title": "Buyer", "organization": "Northwind Mills" });
    desk.tell("add_role", role);
    let count = |organizations: bool| {
        let network = desk.ask("get_network", json!({ "organizations": organizations }));
        let count = |of: &str, weight: &str| network[of][weight].as_array().unwrap().len();
        (count("links", "faint"), count("places", "plain"))
    };
    assert_eq!((count(false), count(true)), ((1, 2), (0, 2)));
}

#[test]
fn the_force_of_each_is_how_much_they_hold_together() {
    let mut desk = full();
    let role = json!({ "person": "Tom Weiss", "title": "Buyer", "organization": "Old Mill" });
    desk.tell("add_role", role);
    let talk = json!({ "with": ["Nora Blum", "Tom Weiss"], "how": "call", "on": "2026-12-01" });
    desk.tell("log_conversation", talk);
    let forces = |organizations: bool| {
        let forces = desk.ask("list_forces", json!({ "organizations": organizations }));
        let of = |what: &str| {
            let each = forces[what].as_array().unwrap().iter();
            let each = each.map(|one| [&one["links"], &one["reach"], &one["bridge"]]);
            each.map(|one| one.map(|part| part.as_i64().unwrap()))
                .collect::<Vec<_>>()
        };
        (of("people"), of("organizations"))
    };
    // Tom stands between Léa and Nora.
    let (people, organizations) = forces(false);
    assert_eq!(people, [[2, 100, 100], [1, 75, 0], [1, 75, 0]]);
    assert_eq!(organizations, [[0; 3]; 0]);
    let (people, organizations) = forces(true);
    assert_eq!(people[0], [3, 100, 100]);
    assert_eq!(organizations.len(), 2);
}
