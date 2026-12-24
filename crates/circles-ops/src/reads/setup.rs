use circles_core::{Access, Agent, Circle, Colour, Id, format};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::define_read;
use crate::{Context, Nothing, Problem};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct CircleList {
    pub circles: Vec<CircleView>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct CircleView {
    pub id: Id,
    pub name: String,
    pub colour: Colour,
    /// Contact every so many days, or nothing for no rhythm.
    pub every: Option<u16>,
    /// `every 30 days`, `no rhythm`.
    pub rhythm: String,
    /// `30 days`, `no rhythm`, in the sidebar.
    pub short: String,
    pub people: usize,
}

define_read! {
    LIST_CIRCLES = list_circles(Nothing) -> CircleList, "/circles",
    "Circles",
    "His circles, each with its rhythm and how many people it has."
}

fn circle_view(context: &Context<'_>, one: &Circle) -> CircleView {
    CircleView {
        id: one.id,
        name: one.name.clone(),
        colour: one.colour,
        every: one.every,
        rhythm: format::rhythm(one.every),
        short: match one.every {
            Some(days) => format::count(usize::from(days), "day", "days"),
            None => "no rhythm".to_owned(),
        },
        people: context.book.circle_people(one.id).count(),
    }
}

fn list_circles(_: Nothing, context: &Context<'_>) -> Result<CircleList, Problem> {
    let circles = context.book.circles();
    Ok(CircleList {
        circles: circles.map(|one| circle_view(context, one)).collect(),
    })
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct AgentList {
    pub agents: Vec<AgentView>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct AgentView {
    pub id: Id,
    pub name: String,
    pub may: Access,
    /// `Reads and records`, `Reads only`.
    pub may_text: String,
    pub paused: bool,
    pub records: usize,
    /// `last record today 14:10 · 126 records`, `no record yet`.
    pub line: String,
}

define_read! {
    LIST_AGENTS = list_agents(Nothing) -> AgentList, "/agents",
    "Agents",
    "The programs that read and record for him: what each may do and its last record."
}

fn agent_view(context: &Context<'_>, one: &Agent) -> AgentView {
    let (records, last) = context.book.recorded_by(one.id);
    AgentView {
        id: one.id,
        name: one.name.clone(),
        may: one.may,
        may_text: match one.may {
            Access::ReadAndRecord => "Reads and records",
            Access::ReadOnly => "Reads only",
        }
        .to_owned(),
        paused: one.paused,
        records,
        line: match last {
            Some(at) => format!(
                "last record {} · {}",
                format::moment(at, context.today()),
                format::count(records, "record", "records")
            ),
            None => "no record yet".to_owned(),
        },
    }
}

fn list_agents(_: Nothing, context: &Context<'_>) -> Result<AgentList, Problem> {
    let agents = context.book.agents().filter(|one| !one.removed);
    Ok(AgentList {
        agents: agents.map(|one| agent_view(context, one)).collect(),
    })
}
