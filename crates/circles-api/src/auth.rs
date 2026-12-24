//! Who asks. Each launch has a token for the owner, and each agent has a key of its own.

use axum::body::to_bytes;
use axum::extract::{Request, State as Extract};
use axum::http::header::{AUTHORIZATION, CONNECTION};
use axum::http::{HeaderMap, HeaderValue};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use circles_commands::Caller;
use circles_ops::{Code, Problem};
use subtle::ConstantTimeEq;

use crate::State;
use crate::refusal::Refusal;

/// What is read of a request that is refused.
const REFUSED: usize = 64 * 1024;

/// What a client that holds the whole address book asks for, and what looks after the file.
fn is_own(path: &str) -> bool {
    path == "/v1/snapshot" || path == "/v1/stream" || path.starts_with("/v1/admin")
}

/// Refuses a request once its body is read, so that its connection can carry the next one: the
/// server closes one that has a body nobody read, and says so to nobody.
async fn refuse(request: Request, refusal: Problem) -> Response {
    let whole = to_bytes(request.into_body(), REFUSED).await.is_ok();
    let mut response = Refusal(refusal).into_response();
    if !whole {
        let close = HeaderValue::from_static("close");
        response.headers_mut().insert(CONNECTION, close);
    }
    response
}

async fn caller(state: &State, headers: &HeaderMap) -> Result<Caller, Problem> {
    let unknown = |message: &str, next: &str| Problem::new(Code::Unauthorized, message).next(next);
    let token = headers
        .get(AUTHORIZATION)
        .and_then(|value| value.to_str().ok()?.strip_prefix("Bearer "))
        .ok_or_else(|| {
            unknown(
                "This needs a key.",
                "Send it as Authorization: Bearer <key>. The owner makes one in Settings, Agents.",
            )
        })?;
    if bool::from(token.as_bytes().ct_eq(state.token.as_bytes())) {
        return Ok(Caller::Owner);
    }
    let key = token.to_owned();
    let agent = state.run(move |commands| commands.agent_of(&key)).await?;
    agent.map(|agent| Caller::Agent(agent.id)).ok_or_else(|| {
        unknown(
            "This key is not known.",
            "The owner makes another in Settings, Agents.",
        )
    })
}

/// Lets a request under `/v1` in when it has the owner's token or the key of an agent.
pub(crate) async fn check(
    Extract(state): Extract<State>,
    mut request: Request,
    next: Next,
) -> Response {
    let path = request.uri().path();
    if path != "/v1" && !path.starts_with("/v1/") {
        return next.run(request).await;
    }
    let is_own = is_own(path);
    let caller = match caller(&state, request.headers()).await {
        Ok(caller) => caller,
        Err(refused) => return refuse(request, refused).await,
    };
    if is_own && caller != Caller::Owner {
        let refused = Problem::new(Code::Forbidden, "An agent cannot ask for this.")
            .next("Ask for what you need: GET /v1/openapi.json has every route.");
        return refuse(request, refused).await;
    }
    state.idle.asked();
    request.extensions_mut().insert(caller);
    next.run(request).await
}
