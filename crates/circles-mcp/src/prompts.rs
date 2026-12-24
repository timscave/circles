//! Three things he asks for often, written out for the agent.

use rmcp::model::{Prompt, PromptArgument};
use serde_json::{Map, Value};

struct Written {
    name: &'static str,
    title: &'static str,
    description: &'static str,
    /// The name, what it is, and whether it has to be given.
    asks: &'static [(&'static str, &'static str, bool)],
    text: &'static str,
}

/// What stands in braces is what he gave.
const ALL: &[Written] = &[
    Written {
        name: "prepare-to-meet",
        title: "Prepare to meet someone",
        description: "What to know before seeing someone: the last conversations and what is open.",
        asks: &[("person", "Who", true)],
        text: "I am about to see {person}. Prepare me.

Read get_person. In a few plain sentences: what we last talked about and when, what each of us owes \
the other, what is going on in our threads, and what to ask after. Then one or two things worth \
bringing up. Read a whole conversation with get_conversation only when its line is not enough. Say \
only what is in there.",
    },
    Written {
        name: "record-a-conversation",
        title: "Record a conversation",
        description: "Turns what he tells about a talk into a conversation, with its promises.",
        asks: &[("what", "What happened, in his own words", true)],
        text: "Record this conversation: {what}

Find each person with find_names. Someone who is not there yet is added with what I said of them. \
Then use log_conversation once: a few sentences of what was said in my words, and each promise with \
who owes it and when. Leave out what I did not say, and ask me when you cannot tell who is meant. \
End with what you recorded and when we are next in touch.",
    },
    Written {
        name: "this-week",
        title: "This week",
        description: "Who to see and to contact in the coming days, and what is promised.",
        asks: &[],
        text: "Tell me about my week with people.

Read get_today. Say who I meet and what to bring, then who I should contact and why now, the ones who \
wait longest first, then what I owe somebody soon. Name at most five people to contact and say how \
many more there are. For each, suggest a first line I could write, from what we last talked about.",
    },
];

pub(crate) fn all() -> Vec<Prompt> {
    ALL.iter()
        .map(|one| {
            let asks: Vec<_> = one
                .asks
                .iter()
                .map(|&(name, what, needed)| {
                    PromptArgument::new(name)
                        .with_description(what)
                        .with_required(needed)
                })
                .collect();
            Prompt::new(one.name, Some(one.description), Some(asks)).with_title(one.title)
        })
        .collect()
}

/// The description and the text of a prompt, or what is wrong.
pub(crate) fn find(
    name: &str,
    given: &Map<String, Value>,
) -> Result<(&'static str, String), String> {
    let one = ALL.iter().find(|one| one.name == name);
    let one = one.ok_or_else(|| format!("There is no prompt {name}."))?;
    let mut text = one.text.to_owned();
    for &(name, _, needed) in one.asks {
        let value = given.get(name).and_then(Value::as_str).map(str::trim);
        let value = match value.filter(|value| !value.is_empty()) {
            Some(value) => value,
            None if needed => return Err(format!("Say the {name}.")),
            None => "",
        };
        text = text.replace(&format!("{{{name}}}"), value);
    }
    Ok((one.description, text))
}
