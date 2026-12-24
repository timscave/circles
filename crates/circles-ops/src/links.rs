//! Where a channel or an address leads when he opens it. Opening is the system's: nothing is sent.

use circles_core::Channel;

pub(crate) fn channel_name(channel: Channel) -> &'static str {
    match channel {
        Channel::Email => "Email",
        Channel::Phone => "Phone",
        Channel::Whatsapp => "WhatsApp",
        Channel::Linkedin => "LinkedIn",
        Channel::Telegram => "Telegram",
        Channel::Signal => "Signal",
    }
}

/// What a number holds beside spaces, dots and brackets.
fn number(text: &str) -> Option<String> {
    let digits: String = text.chars().filter(char::is_ascii_digit).collect();
    (digits.len() >= 5).then(|| {
        if text.trim_start().starts_with('+') {
            format!("+{digits}")
        } else {
            digits
        }
    })
}

/// The link behind "Open Email", when the address makes one.
pub(crate) fn channel(channel: Channel, address: &str, linkedin: &str) -> Option<String> {
    let address = address.trim();
    match channel {
        Channel::Email => (address.contains('@') && !address.contains(char::is_whitespace))
            .then(|| format!("mailto:{address}")),
        Channel::Phone => Some(format!("tel:{}", number(address)?)),
        Channel::Whatsapp => Some(format!(
            "https://wa.me/{}",
            number(address)?.trim_start_matches('+')
        )),
        Channel::Telegram => {
            let name = address.trim_start_matches('@');
            let name = name
                .trim_start_matches("https://")
                .trim_start_matches("t.me/");
            is_plain(name).then(|| format!("https://t.me/{name}"))
        }
        Channel::Signal => Some(format!("https://signal.me/#p/{}", number(address)?)),
        Channel::Linkedin => profile(if linkedin.is_empty() {
            address
        } else {
            linkedin
        }),
    }
}

/// A LinkedIn page from what he typed: `in/lea-petit`, `company/old-mill` or a whole address.
pub(crate) fn profile(text: &str) -> Option<String> {
    let text = text.split(['?', '#']).next().unwrap_or(text);
    let text = text.trim().trim_matches('/');
    let path = match text.split_once("linkedin.com/") {
        Some((_, path)) => path,
        None if text.contains("://") => return None,
        None => text,
    };
    if !path.split('/').all(is_plain) {
        return None;
    }
    Some(if path.contains('/') {
        format!("https://www.linkedin.com/{path}")
    } else {
        format!("https://www.linkedin.com/in/{path}")
    })
}

/// A website from what he typed: `oldmill.example`.
pub(crate) fn website(text: &str) -> Option<String> {
    let text = text.trim();
    let bare = text
        .strip_prefix("https://")
        .or_else(|| text.strip_prefix("http://"))
        .unwrap_or(text);
    let host = bare.split('/').next().unwrap_or("");
    let sound = host.contains('.') && !bare.contains(char::is_whitespace) && !host.contains('@');
    sound.then(|| {
        if bare.len() < text.len() {
            text.to_owned()
        } else {
            format!("https://{text}")
        }
    })
}

/// Letters, digits and the few marks a name in an address has.
fn is_plain(text: &str) -> bool {
    !text.is_empty()
        && text
            .chars()
            .all(|one| one.is_alphanumeric() || "-_.%".contains(one))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_channel_opens_where_it_should() {
        let link = |on, address| channel(on, address, "");
        let cases = [
            (
                Channel::Email,
                "lea@example.com",
                Some("mailto:lea@example.com"),
            ),
            (Channel::Email, "ask her brother", None),
            (Channel::Phone, "+1 555 010 (00)", Some("tel:+155501000")),
            (
                Channel::Whatsapp,
                "+1 555 010 00",
                Some("https://wa.me/155501000"),
            ),
            (
                Channel::Telegram,
                "@lea_petit",
                Some("https://t.me/lea_petit"),
            ),
            (Channel::Telegram, "", None),
            (
                Channel::Linkedin,
                "in/lea-petit",
                Some("https://www.linkedin.com/in/lea-petit"),
            ),
            (Channel::Phone, "none", None),
        ];
        for (on, address, expected) in cases {
            assert_eq!(link(on, address).as_deref(), expected, "{address}");
        }
    }

    #[test]
    fn only_a_web_address_becomes_a_link() {
        assert_eq!(
            website("oldmill.example").as_deref(),
            Some("https://oldmill.example")
        );
        assert_eq!(
            website("http://oldmill.example/bread").as_deref(),
            Some("http://oldmill.example/bread")
        );
        for text in ["", "none", "javascript:alert(1)", "lea@mill.example"] {
            assert_eq!(website(text), None, "{text}");
        }
        assert_eq!(
            profile("https://www.linkedin.com/company/old-mill/?x=1").as_deref(),
            Some("https://www.linkedin.com/company/old-mill")
        );
        assert_eq!(profile("https://elsewhere.example/in/lea"), None);
        assert_eq!(profile("java script:x"), None);
    }
}
