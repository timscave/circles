//! How people and organizations are named in little space.

/// The initials drawn in the ring or in the square: the first letters of the first two words.
pub fn initials(name: &str) -> String {
    name.split_whitespace()
        .filter_map(|word| word.chars().find(|letter| letter.is_alphanumeric()))
        .take(2)
        .flat_map(char::to_uppercase)
        .collect()
}

/// The first word of a name.
pub fn first_name(name: &str) -> &str {
    name.split_whitespace().next().unwrap_or(name)
}

/// `Karim`, `Karim and Samir`, `Nadia, Thomas and Adil`.
pub fn list<T: AsRef<str>>(names: &[T]) -> String {
    match names {
        [] => String::new(),
        [one] => one.as_ref().to_owned(),
        [first @ .., last] => {
            let first: Vec<_> = first.iter().map(AsRef::as_ref).collect();
            format!("{} and {}", first.join(", "), last.as_ref())
        }
    }
}

/// The same when there is no room for all: `Samir, Zineb and 2 more`.
pub fn list_up_to<T: AsRef<str>>(names: &[T], most: usize) -> String {
    if names.len() <= most.max(1) {
        return list(names);
    }
    let shown = most.saturating_sub(1).max(1);
    let first: Vec<_> = names[..shown].iter().map(AsRef::as_ref).collect();
    format!("{} and {} more", first.join(", "), names.len() - shown)
}

/// `Yasmine’s`, `Anas’`.
pub fn possessive(name: &str) -> String {
    if name.ends_with(['s', 'S']) {
        format!("{name}’")
    } else {
        format!("{name}’s")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initials_keep_their_accent() {
        for (name, drawn) in [
            ("Lea Petit", "LP"),
            ("Éva Rossi", "ÉR"),
            ("Paul De Vries", "PD"),
            ("Forge", "F"),
            ("  (Old) Mill ", "OM"),
            ("", ""),
        ] {
            assert_eq!(initials(name), drawn);
        }
    }

    #[test]
    fn a_list_reads_as_a_sentence() {
        assert_eq!(list::<&str>(&[]), "");
        assert_eq!(list(&["Lea"]), "Lea");
        assert_eq!(list(&["Lea", "Paul"]), "Lea and Paul");
        assert_eq!(list(&["Lea", "Paul", "Eva"]), "Lea, Paul and Eva");
        let four = ["Lea", "Paul", "Eva", "Tom"];
        assert_eq!(list_up_to(&four, 3), "Lea, Paul and 2 more");
        assert_eq!(list_up_to(&four, 4), "Lea, Paul, Eva and Tom");
        assert_eq!(list_up_to(&four, 0), "Lea and 3 more");
        assert_eq!(possessive("Lucas"), "Lucas’");
        assert_eq!(possessive("Lea"), "Lea’s");
    }
}
