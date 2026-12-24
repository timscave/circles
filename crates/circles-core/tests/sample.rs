//! The generated address book is sound, of the size it says, and always the same.

use circles_core::Book;
use circles_core::sample::{LARGE, Size, generate};

#[test]
fn it_is_the_same_every_time() {
    let today = "2026-12-22".parse().unwrap();
    assert_eq!(generate(today, LARGE), generate(today, LARGE));
}

#[test]
fn it_is_sound_and_of_its_size() {
    let mut book = Book::default();
    book.apply(&generate("2026-12-22".parse().unwrap(), LARGE))
        .unwrap();
    book.check().unwrap();
    let size = Size {
        days: LARGE.days,
        people: book.people().len(),
        organizations: book.organizations().len(),
        conversations: book.conversations().len(),
        promises: book.promises().len(),
        threads: book.threads().len(),
        events: book.events().len(),
    };
    assert_eq!(size, LARGE);
    let mut names: Vec<_> = book.people().map(|one| &one.name).collect();
    names.sort();
    names.dedup();
    assert_eq!(names.len(), LARGE.people, "nobody has the name of another");
    assert!(book.open_promises().count() > 20);
}
