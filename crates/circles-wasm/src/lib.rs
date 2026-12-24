//! The rules in the page: [`circles_core`] and [`circles_ops`], compiled to WebAssembly, on the
//! address book the page holds.
//!
//! The page asks in JSON and is answered in JSON: it writes an [`Ask`] where `circles_input` says,
//! calls `circles_call`, and reads `{"data": …}` or `{"problem": …}` from there.

use std::cell::RefCell;
use std::fmt::Display;

use circles_core::{Change, Date, Id, Moment, Time, format};
use circles_ops::{Code, Problem, WriteResult};
use serde::{Deserialize, Serialize};
use serde_json::Value;

mod page;
#[cfg(any(test, feature = "stand-in"))]
mod stand_in;
#[cfg(test)]
mod tests;

pub use page::{Page, Start, Status};

/// What the page asks.
#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum Ask {
    /// The address book to hold, as the server gives it.
    Load(Box<Start>),
    /// A change from the stream.
    Change {
        version: u64,
        patch: Vec<Change>,
    },
    Now {
        now: Moment,
    },
    /// A write he made: the page's own number for it, higher each time. It shows, and waits until
    /// the server has answered.
    Write {
        number: Id,
        call: Call,
    },
    /// The input to send for a write that waits.
    Send {
        number: Id,
    },
    /// The server did it.
    Done {
        number: Id,
        result: WriteResult,
    },
    /// The server refused it.
    Refused {
        number: Id,
    },
    Read(Call),
    /// What a write would do.
    Preview(Call),
    /// A day he picked, in words.
    Day {
        day: Date,
        #[serde(default)]
        time: Option<Time>,
    },
    /// What the page holds, for the tests.
    #[cfg(any(test, feature = "stand-in"))]
    Held,
    #[cfg(any(test, feature = "stand-in"))]
    StandIn(stand_in::Ask),
}

/// An operation and its input.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Call {
    pub name: String,
    #[serde(default)]
    pub input: Value,
}

impl Call {
    fn unknown(&self) -> Problem {
        Problem::new(
            Code::NotFound,
            format!("There is no operation {}.", self.name),
        )
    }
}

#[derive(Serialize)]
#[serde(rename_all = "snake_case")]
enum Answer<T> {
    Data(T),
    Problem(Problem),
}

/// Written at once: a whole address book passes here.
fn written<T: Serialize>(answer: Result<T, Problem>) -> Vec<u8> {
    let answer = match answer {
        Ok(data) => Answer::Data(data),
        Err(problem) => Answer::Problem(problem),
    };
    serde_json::to_vec(&answer).unwrap_or_default()
}

/// What a write did in the page, and where that leaves it.
#[derive(Serialize)]
struct Shown<'a> {
    result: WriteResult,
    status: Status<'a>,
}

#[derive(Default)]
struct State {
    page: Page,
    #[cfg(any(test, feature = "stand-in"))]
    server: Option<stand_in::StandIn>,
}

impl State {
    fn answer(&mut self, ask: Ask) -> Vec<u8> {
        let page = &mut self.page;
        match ask {
            Ask::Load(start) => {
                let loaded = page.load(*start);
                return written(loaded.map(|()| page.status()));
            }
            Ask::Change { version, patch } => page.change(version, patch),
            Ask::Now { now } => page.set_now(now),
            Ask::Write { number, call } => {
                let result = page.write(number, call);
                let status = page.status();
                return written(result.map(|result| Shown { result, status }));
            }
            Ask::Send { number } => return written(page.send(number)),
            Ask::Done { number, result } => page.done(number, result),
            Ask::Refused { number } => page.refused(number),
            Ask::Read(call) => {
                let mut answer = b"{\"data\":".to_vec();
                return match page.read(call, &mut answer) {
                    Ok(()) => {
                        answer.push(b'}');
                        answer
                    }
                    Err(problem) => written::<()>(Err(problem)),
                };
            }
            Ask::Preview(call) => return written(page.preview(&call)),
            Ask::Day { day, time } => {
                return written(Ok(format::picked(day, time, page.now().date)));
            }
            #[cfg(any(test, feature = "stand-in"))]
            Ask::Held => return written(Ok(page.held())),
            #[cfg(any(test, feature = "stand-in"))]
            Ask::StandIn(ask) => return stand_in::answer(&mut self.server, ask),
        }
        written(Ok(page.status()))
    }
}

/// Answers one question, both in JSON.
fn call(state: &mut State, question: &[u8]) -> Vec<u8> {
    let unread = |error: &dyn Display| {
        written::<()>(Err(Problem::invalid(format!(
            "It cannot be read: {error}."
        ))))
    };
    // Looked at once as a whole: a whole address book passes here, and that is much faster than one
    // text of it after the other.
    match std::str::from_utf8(question).map(serde_json::from_str) {
        Ok(Ok(ask)) => state.answer(ask),
        Ok(Err(error)) => unread(&error),
        Err(error) => unread(&error),
    }
}

thread_local! {
    static STATE: RefCell<State> = RefCell::default();
    /// What the page writes its question in, and after the call the answer to it.
    static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// The three functions the page calls. They hand out where the buffer is and never read an
/// address, so none of them has an unsafe block: only their names have to be exported.
#[allow(unsafe_code)]
mod exported {
    use super::{BUFFER, STATE, call};

    /// Makes room for a question of this many bytes, and says where to write it.
    // SAFETY: nothing else in the module has this name.
    #[unsafe(no_mangle)]
    pub extern "C" fn circles_input(length: usize) -> *mut u8 {
        BUFFER.with_borrow_mut(|buffer| {
            buffer.clear();
            buffer.resize(length, 0);
            buffer.as_mut_ptr()
        })
    }

    /// Answers the question in the buffer, and says where the answer is. It stays there until the
    /// next question.
    // SAFETY: nothing else in the module has this name.
    #[unsafe(no_mangle)]
    pub extern "C" fn circles_call() -> *const u8 {
        BUFFER.with_borrow_mut(|buffer| {
            *buffer = STATE.with_borrow_mut(|state| call(state, buffer));
            buffer.as_ptr()
        })
    }

    /// How many bytes the answer has.
    // SAFETY: nothing else in the module has this name.
    #[unsafe(no_mangle)]
    pub extern "C" fn circles_length() -> usize {
        BUFFER.with_borrow(Vec::len)
    }
}
