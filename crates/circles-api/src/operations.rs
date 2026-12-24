//! One route for each operation of the registry, and for each of the owner's own.

use axum::body::Body;
use axum::extract::{Extension, RawPathParams, RawQuery, State as Extract};
use axum::http::header::{CONTENT_DISPOSITION, CONTENT_TYPE};
use axum::response::{IntoResponse, Response};
use axum::routing::{MethodRouter, delete, get, patch, post, put};
use circles_commands::admin::{self, Admin};
use circles_commands::{Caller, Commands, Operation};
use circles_ops::{Code, Method, Problem};
use futures_util::StreamExt;
use serde_json::Value;

use crate::State;
use crate::input::Fields;
use crate::refusal::Refusal;

pub(crate) fn json(value: &impl serde::Serialize) -> Result<Response, Problem> {
    let body = serde_json::to_vec(value)
        .map_err(|error| Problem::new(Code::Internal, error.to_string()))?;
    Ok(([(CONTENT_TYPE, "application/json")], Body::from(body)).into_response())
}

/// The longest body an operation takes.
const LONGEST: usize = 2 * 1024 * 1024;

/// How much of a longer one is read and thrown away, so that who sends it gets the refusal: a
/// connection closed on a client that still writes tells it nothing.
const THROWN_AWAY: usize = 32 * 1024 * 1024;

async fn whole(body: Body) -> Result<Vec<u8>, Problem> {
    let mut parts = body.into_data_stream();
    let (mut read, mut length) = (Vec::new(), 0);
    while let Some(part) = parts.next().await {
        let part =
            part.map_err(|error| Problem::invalid(format!("The body cannot be read: {error}.")))?;
        length += part.len();
        if length <= LONGEST {
            read.extend_from_slice(&part);
        } else if length > THROWN_AWAY {
            break;
        }
    }
    if length > LONGEST {
        return Err(Problem::invalid("The body is longer than 2 MB."));
    }
    Ok(read)
}

/// A route that reads its input by the schema and answers with what `run` does.
fn made(
    method: Method,
    schema: &Value,
    run: impl Fn(Value, &Commands, Caller) -> Result<Value, Problem> + Copy + Send + Sync + 'static,
) -> MethodRouter<State> {
    let fields = Fields::of(schema);
    let answer = async move |Extract(state): Extract<State>,
                             Extension(caller): Extension<Caller>,
                             path: RawPathParams,
                             RawQuery(query): RawQuery,
                             body: Body|
                -> Result<Response, Refusal> {
        let body = whole(body).await?;
        let query: Vec<(String, String)> =
            serde_html_form::from_str(query.as_deref().unwrap_or_default())
                .map_err(|error| Problem::invalid(format!("The query cannot be read: {error}.")))?;
        let path = path
            .iter()
            .map(|(name, value)| (name.to_owned(), value.to_owned()));
        let input = fields.read(&body, query.into_iter().chain(path))?;
        Ok(state
            .run(move |commands| json(&run(input, commands, caller)?))
            .await?)
    };
    match method {
        Method::Get => get(answer),
        Method::Post => post(answer),
        Method::Put => put(answer),
        Method::Patch => patch(answer),
        Method::Delete => delete(answer),
    }
}

pub(crate) fn route(operation: &'static Operation) -> MethodRouter<State> {
    let run = |input, commands: &Commands, caller| commands.call(operation.name(), input, caller);
    made(operation.definition.method, &operation.input_schema(), run)
}

/// `auth::check` has made sure that the owner asks.
pub(crate) fn admin_route(operation: &'static Admin) -> MethodRouter<State> {
    let definition = operation.definition;
    let schema = (definition.input)().to_value();
    made(definition.method, &schema, |input, commands, _| {
        (operation.run)(input, commands)
    })
}

/// `GET /v1/admin/export`: a file to keep.
pub(crate) async fn export(Extract(state): Extract<State>) -> Result<Response, Refusal> {
    let content = state.run(admin::export).await?;
    let name = format!("circles-{}.json", state.commands.clock().now().date);
    let headers = [
        (CONTENT_TYPE, "application/json".to_owned()),
        (
            CONTENT_DISPOSITION,
            format!("attachment; filename=\"{name}\""),
        ),
    ];
    Ok((headers, content).into_response())
}
