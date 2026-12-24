//! What a client that holds the address book needs: the snapshot to start from, then every change
//! once, in the order of the versions.

use std::collections::VecDeque;
use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{RawQuery, State as Extract};
use axum::http::HeaderMap;
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use circles_commands::{Commands, Published};
use circles_core::{Book, Moment};
use circles_ops::Problem;
use serde::Serialize;
use tokio::sync::{broadcast, watch};

use crate::State;
use crate::operations::json as answer;
use crate::refusal::Refusal;

/// A client that falls further behind than this starts again.
const KEPT: usize = 1024;
const KEEP_ALIVE: Duration = Duration::from_secs(15);

/// A change, written once however many follow.
#[derive(Clone)]
struct Sent {
    version: u64,
    id: Arc<str>,
    data: Arc<str>,
}

pub(crate) struct Hub {
    sender: broadcast::Sender<Sent>,
    stopped: watch::Receiver<bool>,
}

/// Where a client is: which run of the server it got its address book from, and the version.
fn place(run: &str, version: u64) -> String {
    format!("{run}-{version}")
}

fn sent(run: &str, published: &Published) -> Sent {
    Sent {
        version: published.version,
        id: place(run, published.version).into(),
        data: serde_json::to_string(published).unwrap_or_default().into(),
    }
}

impl Hub {
    pub(crate) fn new(stopped: watch::Receiver<bool>) -> Self {
        Self {
            sender: broadcast::Sender::new(KEPT),
            stopped,
        }
    }

    pub(crate) fn followers(&self) -> usize {
        self.sender.receiver_count()
    }

    pub(crate) fn follow(&self, commands: &Commands, run: &str) {
        let (sender, run) = (self.sender.clone(), run.to_owned());
        commands.follow(move |published| {
            if sender.receiver_count() > 0 {
                let _ = sender.send(sent(&run, &published));
            }
        });
    }
}

#[derive(Serialize)]
struct Snapshot<'a> {
    /// What to follow the changes from.
    at: String,
    /// The moment it is for a server whose clock stands still. Without it the client has its own.
    now: Option<Moment>,
    book: &'a Book,
}

/// `GET /v1/snapshot`: the whole address book, and where to follow it from.
pub(crate) async fn snapshot(Extract(state): Extract<State>) -> Result<Response, Refusal> {
    let run = state.run.clone();
    let answered = state.run(move |commands| {
        let now = commands.clock().stands_at();
        commands.look(|book| {
            answer(&Snapshot {
                at: place(&run, book.version),
                now,
                book,
            })
        })
    });
    Ok(answered.await?)
}

fn change(sent: &Sent) -> Event {
    Event::default()
        .event("change")
        .id(&*sent.id)
        .data(&*sent.data)
}

/// The client loads the snapshot, and comes back with where that is.
fn restart() -> Event {
    Event::default().event("restart").data("{}")
}

/// Where a client is: at what it got last, or at what it says when it comes for the first time.
fn from<'a>(headers: &'a HeaderMap, query: Option<&'a str>) -> Option<&'a str> {
    let last = headers
        .get("last-event-id")
        .and_then(|value| value.to_str().ok())
        .filter(|value| !value.is_empty());
    let after = query
        .unwrap_or_default()
        .split('&')
        .find_map(|pair| pair.strip_prefix("after="));
    last.or(after)
}

struct Stream {
    waiting: VecDeque<Event>,
    receiver: broadcast::Receiver<Sent>,
    stopped: watch::Receiver<bool>,
    /// The last version that was sent, or was there at the start.
    version: u64,
    over: bool,
}

impl Stream {
    async fn next(mut self) -> Option<(Result<Event, Infallible>, Self)> {
        loop {
            if let Some(event) = self.waiting.pop_front() {
                return Some((Ok(event), self));
            }
            if self.over {
                return None;
            }
            let received = tokio::select! {
                received = self.receiver.recv() => received,
                _ = self.stopped.wait_for(|stopped| *stopped) => return None,
            };
            match received {
                // It was among the ones caught up on.
                Ok(sent) if sent.version <= self.version => {}
                Ok(sent) => {
                    self.version = sent.version;
                    self.waiting.push_back(change(&sent));
                }
                Err(broadcast::error::RecvError::Lagged(_)) => self.restart(),
                Err(broadcast::error::RecvError::Closed) => return None,
            }
        }
    }

    fn restart(&mut self) {
        self.waiting.push_back(restart());
        self.over = true;
    }
}

/// `GET /v1/stream?after=<at>`: each change after the one a client has, as it is made.
pub(crate) async fn stream(
    Extract(state): Extract<State>,
    headers: HeaderMap,
    RawQuery(query): RawQuery,
) -> Result<Response, Refusal> {
    let from = from(&headers, query.as_deref())
        .ok_or_else(|| Problem::invalid("Say after what: ?after= and the `at` of the snapshot."))?;
    let version = from
        .strip_prefix(&*state.run)
        .and_then(|rest| rest.strip_prefix('-')?.parse().ok());
    // Before the file is read, so that nothing falls between the two.
    let mut stream = Stream {
        waiting: VecDeque::new(),
        receiver: state.hub.sender.subscribe(),
        stopped: state.hub.stopped.clone(),
        version: version.unwrap_or(0),
        over: false,
    };
    let missed = match version {
        Some(version) => state.run(move |commands| commands.missed(version)).await?,
        None => None,
    };
    match missed {
        Some(missed) => {
            for published in &missed {
                stream.version = published.version;
                stream
                    .waiting
                    .push_back(change(&sent(&state.run, published)));
            }
        }
        None => stream.restart(),
    }
    let events = futures_util::stream::unfold(stream, Stream::next);
    Ok(Sse::new(events)
        .keep_alive(KeepAlive::new().interval(KEEP_ALIVE))
        .into_response())
}
