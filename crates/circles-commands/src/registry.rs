//! Every operation once. The routes and the tools are made from this list, and a test holds it
//! against `docs/parity.json`.

use std::sync::LazyLock;

use circles_ops::{Context, Definition, Plan, Problem};
use serde_json::Value;

use crate::envelope::{Envelope, WriteResult};

/// How an operation is run.
#[derive(Clone, Copy)]
pub enum Run {
    Read(fn(Value, &Context<'_>) -> Result<Value, Problem>),
    Write(fn(Value, &Context<'_>) -> Result<Plan, Problem>),
}

#[derive(Clone, Copy)]
pub struct Operation {
    pub definition: Definition,
    pub run: Run,
}

impl Operation {
    pub fn name(&self) -> &'static str {
        self.definition.name
    }

    pub fn writes(&self) -> bool {
        self.definition.kind.writes()
    }

    /// Whether an agent may call it, and so whether it is an MCP tool.
    pub fn is_for_agents(&self) -> bool {
        self.definition.kind.is_for_agents()
    }

    /// The schema of what it takes, the envelope of a write included.
    pub fn input_schema(&self) -> Value {
        let mut schema = (self.definition.input)().to_value();
        if self.writes() {
            let envelope = schemars::schema_for!(Envelope).to_value();
            let own = schema
                .as_object_mut()
                .expect("an input is an object")
                .entry("properties")
                .or_insert_with(|| Value::Object(serde_json::Map::new()));
            if let (Some(own), Some(fields)) =
                (own.as_object_mut(), envelope["properties"].as_object())
            {
                own.extend(fields.clone());
            }
        }
        schema
    }

    /// The schema of what it answers.
    pub fn output_schema(&self) -> Value {
        let output = self
            .definition
            .output
            .unwrap_or(|| schemars::schema_for!(WriteResult));
        output().to_value()
    }
}

/// Every operation: reads first, then writes.
pub static ALL: LazyLock<Vec<Operation>> = LazyLock::new(|| {
    let reads = circles_ops::reads::ALL.iter().map(|read| Operation {
        definition: read.definition,
        run: Run::Read(read.answer),
    });
    let writes = circles_ops::writes::ALL.iter().map(|write| Operation {
        definition: write.definition,
        run: Run::Write(write.plan),
    });
    reads.chain(writes).collect()
});

pub fn operation(name: &str) -> Option<&'static Operation> {
    ALL.iter().find(|operation| operation.name() == name)
}
