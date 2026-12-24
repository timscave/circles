//! The SQLite file that holds the address book: each record as it is, every change with who made
//! it, and the keys of the agents.
//!
//! One [`Store`] writes, and the [`Book`] in memory answers every read.

use std::fs::OpenOptions;
use std::io::ErrorKind;
use std::os::unix::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};

use circles_core::{Book, Change, Id, Snapshot};
use rusqlite::{Connection, OptionalExtension};

mod check;
mod error;
mod log;
mod rows;
mod schema;

pub use check::Report;
pub use error::{Result, StoreError};
pub use log::{Entry, Logged, Once};
pub use schema::{FILE_VERSION, copy_before_migration};

use rows::Row;

pub struct Store {
    connection: Connection,
    path: PathBuf,
}

impl Store {
    /// Opens the file, makes it when there is none, and brings it to the current version. Gives
    /// the address book that is in it.
    pub fn open(path: &Path) -> Result<(Self, Book)> {
        private(path)?;
        let store = Self {
            connection: schema::open_writer(path)?,
            path: path.to_owned(),
        };
        let book = store.load()?;
        Ok((store, book))
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    fn load(&self) -> Result<Book> {
        let sql = &self.connection;
        let mut snapshot = Snapshot {
            version: log::latest(sql)?,
            last_id: sql.query_row("SELECT coalesce(max(record), 0) FROM changed", [], |row| {
                row.get(0)
            })?,
            ..Snapshot::default()
        };
        let mut statement = sql.prepare("SELECT id, entity, data FROM records ORDER BY id")?;
        let mut records = statement.query([])?;
        let mut all = Vec::new();
        while let Some(row) = records.next()? {
            let text = |at| -> Result<&str> {
                let field = row.get_ref(at)?;
                field
                    .as_str()
                    .map_err(|_| StoreError::Unreadable("a record without its text".into()))
            };
            all.push(Row {
                id: row.get(0)?,
                entity: rows::entity(text(1)?)?,
                text: text(2)?.to_owned(),
            });
        }
        rows::read_all(&mut snapshot, &all)?;
        Ok(Book::load(snapshot)?)
    }

    /// Writes one change in the file and in memory: every record or none.
    ///
    /// `based_on` is the version the caller had seen. The write is refused when a record it touches
    /// has changed since. `entry` is asked for once the book is as the write leaves it, with its
    /// version: what is answered to a write is kept with it.
    pub fn commit(
        &mut self,
        book: &mut Book,
        changes: &[Change],
        based_on: Option<u64>,
        entry: impl FnOnce(&Book, u64) -> Entry,
    ) -> Result<u64> {
        if let Some(based_on) = based_on {
            let stale = log::touched_since(&self.connection, changes, based_on)?;
            if !stale.is_empty() {
                return Err(StoreError::Stale(stale));
            }
        }
        book.apply(changes)?;
        let version = book.version + 1;
        let entry = entry(book, version);
        match self.write(version, &entry, changes) {
            Ok(()) => {
                book.version = version;
                Ok(version)
            }
            Err(error) => {
                book.take_back(changes);
                Err(error)
            }
        }
    }

    fn write(&mut self, version: u64, entry: &Entry, changes: &[Change]) -> Result<()> {
        let sql = self.connection.transaction()?;
        log::write(&sql, version, entry, changes)?;
        sql.commit()?;
        Ok(())
    }

    /// What a write of this caller with this key asked and answered.
    pub fn once(&self, agent: Option<Id>, key: &str) -> Result<Option<Once>> {
        log::once(&self.connection, agent, key)
    }

    /// The writes after a version, the oldest first. None when there are more than `most`.
    pub fn after(&self, version: u64, most: u32) -> Result<Option<Vec<Logged>>> {
        log::after(&self.connection, version, most)
    }

    /// The last writes, the newest first.
    pub fn last(&self, most: u32) -> Result<Vec<(u64, Entry)>> {
        log::last(&self.connection, most)
    }

    /// The writes that touched a record, the oldest first.
    pub fn history(&self, record: Id) -> Result<Vec<Logged>> {
        log::history(&self.connection, record)
    }

    /// Keeps the hash of an agent's key. The key itself is never kept.
    pub fn keep_key(&self, agent: Id, hash: &str) -> Result<()> {
        self.connection
            .prepare_cached("INSERT OR REPLACE INTO keys (agent, hash) VALUES (?1, ?2)")?
            .execute((agent, hash))?;
        Ok(())
    }

    /// Lets nobody in with an agent's key any more.
    pub fn drop_key(&self, agent: Id) -> Result<()> {
        self.connection
            .prepare_cached("DELETE FROM keys WHERE agent = ?1")?
            .execute([agent])?;
        Ok(())
    }

    /// The agent a key belongs to, by the key's hash.
    pub fn agent_of(&self, hash: &str) -> Result<Option<Id>> {
        let found = self
            .connection
            .prepare_cached("SELECT agent FROM keys WHERE hash = ?1")?
            .query_row([hash], |row| row.get(0))
            .optional()?;
        Ok(found)
    }
}

/// Makes an empty file that only its owner reads, when there is none. SQLite fills it, and gives the
/// files beside it the same mode.
pub(crate) fn private(path: &Path) -> Result<()> {
    let made = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(path);
    match made {
        Err(error) if error.kind() != ErrorKind::AlreadyExists => Err(error.into()),
        _ => Ok(()),
    }
}

/// The version of a file, before it is opened and brought to the current one.
pub fn file_version(path: &Path) -> Result<usize> {
    schema::file_version(&schema::open_reader(path)?)
}

/// Copies an address book, whole and consistent, while it is in use.
pub fn copy_file(path: &Path, to: &Path) -> Result<()> {
    private(to)?;
    schema::open_reader(path)?.execute("VACUUM INTO ?1", [to.to_string_lossy()])?;
    Ok(())
}
