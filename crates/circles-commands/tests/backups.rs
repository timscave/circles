//! The copy of each night.

use circles_commands::{Caller, Clock, Commands, Nightly};
use serde_json::json;

fn names(commands: &Commands) -> Vec<String> {
    let copies = commands.backups().copies;
    copies.into_iter().map(|one| one.name).collect()
}

#[test]
fn a_copy_is_made_every_night_and_for_a_night_that_was_missed() {
    let folder = tempfile::tempdir().unwrap();
    let clock = Clock::fixed("2026-12-22T14:30".parse().unwrap());
    let commands = Commands::open(&folder.path().join("circles.db"), clock)
        .unwrap()
        .with_copies(Nightly {
            keep: 2,
            ..Nightly::default()
        });
    commands.start().unwrap();
    let at = |moment: &str| {
        commands.clock().set(moment.parse().unwrap());
        commands.back_up_when_due().unwrap();
        names(&commands)
    };
    assert_eq!(at("2026-12-22T14:30"), [""; 0], "nobody is in it");
    assert_eq!(
        commands.backups().text,
        "Every night, on this PC. None yet."
    );
    commands
        .call("add_person", json!({ "name": "Lea Petit" }), Caller::Owner)
        .unwrap();
    let missed = "circles-2026-12-22-1431.db";
    assert_eq!(at("2026-12-22T14:31"), [missed]);
    assert_eq!(at("2026-12-23T02:59"), [missed], "its night has not come");
    let night = "circles-2026-12-23-0300.db";
    assert_eq!(at("2026-12-23T03:00"), [night, missed]);
    assert_eq!(at("2026-12-23T23:00"), [night, missed]);
    let late = "circles-2026-12-26-0905.db";
    assert_eq!(at("2026-12-26T09:05"), [late, night], "the oldest goes");
    let text = commands.backups().text;
    assert_eq!(text, "Every night, on this PC. Last one today 09:05.");
}

#[test]
fn one_that_cannot_be_made_says_why_and_leaves_nothing_under_its_name() {
    let folder = tempfile::tempdir().unwrap();
    let clock = Clock::fixed("2026-12-22T14:30".parse().unwrap());
    let commands = Commands::open(&folder.path().join("circles.db"), clock).unwrap();
    let place = folder.path().join("backups");
    std::fs::write(&place, "in the way").unwrap();
    commands.back_up().unwrap_err();
    assert!(commands.backups().trouble.is_some());
    std::fs::remove_file(&place).unwrap();
    commands.back_up().unwrap();
    assert_eq!(commands.backups().trouble, None);
    assert_eq!(names(&commands), ["circles-2026-12-22-1430.db"]);
}
