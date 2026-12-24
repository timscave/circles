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

#[cfg(test)]
mod tests {
    use super::fold;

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
        fn capitals_do_not_count(text in "[a-zA-Zéèçàôï ’-]{0,40}") {
            proptest::prop_assert_eq!(fold(&text.to_uppercase()), fold(&text.to_lowercase()));
        }
    }
}
