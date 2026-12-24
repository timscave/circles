//! The list of operations holds together: names, routes and schemas.
use std::collections::HashSet;

use circles_ops::{Definition, Kind, Method, reads, writes};

fn all() -> Vec<Definition> {
    let reads = reads::ALL.iter().map(|read| read.definition);
    reads
        .chain(writes::ALL.iter().map(|write| write.definition))
        .collect()
}

#[test]
fn every_name_and_every_route_is_there_once() {
    let mut names = HashSet::new();
    let mut routes = HashSet::new();
    for one in all() {
        assert!(names.insert(one.name), "{} is there twice", one.name);
        // The name of a part does not tell two routes apart.
        let shape: Vec<_> = one
            .path
            .split('/')
            .map(|part| if part.starts_with('{') { "{}" } else { part })
            .collect();
        assert!(
            routes.insert((one.method.word(), shape)),
            "{} {} is there twice",
            one.method.word(),
            one.path
        );
    }
}

#[test]
fn a_part_of_a_path_is_a_field_that_is_asked_for() {
    for one in all() {
        let schema = (one.input)();
        let schema = schema.as_value();
        for part in one.path.split('/').filter(|part| part.starts_with('{')) {
            let field = part.trim_matches(['{', '}']);
            let required = schema["required"].as_array();
            assert!(
                required.is_some_and(|all| all.iter().any(|one| one == field)),
                "{} does not ask for {field}",
                one.name
            );
        }
    }
}

#[test]
fn a_read_gets_and_says_what_it_answers() {
    for one in all() {
        assert_eq!(
            one.method == Method::Get,
            one.kind == Kind::Read,
            "{}",
            one.name
        );
        assert_eq!(one.output.is_some(), one.kind == Kind::Read, "{}", one.name);
        assert!(one.description.ends_with(['.', '`']), "{}", one.name);
        assert!(!one.description.contains("  "), "{}", one.name);
        assert!(!one.title.ends_with('.') && !one.title.is_empty());
    }
}
