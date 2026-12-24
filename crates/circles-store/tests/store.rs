//! What is written is read back the same, whoever wrote it, and nothing is lost on the way.
#[path = "../../circles-core/tests/common/mod.rs"]
mod common;

use std::path::PathBuf;

use circles_core::{Book, Change, Date, Id, Person, Record};
use circles_store::{Entry, Once, Store, StoreError, copy_file};
use common::{Desk, now, seeds, today};
use proptest::prelude::*;
use tempfile::TempDir;

struct Kept {
    // Before the folder it is in.
    store: Store,
    book: Book,
    path: PathBuf,
    _folder: TempDir,
}

fn new() -> Kept {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("circles.db");
    let (store, book) = Store::open(&path).unwrap();
    Kept {
        store,
        book,
        path,
        _folder: folder,
    }
}

fn entry(did: &str) -> Entry {
    Entry {
        at: now(),
        operation: "add_person".into(),
        did: did.into(),
        agent: None,
        reason: None,
        once: None,
    }
}

impl Kept {
    fn write(&mut self, changes: &[Change]) -> Result<u64, StoreError> {
        self.store
            .commit(&mut self.book, changes, None, |_, _| entry("Wrote it."))
    }

    fn check(&self) {
        assert_eq!(self.store.check(&self.book).unwrap().problems, [""; 0]);
    }

    /// The file as another run of the program finds it.
    fn again(&self) -> Book {
        Store::open(&self.path).unwrap().1
    }
}

fn person(id: Id, name: &str) -> Person {
    Person::new(id, name, today())
}

fn renamed(book: &Book, id: Id, name: &str) -> Change {
    let before = book.person(id).unwrap().clone();
    let after = Person {
        name: name.into(),
        ..before.clone()
    };
    Change::replace(before, after)
}

/// Every record of an address book, as if each were new.
fn all_new(desk: &Desk) -> Vec<Change> {
    fn new<'a, T: Record + 'a>(all: impl Iterator<Item = &'a T>) -> Vec<Change> {
        all.cloned().map(Change::new).collect()
    }
    let book = &desk.book;
    [
        new(book.circles()),
        new(book.agents()),
        new(book.organizations()),
        new(book.people()),
        new(book.threads()),
        new(book.events()),
        new(book.conversations()),
        new(book.promises()),
    ]
    .concat()
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 24, ..ProptestConfig::default() })]

    #[test]
    fn what_is_written_is_read_back_the_same(seeds in seeds(), days in -20i32..20) {
        let mut kept = new();
        let changes = all_new(&seeds.desk());
        prop_assume!(!changes.is_empty());
        kept.write(&changes).unwrap();
        let moved: Vec<_> = kept
            .book
            .promises()
            .map(|promise| {
                let mut after = promise.clone();
                after.due = after.due.map(|due: Date| due.shifted(days));
                Change::replace(promise.clone(), after)
            })
            .filter(|change| !change.changes_nothing())
            .collect();
        if !moved.is_empty() {
            kept.write(&moved).unwrap();
        }
        kept.check();
        prop_assert_eq!(kept.again(), kept.book.clone());
    }
}

/// Enough of them for several threads to read.
#[test]
fn many_records_are_read_back_whole_and_in_their_order() {
    let mut kept = new();
    let people = (1..=9_001).map(|id| Change::new(person(id, &format!("Person {id}"))));
    kept.write(&people.collect::<Vec<_>>()).unwrap();
    assert_eq!(kept.again(), kept.book);
}

#[test]
fn a_number_is_never_given_twice() {
    let mut kept = new();
    kept.write(&[Change::new(person(7, "Lea Petit"))]).unwrap();
    let gone = Change::remove(kept.book.person(7).unwrap().clone());
    kept.write(&[gone]).unwrap();
    assert_eq!(kept.book.version, 2);
    assert_eq!(kept.again().last_id(), 7);
    kept.check();
}

#[test]
fn a_change_that_does_not_fit_writes_nothing() {
    let mut kept = new();
    kept.write(&[Change::new(person(1, "Lea Petit"))]).unwrap();
    let before = kept.book.clone();
    let fits = Change::new(person(2, "Tom Weiss"));
    let twice = Change::new(person(1, "Nora Blum"));
    assert!(matches!(
        kept.write(&[fits, twice]),
        Err(StoreError::Broken(_))
    ));
    assert_eq!(kept.book, before);
    assert_eq!(kept.again(), before);
}

