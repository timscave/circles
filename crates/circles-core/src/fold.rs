//! How texts are compared when a person types a name: without case and without accents.

use unicode_normalization::UnicodeNormalization;
use unicode_normalization::char::is_combining_mark;

/// The text in lower case, without accents and with single spaces: `  Forêt  Verte` is
/// `foret verte`.
pub fn fold(text: &str) -> String {
    let mut folded = String::with_capacity(text.len());
    if text.is_ascii() {
        // Most of what is said: no accent to take off.
        for word in text.split_ascii_whitespace() {
            if !folded.is_empty() {
                folded.push(' ');
            }
            folded.extend(
                word.bytes()
                    .map(|byte| char::from(byte.to_ascii_lowercase())),
            );
        }
        return folded;
    }
    let letters = text
        .chars()
        .flat_map(char::to_lowercase)
        .nfkd()
        .filter(|&letter| !is_combining_mark(letter))
        .flat_map(char::to_lowercase);
    let mut space = false;
    for letter in letters {
        if letter.is_whitespace() {
            space = !folded.is_empty();
            continue;
        }
        if std::mem::take(&mut space) {
            folded.push(' ');
        }
        folded.push(if letter == '’' { '\'' } else { letter });
    }
    folded
}

/// What a folded text is made of, in little room: which letters its words begin with, and which pairs
/// of letters are beside each other. A search passes over most texts by it without reading them.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Letters {
    /// A bit for each letter and digit without an accent, and one for all others.
    first: u64,
    /// Several pairs share a bit.
    pairs: u64,
}

impl Letters {
    pub fn of(text: &str) -> Self {
        let mut all = Self::default();
        let mut inside = false;
        let mut first = |letter: Option<u32>, is_in_word: bool| {
            if is_in_word && !inside {
                all.first |= 1 << letter.unwrap_or(63);
            }
            inside = is_in_word;
        };
        if text.is_ascii() {
            // Most of what is said, and the page reads all of it when it opens.
            for &byte in text.as_bytes() {
                let letter = char::from(byte).to_digit(36);
                first(letter, letter.is_some());
            }
        } else {
            for letter in text.chars() {
                first(letter.to_digit(36), letter.is_alphanumeric());
            }
        }
        for &pair in text.as_bytes().array_windows() {
            let mixed = u32::from(u16::from_le_bytes(pair)).wrapping_mul(0x9e37_79b1);
            all.pairs |= 1 << (mixed >> 26);
        }
        all
    }

    /// What two texts are made of together.
    #[must_use]
    pub fn and(self, others: Self) -> Self {
        Self {
            first: self.first | others.first,
            pairs: self.pairs | others.pairs,
        }
    }

    /// Whether words made of these others may begin words of this text. When not, they do not.
    pub fn hold(self, others: Self) -> bool {
        self.first & others.first == others.first && self.pairs & others.pairs == others.pairs
    }

    /// Whether [`Self::hold`] is certain of this word: it is one letter.
    pub fn tell(word: &str) -> bool {
        word.len() == 1 && word.as_bytes()[0].is_ascii_alphanumeric()
    }
}

#[cfg(test)]
mod tests {
    use super::{Letters, fold};

    #[test]
    fn case_accents_and_spaces_do_not_count() {
        assert_eq!(fold("  Forêt\u{a0} VERTE "), "foret verte");
        assert_eq!(fold("Zoé Lemaître"), "zoe lemaitre");
        assert_eq!(fold("Last year’s"), "last year's");
        assert_eq!(fold(" "), "");
    }

    proptest::proptest! {
        #[test]
        fn a_folded_text_stays_as_it_is(text in "\\PC{0,40}") {
            let folded = fold(&text);
            proptest::prop_assert_eq!(fold(&folded), folded);
        }

        #[test]
        fn a_text_holds_the_beginning_of_each_word(
            before in "(\\PC{0,9}[ ,'’·-])?",
            word in "[a-zéß0-9'-]{1,6}",
            after in "\\PC{0,9}",
        ) {
            let text = Letters::of(&format!("{before}{word}{after}"));
            proptest::prop_assert!(text.hold(Letters::of(&word)));
        }

        #[test]
        fn one_letter_is_told_for_certain(text in "[a-cß· '-]{0,12}", letter in "[a-c]") {
            let begins = text
                .split(|one: char| !one.is_alphanumeric())
                .any(|word| word.starts_with(&letter));
            proptest::prop_assert!(Letters::tell(&letter));
            proptest::prop_assert_eq!(Letters::of(&text).hold(Letters::of(&letter)), begins);
        }

        #[test]
        fn capitals_do_not_count(text in "[a-zA-Zéèçàôï ’-]{0,40}") {
            proptest::prop_assert_eq!(fold(&text.to_uppercase()), fold(&text.to_lowercase()));
        }
    }
}
