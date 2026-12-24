//! `circles serve`, as the desktop shell and the agents meet it.

mod common;

use std::io::{BufRead, BufReader, Write};
use std::net::TcpStream;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::time::{Duration, Instant};

use circles_api::client::answers;
use common::{Circles, Said, wait};
use serde_json::json;

fn mode(path: &Path) -> u32 {
    std::fs::metadata(path).unwrap().permissions().mode() & 0o777
}

#[test]
fn it_says_its_version() {
    let said = Circles::new().run(&["--version"]);
    let version = format!("circles {}\n", env!("CARGO_PKG_VERSION"));
    assert_eq!((said.code, said.out), (0, version));
}

#[test]
fn it_makes_its_folder_and_says_where_it_is_to_its_owner_alone() {
    let circles = Circles::new();
    let serving = circles.serve();
    let address = &serving.address;
    assert_eq!(mode(&circles.data()), 0o700);
    for name in ["server.json", "circles.lock", "circles.db"] {
        assert_eq!(mode(&circles.file(name)) & 0o077, 0, "{name}");
    }
    assert_eq!(address.url, format!("http://127.0.0.1:{}", address.port));
    assert_eq!(address.version, env!("CARGO_PKG_VERSION"));
    assert!(answers(&address.url));
    assert_eq!(serving.get("/v1/health")["pid"], address.pid);
    assert_eq!(serving.get("/v1/snapshot")["now"], "2026-12-22T14:30");
}

#[test]
fn a_second_server_says_who_has_the_address_book_and_stops() {
    let circles = Circles::new();
    let serving = circles.serve();
    let Said { code, err, .. } = circles.run(&["serve"]);
    assert_eq!(code, 3, "{err}");
    assert!(err.contains(&serving.address.pid.to_string()), "{err}");
    assert!(!err.contains(&serving.address.token), "{err}");
    assert!(answers(&serving.address.url), "the first one goes on");
}

#[test]
fn it_stops_when_asked_and_the_next_one_has_what_was_written() {
    let circles = Circles::new();
    let mut serving = circles.serve();
    let made = serving.send("POST", "/v1/people", &json!({ "name": "Lea Petit" }));

    // Someone follows, and someone else has a connection open.
    let (host, url) = (&serving.address.url[7..], &serving.address);
    let mut stream = TcpStream::connect(host).unwrap();
    let at = serving.get("/v1/snapshot")["at"].clone();
    let at = at.as_str().unwrap();
    write!(
        stream,
        "GET /v1/stream?after={at} HTTP/1.1\r\nhost: circles\r\nauthorization: Bearer {}\r\n\r\n",
        url.token
    )
    .unwrap();
    let mut lines = BufReader::new(stream).lines();
    assert_eq!(lines.next().unwrap().unwrap(), "HTTP/1.1 200 OK");
    let _idle = TcpStream::connect(host).unwrap();

    let start = Instant::now();
    serving.ask_to_stop();
    assert!(serving.child.wait().unwrap().success());
    assert!(start.elapsed() < Duration::from_secs(5));
    assert!(!circles.file("server.json").exists());

    let again = circles.serve();
    assert_ne!(again.address.token, serving.address.token);
    let path = format!("/v1/people/{}", made["record"]);
    assert_eq!(again.get(&path)["name"], "Lea Petit");
}

#[test]
fn what_a_killed_server_left_stands_in_nobodys_way() {
    let circles = Circles::new();
    let killed = circles.serve();
    let first = killed.address.clone();
    drop(killed);
    assert!(circles.file("server.json").exists());
    let serving = circles.serve();
    assert_ne!(serving.address, first);
}

#[test]
fn the_folder_is_the_one_asked_for_then_the_one_of_the_environment() {
    let circles = Circles::new();
    let home = circles.data();
    std::fs::create_dir(&home).unwrap();
    let start = |set: &dyn Fn(&mut std::process::Command), wanted: &str| {
        let mut command = circles.command(&["serve"]);
        command.env("HOME", &home).env_remove("XDG_DATA_HOME");
        set(&mut command);
        let mut child = command.stdout(std::process::Stdio::null()).spawn().unwrap();
        wait(|| home.join(wanted).join("server.json").exists().then_some(()));
        child.kill().unwrap();
        child.wait().unwrap();
    };
    start(
        &|command| {
            command.arg("--data-dir").arg(home.join("asked"));
        },
        "asked",
    );
    start(
        &|command| {
            command.env("CIRCLES_DATA_DIR", home.join("named"));
        },
        "named",
    );
    start(
        &|command| {
            command
                .env("CIRCLES_DATA_DIR", "")
                .env("XDG_DATA_HOME", home.join("xdg"));
        },
        "xdg/circles",
    );
    start(
        &|command| {
            command
                .env("CIRCLES_DATA_DIR", "")
                .env("XDG_DATA_HOME", "beside");
        },
        ".local/share/circles",
    );
}

#[test]
fn what_it_cannot_do_is_explained_on_the_standard_error() {
    let circles = Circles::new();
    let mut command = circles.command(&["serve"]);
    let said: Said = command.env("CIRCLES_NOW", "noon").output().unwrap().into();
    assert_eq!((said.code, said.out.as_str()), (2, ""));
    assert!(said.err.contains("CIRCLES_NOW"), "{}", said.err);

    std::fs::create_dir(circles.data()).unwrap();
    std::fs::write(
        circles.file("circles.db"),
        "this is no address book, whatever its name",
    )
    .unwrap();
    let said = circles.run(&["serve"]);
    assert_eq!(said.code, 1, "{}", said.err);
    assert!(!said.err.is_empty() && !circles.file("server.json").exists());
}
