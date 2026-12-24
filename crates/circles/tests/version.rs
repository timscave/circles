use std::process::Command;

#[test]
fn it_says_its_version() {
    let out = Command::new(env!("CARGO_BIN_EXE_circles"))
        .output()
        .unwrap();
    assert!(out.status.success());
    let said = String::from_utf8(out.stdout).unwrap();
    assert_eq!(said, format!("circles {}\n", env!("CARGO_PKG_VERSION")));
}
