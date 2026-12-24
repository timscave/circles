//! A server on a budget of its own, and a plain client for it.
#![allow(dead_code, unreachable_pub)]

use std::io::{BufRead, BufReader};
use std::sync::Arc;
use std::time::Duration;

use circles_api::Api;
use circles_commands::sample::{Size, generate};
use circles_commands::{Clock, Commands};
use serde_json::Value;
use tokio::net::TcpListener;
use tokio::runtime::Runtime;
use tokio::sync::oneshot;
use tokio::task::JoinHandle;

pub const TOKEN: &str = "the-token-of-this-launch";
/// After how long without anyone `Server::unused` ends.
pub const UNUSED: Duration = Duration::from_secs(1);

pub struct Server {
    pub commands: Arc<Commands>,
    pub url: String,
    agent: ureq::Agent,
    stop: Option<oneshot::Sender<()>>,
    pub unused: JoinHandle<()>,
    runtime: Runtime,
    _folder: tempfile::TempDir,
}

impl Server {
    /// On ten years of somebody's life, as large as it is asked for.
    pub fn with(size: Size) -> Self {
        let folder = tempfile::tempdir().unwrap();
        let clock = Clock::fixed("2026-12-22T14:30".parse().unwrap());
        let today = clock.now().date;
        let commands = Commands::open(&folder.path().join("circles.db"), clock).unwrap();
        commands
            .fill("Made the sample.", &generate(today, size))
            .unwrap();
        let commands = Arc::new(commands);
        let runtime = Runtime::new().unwrap();
        let api = Api::new(Arc::clone(&commands), TOKEN.to_owned());
        let listener = runtime.block_on(TcpListener::bind("127.0.0.1:0")).unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let unused = runtime.spawn(api.unused_for(UNUSED));
        let (stop, stopped) = oneshot::channel();
        runtime.spawn(api.serve(listener, async {
            let _ = stopped.await;
        }));
        let config = ureq::Agent::config_builder().http_status_as_error(false);
        Self {
            commands,
            url,
            agent: config.build().into(),
            stop: Some(stop),
            unused,
            runtime,
            _folder: folder,
        }
    }

    pub fn small() -> Self {
        Self::with(Size {
            people: 60,
            organizations: 20,
            conversations: 300,
            promises: 60,
            threads: 12,
            events: 40,
        })
    }

    /// The status and the answer.
    pub fn ask(&self, token: &str, method: &str, path: &str, body: &Value) -> (u16, Value) {
        let (status, body) = self.bytes(token, method, path, body);
        let text = String::from_utf8_lossy(&body).into_owned();
        let answer = serde_json::from_str(&text).unwrap_or(Value::String(text));
        (status, answer)
    }

    /// The answer as it came: reading a long one takes longer than the server took to write it.
    pub fn bytes(&self, token: &str, method: &str, path: &str, body: &Value) -> (u16, Vec<u8>) {
        let request = ureq::http::Request::builder()
            .method(method)
            .uri(format!("{}{path}", self.url))
            .header("authorization", format!("Bearer {token}"))
            .header("content-type", "application/json");
        let body = if body.is_null() {
            Vec::new()
        } else {
            body.to_string().into_bytes()
        };
        let mut answer = self.agent.run(request.body(body).unwrap()).unwrap();
        let body = answer.body_mut().with_config().limit(100_000_000);
        let body = body.read_to_vec().unwrap();
        (answer.status().as_u16(), body)
    }

    pub fn get(&self, path: &str) -> Value {
        let (status, answer) = self.ask(TOKEN, "GET", path, &Value::Null);
        assert_eq!(status, 200, "GET {path}: {answer}");
        answer
    }

    pub fn send(&self, method: &str, path: &str, body: &Value) -> Value {
        let (status, answer) = self.ask(TOKEN, method, path, body);
        assert_eq!(status, 200, "{method} {path} {body}: {answer}");
        answer
    }

    /// Where a client is that loads the address book now.
    pub fn at(&self) -> String {
        self.get("/v1/snapshot")["at"].as_str().unwrap().to_owned()
    }

    pub fn follow(&self, after: &str) -> Events {
        let answer = self
            .agent
            .get(format!("{}/v1/stream?after={after}", self.url))
            .header("authorization", format!("Bearer {TOKEN}"))
            .call()
            .unwrap();
        assert_eq!(answer.status(), 200);
        Events(BufReader::new(Box::new(answer.into_body().into_reader())))
    }

    /// Asks it to stop. Returns once every answer has ended.
    pub fn stop(&mut self) {
        let _ = self.stop.take().unwrap().send(());
    }
}

/// An event stream, read as it comes.
pub struct Events(BufReader<Box<dyn std::io::Read + Send>>);

#[derive(Debug, Default, PartialEq)]
pub struct Event {
    pub name: String,
    pub id: Option<String>,
    pub data: Value,
}

impl Iterator for Events {
    type Item = Event;

    fn next(&mut self) -> Option<Event> {
        let mut event = Event::default();
        loop {
            let mut line = String::new();
            if self.0.read_line(&mut line).ok()? == 0 {
                return None;
            }
            match line.trim_end().split_once(':') {
                Some(("event", name)) => name.trim().clone_into(&mut event.name),
                Some(("id", id)) => event.id = Some(id.trim().to_owned()),
                Some(("data", data)) => event.data = serde_json::from_str(data).unwrap(),
                Some(_) => {}
                None if event.name.is_empty() => {}
                None => return Some(event),
            }
        }
    }
}
