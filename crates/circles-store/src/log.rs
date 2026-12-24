//! Who changed what: every write, and what it left of each record.

use circles_core::{Change, Id, Moment};
use rusqlite::types::Type;
use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::Result;
use crate::rows::{self, entity, word};

/// A write as the log keeps it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Entry {
    pub at: Moment,
    pub operation: String,
    /// What it did, in a sentence.
    pub did: String,
    /// The agent that made it. None is him.
    pub agent: Option<Id>,
    pub reason: Option<String>,
    pub once: Option<Once>,
}

/// What lets a write be sent twice and done once.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Once {
    pub key: String,
    /// What was asked, to tell another write that took the same key.
    pub request: String,
    /// What was answered.
    pub answer: String,
}

/// A write that was made, with the records it changed.
#[derive(Clone, Debug, PartialEq)]
pub struct Logged {
    pub version: u64,
    pub entry: Entry,
    pub changes: Vec<Change>,
}

pub(crate) fn version(number: i64) -> u64 {
    u64::try_from(number).unwrap_or(0)
}

pub(crate) fn number(version: u64) -> i64 {
    i64::try_from(version).unwrap_or(i64::MAX)
}

pub(crate) fn write(
    sql: &Connection,
    version: u64,
    entry: &Entry,
    changes: &[Change],
) -> Result<()> {
    let once = entry.once.as_ref();
    sql.prepare_cached(
        "INSERT INTO changes (version, at, operation, did, agent, reason, key, request, answer)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
    )?
    .execute(params![
        number(version),
        entry.at.to_string(),
        entry.operation,
        entry.did,
        entry.agent,
        entry.reason,
        once.map(|once| &once.key),
        once.map(|once| &once.request),
        once.map(|once| &once.answer),
    ])?;
    let mut changed = sql.prepare_cached(
        "INSERT INTO changed (version, record, entity, after) VALUES (?1, ?2, ?3, ?4)",
    )?;
    let mut put = sql.prepare_cached(
        "INSERT INTO records (id, entity, data) VALUES (?1, ?2, ?3)
         ON CONFLICT (id) DO UPDATE SET data = excluded.data",
    )?;
    let mut remove = sql.prepare_cached("DELETE FROM records WHERE id = ?1")?;
    for change in changes {
        let (id, entity) = (change.id(), word(change.entity()));
        let after = rows::after(change)?;
        changed.execute(params![number(version), id, entity, after])?;
        match after {
            Some(after) => put.execute(params![id, entity, after])?,
            None => remove.execute([id])?,
        };
    }
    Ok(())
}

/// The records of these changes that another write touched after a version.
pub(crate) fn touched_since(sql: &Connection, changes: &[Change], since: u64) -> Result<Vec<Id>> {
    let mut later =
        sql.prepare_cached("SELECT 1 FROM changed WHERE record = ?1 AND version > ?2 LIMIT 1")?;
    let mut touched = Vec::new();
    for change in changes {
        if later.exists(params![change.id(), number(since)])? {
            touched.push(change.id());
        }
    }
    Ok(touched)
}

const ENTRY: &str = "version, at, operation, did, agent, reason, key, request, answer";

fn entry(row: &Row<'_>) -> rusqlite::Result<(u64, Entry)> {
    let at = row.get_ref(1)?.as_str()?.parse().map_err(|_| {
        rusqlite::Error::FromSqlConversionFailure(1, Type::Text, "it is not a time".into())
    })?;
    let key: Option<String> = row.get(6)?;
    let once = key
        .map(|key| -> rusqlite::Result<_> {
            Ok(Once {
                key,
                request: row.get(7)?,
                answer: row.get(8)?,
            })
        })
        .transpose()?;
    let entry = Entry {
        at,
        operation: row.get(2)?,
        did: row.get(3)?,
        agent: row.get(4)?,
        reason: row.get(5)?,
        once,
    };
    Ok((version(row.get(0)?), entry))
}

/// The writes a query finds, each with its records before and after.
fn logged(sql: &Connection, query: &str, with: [i64; 2]) -> Result<Vec<Logged>> {
    let mut statement = sql.prepare_cached(query)?;
    let heads = statement
        .query_map(with, entry)?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    heads
        .into_iter()
        .map(|(version, entry)| {
            Ok(Logged {
                version,
                entry,
                changes: changes_of(sql, version)?,
            })
        })
        .collect()
}

fn changes_of(sql: &Connection, version: u64) -> Result<Vec<Change>> {
    let mut statement = sql.prepare_cached(
        "SELECT c.record, c.entity, c.after,
                (SELECT b.after FROM changed b WHERE b.record = c.record AND b.version < c.version
                 ORDER BY b.version DESC LIMIT 1)
         FROM changed c WHERE c.version = ?1 ORDER BY c.record",
    )?;
    let mut rows = statement.query([number(version)])?;
    let mut changes = Vec::new();
    while let Some(row) = rows.next()? {
        let id = row.get(0)?;
        let kind = entity(row.get_ref(1)?.as_str().unwrap_or_default())?;
        let after: Option<String> = row.get(2)?;
        let before: Option<String> = row.get(3)?;
        changes.push(rows::change(kind, id, before.as_deref(), after.as_deref())?);
    }
    Ok(changes)
}

/// The writes after a version, the oldest first. None when there are more than `most`.
pub(crate) fn after(sql: &Connection, since: u64, most: u32) -> Result<Option<Vec<Logged>>> {
    let latest = latest(sql)?;
    if latest.saturating_sub(since) > u64::from(most) {
        return Ok(None);
    }
    let query = format!(
        "SELECT {ENTRY} FROM changes WHERE version > ?1 AND version <= ?2 ORDER BY version"
    );
    logged(sql, &query, [number(since), number(latest)]).map(Some)
}

/// The last writes, the newest first.
pub(crate) fn last(sql: &Connection, most: u32) -> Result<Vec<(u64, Entry)>> {
    let query = format!("SELECT {ENTRY} FROM changes ORDER BY version DESC LIMIT ?1");
    let mut statement = sql.prepare_cached(&query)?;
    let entries = statement.query_map([most], entry)?;
    Ok(entries.collect::<rusqlite::Result<_>>()?)
}

/// The writes that touched a record, the oldest first.
pub(crate) fn history(sql: &Connection, record: Id) -> Result<Vec<Logged>> {
    let query = format!(
        "SELECT {ENTRY} FROM changes
         WHERE version IN (SELECT version FROM changed WHERE record = ?1 AND version > ?2)
         ORDER BY version"
    );
    logged(sql, &query, [record, 0])
}

pub(crate) fn latest(sql: &Connection) -> Result<u64> {
    let latest = sql
        .prepare_cached("SELECT coalesce(max(version), 0) FROM changes")?
        .query_row([], |row| row.get(0))?;
    Ok(version(latest))
}

/// What a write that took this key asked and answered.
pub(crate) fn once(sql: &Connection, agent: Option<Id>, key: &str) -> Result<Option<Once>> {
    let found = sql
        .prepare_cached(
            "SELECT request, answer FROM changes WHERE coalesce(agent, 0) = ?1 AND key = ?2",
        )?
        .query_row(params![agent.unwrap_or(0), key], |row| {
            Ok(Once {
                key: key.to_owned(),
                request: row.get(0)?,
                answer: row.get(1)?,
            })
        })
        .optional()?;
    Ok(found)
}
