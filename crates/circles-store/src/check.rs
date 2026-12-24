//! `circles check`: reads everything again and compares.

use std::collections::BTreeMap;

use circles_core::{Book, Entity, Id};

use crate::{Result, Store, log, rows};

/// What a check found.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Report {
    /// Each in a sentence. None when everything is as it should be.
    pub problems: Vec<String>,
    pub records: usize,
    pub changes: u64,
}

/// The kind of each record and what the file has of it.
type Rows = BTreeMap<Id, (Entity, String)>;

impl Store {
    /// Checks the file itself, that each record is what the last change left of it, that the
    /// records fit each other, and that the address book in memory is the one in the file.
    pub fn check(&self, book: &Book) -> Result<Report> {
        let sql = &self.connection;
        let mut problems = Vec::new();
        for (pragma, fine) in [("integrity_check", Some("ok")), ("foreign_key_check", None)] {
            let mut statement = sql.prepare(&format!("PRAGMA {pragma}"))?;
            let mut rows = statement.query([])?;
            while let Some(row) = rows.next()? {
                let line = row.get_ref(0)?.as_str().unwrap_or("a broken reference");
                if Some(line) != fine {
                    problems.push(format!("The file: {line}."));
                }
            }
        }

        let kept = self.rows("SELECT id, entity, data FROM records")?;
        // `changed` is in the order of the records and then of the versions, so the last one of a
        // record is the one that stays.
        let left = self.rows(
            "SELECT c.record, c.entity, c.after FROM changed c
             WHERE c.after IS NOT NULL AND NOT EXISTS (
                 SELECT 1 FROM changed later
                 WHERE later.record = c.record AND later.version > c.version)",
        )?;
        for id in kept
            .keys()
            .chain(left.keys().filter(|id| !kept.contains_key(id)))
        {
            let same = match (kept.get(id), left.get(id)) {
                (Some((kind, one)), Some((other_kind, other))) => {
                    kind == other_kind
                        && rows::change(*kind, *id, Some(one), Some(other))?.changes_nothing()
                }
                _ => false,
            };
            if !same {
                problems.push(format!("Record {id} is not what the changes say."));
            }
        }

        match self.load() {
            Ok(file) => {
                if let Err(broken) = file.check() {
                    problems.push(format!("The records do not fit each other: {broken}."));
                }
                if file != *book {
                    problems.push("The address book in memory is not what the file says.".into());
                }
            }
            Err(error) => problems.push(error.to_string()),
        }
        Ok(Report {
            problems,
            records: kept.len(),
            changes: log::latest(sql)?,
        })
    }

    fn rows(&self, query: &str) -> Result<Rows> {
        let mut statement = self.connection.prepare(query)?;
        let mut found = statement.query([])?;
        let mut rows = Rows::new();
        while let Some(row) = found.next()? {
            let kind = rows::entity(row.get_ref(1)?.as_str().unwrap_or_default())?;
            rows.insert(row.get(0)?, (kind, row.get(2)?));
        }
        Ok(rows)
    }
}