#[test]
fn only_a_change_to_the_same_record_makes_a_write_stale() {
    let mut kept = new();
    kept.write(&[
        Change::new(person(1, "Lea Petit")),
        Change::new(person(2, "Tom Weiss")),
    ])
    .unwrap();
    let edit = renamed(&kept.book, 2, "Tom Weiss-Roy");
    kept.write(&[edit]).unwrap();
    let based_on_one = |kept: &mut Kept, id, name| {
        let change = renamed(&kept.book, id, name);
        kept.store
            .commit(&mut kept.book, &[change], Some(1), |_, _| entry("Renamed."))
    };
    assert_eq!(based_on_one(&mut kept, 1, "Lea Petit-Roy").unwrap(), 3);
    match based_on_one(&mut kept, 2, "Tom Roy") {
        Err(StoreError::Stale(ids)) => assert_eq!(ids, [2]),
        other => panic!("{other:?}"),
    }
    kept.check();
}

#[test]
fn the_history_of_a_record_says_who_and_what() {
    let mut kept = new();
    kept.write(&[Change::new(person(1, "Lea Petit"))]).unwrap();
    kept.write(&[Change::new(person(2, "Tom Weiss"))]).unwrap();
    let edit = renamed(&kept.book, 1, "Lea Roy");
    let by_agent = Entry {
        agent: Some(9),
        reason: Some("She married.".into()),
        ..entry("Renamed Lea.")
    };
    kept.store
        .commit(&mut kept.book, std::slice::from_ref(&edit), None, |_, _| {
            by_agent.clone()
        })
        .unwrap();

    let history = kept.store.history(1).unwrap();
    assert_eq!(history.len(), 2);
    assert_eq!(history[0].entry.agent, None);
    assert_eq!(history[1].entry, by_agent);
    assert_eq!(history[1].changes, [edit]);

    // What a client that saw the first version missed takes it to the last one.
    let missed = kept.store.after(1, 10).unwrap().unwrap();
    assert_eq!(
        missed.iter().map(|one| one.version).collect::<Vec<_>>(),
        [2, 3]
    );
    let mut book = Book::default();
    book.apply(&[Change::new(person(1, "Lea Petit"))]).unwrap();
    for one in &missed {
        book.apply(&one.changes).unwrap();
    }
    assert!(book.people().eq(kept.book.people()));
    assert_eq!(
        kept.store.after(1, 1).unwrap(),
        None,
        "too many to catch up on"
    );
}

#[test]
fn a_write_sent_twice_is_found_by_its_key() {
    let mut kept = new();
    let once = Once {
        key: "morning".into(),
        request: "add_person {}".into(),
        answer: "{}".into(),
    };
    let mut entry = entry("Added Lea.");
    entry.once = Some(once.clone());
    entry.agent = Some(4);
    kept.store
        .commit(
            &mut kept.book,
            &[Change::new(person(1, "Lea"))],
            None,
            |_, _| entry,
        )
        .unwrap();
    assert_eq!(kept.store.once(Some(4), "morning").unwrap(), Some(once));
    assert_eq!(kept.store.once(None, "morning").unwrap(), None);
}

#[test]
fn a_key_opens_until_it_is_dropped() {
    let kept = new();
    kept.store.keep_key(3, "hash").unwrap();
    assert_eq!(kept.store.agent_of("hash").unwrap(), Some(3));
    kept.store.drop_key(3).unwrap();
    assert_eq!(kept.store.agent_of("hash").unwrap(), None);
}

#[test]
fn a_copy_holds_what_was_committed() {
    let mut kept = new();
    let lea = Person {
        last_entry: Some(4),
        ..person(1, "Lea Petit")
    };
    kept.write(&[Change::new(lea)]).unwrap();
    let copy = kept.path.with_file_name("copy.db");
    copy_file(&kept.path, &copy).unwrap();
    assert_eq!(Store::open(&copy).unwrap().1, kept.book);
}

#[test]
fn a_check_finds_a_record_that_was_changed_behind_its_back() {
    let mut kept = new();
    kept.write(&[Change::new(person(1, "Lea Petit"))]).unwrap();
    let other = rusqlite::Connection::open(&kept.path).unwrap();
    other
        .execute("UPDATE records SET data = replace(data, 'Lea', 'Eva')", [])
        .unwrap();
    let problems = kept.store.check(&kept.book).unwrap().problems;
    assert_eq!(
        problems,
        [
            "Record 1 is not what the changes say.",
            "The address book in memory is not what the file says."
        ]
    );
}
