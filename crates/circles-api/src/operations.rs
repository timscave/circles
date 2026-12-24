//! One route for each operation of the registry.

use axum::body::{Body, Bytes};
use axum::extract::rejection::BytesRejection;
use axum::extract::{Extension, RawPathParams, RawQuery, State as Extract};
use axum::http::header::CONTENT_TYPE;
use axum::response::{IntoResponse, Response};
use axum::routing::{MethodRouter, delete, get, patch, post, put};
use circles_commands::{Caller, Operation};
use circles_ops::{Code, Method, Problem};

use crate::State;
use crate::input::Fields;
use crate::refusal::Refusal;

pub(crate) fn json(value: &impl serde::Serialize) -> Result<Response, Problem> {
    let body = serde_json::to_vec(value)
        .map_err(|error| Problem::new(Code::Internal, error.to_string()))?;
    Ok(([(CONTENT_TYPE, "application/json")], Body::from(body)).into_response())
}

/// A route that reads its input by the schema and answers with what the operation does.
pub(crate) fn route(operation: &'static Operation) -> MethodRouter<State> {
    let fields = Fields::of(&operation.input_schema());
    let answer = async move |Extract(state): Extract<State>,
                             Extension(caller): Extension<Caller>,
                             path: RawPathParams,
                             RawQuery(query): RawQuery,
                             body: Result<Bytes, BytesRejection>|
                -> Result<Response, Refusal> {
        let body =
            body.map_err(|error| Problem::invalid(format!("The body cannot be read: {error}.")))?;
        let query: Vec<(String, String)> =
            serde_html_form::from_str(query.as_deref().unwrap_or_default())
                .map_err(|error| Problem::invalid(format!("The query cannot be read: {error}.")))?;
        let path = path
            .iter()
            .map(|(name, value)| (name.to_owned(), value.to_owned()));
        let input = fields.read(&body, query.into_iter().chain(path))?;
        Ok(state
            .run(move |commands| json(&commands.call(operation.name(), input, caller)?))
            .await?)
    };
    match operation.definition.method {
        Method::Get => get(answer),
        Method::Post => post(answer),
        Method::Put => put(answer),
        Method::Patch => patch(answer),
        Method::Delete => delete(answer),
    }
}
