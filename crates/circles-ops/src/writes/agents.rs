use circles_core::{Access, Agent, Id, fold};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::{define_write, named, nothing_to_do};
use crate::draft::Draft;
use crate::names;
use crate::{Code, Context, Plan, Problem};

#[derive(Clone, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct AddAgentInput {
    /// What it records carries this name.
    pub name: String,
    pub may: Access,
}

define_write! {
    ADD_AGENT = add_agent(AddAgentInput), Post "/agents", Edit,
    "Add an agent",
    "Lets a program read, or read and record, with a key of its own. The key is in the result once \
     and is never shown again."
}

fn add_agent(input: AddAgentInput, context: &Context<'_>) -> Result<Plan, Problem> {
    let name = named(&input.name, "The name")?;
    let folded = fold(&name);
    let mut agents = context.book.agents();
    if agents.any(|one| !one.removed && fold(&one.name) == folded) {
        return Err(Problem::new(
            Code::Exists,
            format!("There is an agent called {name} already."),
        ));
    }
    let mut draft = Draft::new(context);
    let did = format!("Added the agent {name}.");
    let agent = Agent {
        id: draft.id(),
        name,
        may: input.may,
        added_on: context.today(),
        paused: false,
        removed: false,
    };
    let id = draft.add(agent);
    Ok(draft.plan(did, id))
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct AgentInput {
    pub agent: Id,
}

define_write! {
    PAUSE_AGENT = pause_agent(AgentInput), Post "/agents/{agent}/pause", Edit,
    "Pause an agent",
    "Refuses an agent's key until it is resumed."
}

define_write! {
    RESUME_AGENT = resume_agent(AgentInput), Post "/agents/{agent}/resume", Edit,
    "Resume an agent",
    "Lets a paused agent in again, with the same key."
}

define_write! {
    REMOVE_AGENT = remove_agent(AgentInput), Delete "/agents/{agent}", Remove,
    "Remove an agent",
    "Takes an agent's key away for good. What it recorded stays, with its name."
}

fn present<'a>(context: &Context<'a>, id: Id) -> Result<&'a Agent, Problem> {
    let agent = names::agent(context.book, id)?;
    if agent.removed {
        return Err(Problem::not_found(format!("{} was removed.", agent.name)));
    }
    Ok(agent)
}

fn change(
    input: AgentInput,
    context: &Context<'_>,
    word: &str,
    edit: impl FnOnce(&mut Agent),
) -> Result<Plan, Problem> {
    let before = present(context, input.agent)?;
    let mut agent = before.clone();
    edit(&mut agent);
    if agent == *before {
        return Err(nothing_to_do("Nothing to change."));
    }
    let did = format!("{word} {}.", agent.name);
    let mut draft = Draft::new(context);
    let id = draft.add(agent);
    Ok(draft.plan(did, id))
}

fn pause_agent(input: AgentInput, context: &Context<'_>) -> Result<Plan, Problem> {
    change(input, context, "Paused", |agent| agent.paused = true)
}

fn resume_agent(input: AgentInput, context: &Context<'_>) -> Result<Plan, Problem> {
    change(input, context, "Resumed", |agent| agent.paused = false)
}

fn remove_agent(input: AgentInput, context: &Context<'_>) -> Result<Plan, Problem> {
    change(input, context, "Removed", |agent| agent.removed = true)
}
