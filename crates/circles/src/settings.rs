//! `circles.toml`: what the owner of the machine may set. Without the file, everything is as usual.

use circles_commands::Nightly;
use circles_ops::Problem;
use serde::Deserialize;

use crate::place::Place;
use crate::stop::failed;

/// What `circles init` writes.
pub(crate) const USUAL: &str = "\
# The settings of the Circles server. It reads them when it starts.

[server]
# The port on this computer. 0 is any that is free.
port = 0

[backups]
# When the copy of each night is made, and how many copies stay.
at = \"03:00\"
keep = 30
";

#[derive(Debug, Default, Deserialize)]
#[serde(deny_unknown_fields, default)]
struct Written {
    server: Server,
    backups: Backups,
}

#[derive(Debug, Default, Deserialize)]
#[serde(deny_unknown_fields, default)]
struct Server {
    port: u16,
}

#[derive(Debug, Default, Deserialize)]
#[serde(deny_unknown_fields, default)]
struct Backups {
    at: Option<String>,
    keep: Option<usize>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Settings {
    pub(crate) port: u16,
    pub(crate) nightly: Nightly,
}

fn parse(text: &str) -> Result<Settings, String> {
    let written: Written = toml::from_str(text).map_err(|error| error.to_string())?;
    let mut nightly = Nightly::default();
    if let Some(at) = written.backups.at {
        nightly.at = at
            .parse()
            .map_err(|_| format!("at: {at} is not a time like 03:00."))?;
    }
    if let Some(keep) = written.backups.keep {
        nightly.keep = keep.max(1);
    }
    Ok(Settings {
        port: written.server.port,
        nightly,
    })
}

pub(crate) fn read(place: &Place) -> Result<Settings, Problem> {
    let path = place.settings();
    if !path.exists() {
        return Ok(Settings::default());
    }
    let text = std::fs::read_to_string(&path)
        .map_err(|error| failed(format!("{} cannot be read", path.display()), error))?;
    parse(&text).map_err(|error| {
        let (path, error) = (path.display(), error.trim());
        Problem::invalid(format!("{path} cannot be used. {error}"))
            .next("Correct it, or delete it to have the usual settings.")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_file_it_makes_has_the_usual_settings() {
        assert_eq!(parse(USUAL).unwrap(), Settings::default());
        assert_eq!(parse("").unwrap(), Settings::default());
    }

    #[test]
    fn each_can_be_set_alone_and_a_mistake_is_named() {
        let set = parse("[backups]\nat = \"04:30\"").unwrap();
        assert_eq!(set.nightly.at.to_string(), "04:30");
        assert_eq!(set.nightly.keep, Nightly::default().keep);
        assert!(
            parse("[backups]\nat = \"noon\"")
                .unwrap_err()
                .contains("noon")
        );
        assert!(parse("[server]\nprot = 1").unwrap_err().contains("prot"));
    }
}
