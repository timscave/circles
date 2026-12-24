//! The HTTP API: the only way to the address book. The routes are made from the registry, and each
//! hands its input to [`Commands`] and its answer back.

use std::future::Future;
use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use circles_commands::admin::ADMIN;
use circles_commands::{ALL, Commands, new_token};
use circles_ops::{Code, Problem};
use tokio::net::TcpListener;
use tokio::sync::watch;

mod auth;
pub mod client;
mod idle;
mod input;
mod openapi;
mod operations;
mod page;
mod refusal;
mod stream;

pub use openapi::document;

/// What every request works with.
#[derive(Clone)]
pub(crate) struct State(Arc<Shared>);

pub(crate) struct Shared {
    commands: Arc<Commands>,
    /// The owner's.
    token: String,
    /// Which run of the server this is. A client that comes from another one starts again.
    run: String,
    hub: stream::Hub,
    idle: idle::Idle,
}

impl std::ops::Deref for State {
    type Target = Shared;

    fn deref(&self) -> &Shared {
        &self.0
    }
}

impl State {
    /// Runs what may touch the file away from the threads that answer.
    async fn run<T: Send + 'static>(
        &self,
        work: impl FnOnce(&Commands) -> Result<T, Problem> + Send + 'static,
    ) -> Result<T, Problem> {
        let commands = Arc::clone(&self.commands);
        tokio::task::spawn_blocking(move || work(&commands))
            .await
            .unwrap_or_else(|_| {
                Err(Problem::new(
                    Code::Internal,
                    "Circles stopped in the middle of it.",
                ))
            })
    }
}

/// The API on an address book, and the end of its streams.
pub struct Api {
    state: State,
    stop: watch::Sender<bool>,
}

impl Api {
    /// `token` is the owner's.
    pub fn new(commands: Arc<Commands>, token: String) -> Self {
        let (stop, stopped) = watch::channel(false);
        let hub = stream::Hub::new(stopped);
        let mut run = new_token();
        run.truncate(16);
        hub.follow(&commands, &run);
        Self {
            state: State(Arc::new(Shared {
                commands,
                token,
                run,
                hub,
                idle: idle::Idle::new(),
            })),
            stop,
        }
    }

    /// Ends when nobody asked anything and nobody followed the changes for this long.
    pub fn unused_for(&self, long: Duration) -> impl Future<Output = ()> + Send + use<> {
        let state = self.state.clone();
        async move {
            while state.idle.since() < long {
                tokio::time::sleep(long / 10).await;
                if state.hub.followers() > 0 {
                    state.idle.asked();
                }
            }
        }
    }

    fn router(&self) -> Router {
        let mut router = Router::new()
            .route("/v1/snapshot", axum::routing::get(stream::snapshot))
            .route("/v1/stream", axum::routing::get(stream::stream))
            .route("/v1/openapi.json", axum::routing::get(openapi::serve));
        for operation in ALL.iter() {
            let path = format!("/v1{}", operation.definition.path);
            router = router.route(&path, operations::route(operation));
        }
        for operation in &ADMIN {
            let path = format!("/v1{}", operation.definition.path);
            router = router.route(&path, operations::admin_route(operation));
        }
        router
            .route("/v1/admin/export", axum::routing::get(operations::export))
            .fallback(page::serve)
            .method_not_allowed_fallback(page::missing)
            .layer(axum::middleware::from_fn_with_state(
                self.state.clone(),
                auth::check,
            ))
            // The only thing that is told to anyone.
            .route("/v1/health", axum::routing::get(page::health))
            .with_state(self.state.clone())
    }

    /// Answers until `until` is over, then ends the streams and finishes what was asked. Makes the
    /// copy of each night too.
    pub async fn serve(
        self,
        listener: TcpListener,
        until: impl Future<Output = ()> + Send + 'static,
    ) -> std::io::Result<()> {
        let router = self.router();
        let nights = tokio::spawn(nights(self.state.clone()));
        let served = axum::serve(listener, router)
            .with_graceful_shutdown(async move {
                until.await;
                let _ = self.stop.send(true);
            })
            .await;
        nights.abort();
        served
    }
}

/// A window that opens comes first.
const FIRST: Duration = Duration::from_secs(30);
/// A timer for the hour itself would miss it when the computer slept.
const LOOK: Duration = Duration::from_secs(60);
/// After one that failed: a disk that is full may be emptied.
const AGAIN: Duration = Duration::from_secs(3_600);

async fn nights(state: State) {
    tokio::time::sleep(FIRST).await;
    loop {
        let done = state.run(Commands::back_up_when_due).await;
        tokio::time::sleep(if done.is_ok() { LOOK } else { AGAIN }).await;
    }
}
