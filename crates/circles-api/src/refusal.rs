//! A refusal on the wire: the [`Problem`] as it is, with a status that says what kind it is.

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use circles_ops::{Code, Problem};

pub(crate) struct Refusal(pub Problem);

pub(crate) fn status(code: Code) -> StatusCode {
    match code {
        Code::Invalid => StatusCode::BAD_REQUEST,
        Code::Unauthorized => StatusCode::UNAUTHORIZED,
        Code::Forbidden => StatusCode::FORBIDDEN,
        Code::NotFound => StatusCode::NOT_FOUND,
        Code::Ambiguous | Code::Exists | Code::Refused | Code::Stale => StatusCode::CONFLICT,
        Code::Internal => StatusCode::INTERNAL_SERVER_ERROR,
    }
}

impl From<Problem> for Refusal {
    fn from(problem: Problem) -> Self {
        Self(problem)
    }
}

impl IntoResponse for Refusal {
    fn into_response(self) -> Response {
        (status(self.0.code), Json(self.0)).into_response()
    }
}
