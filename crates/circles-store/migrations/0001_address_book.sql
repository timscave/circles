-- Every record as it is now. A number belongs to one record, whatever its kind, for ever.
CREATE TABLE records (
    id INTEGER PRIMARY KEY,
    entity TEXT NOT NULL,
    data TEXT NOT NULL
) STRICT;

-- Every write, in the order it was made.
CREATE TABLE changes (
    version INTEGER PRIMARY KEY,
    -- The day and the time where he is: 2026-12-22T14:30.
    at TEXT NOT NULL,
    operation TEXT NOT NULL,
    did TEXT NOT NULL,
    -- The agent that made it. Nothing for him.
    agent INTEGER,
    reason TEXT,
    -- What lets a write be sent twice: the key its caller chose, what was asked and the answer.
    key TEXT,
    request TEXT,
    answer TEXT
) STRICT;
CREATE UNIQUE INDEX changes_by_key ON changes (coalesce(agent, 0), key) WHERE key IS NOT NULL;

-- What each write left of each record it touched. Nothing in `after` for one it removed. How the
-- record was before is what the write before it left.
CREATE TABLE changed (
    version INTEGER NOT NULL REFERENCES changes (version),
    record INTEGER NOT NULL,
    entity TEXT NOT NULL,
    after TEXT,
    PRIMARY KEY (record, version)
) STRICT, WITHOUT ROWID;
CREATE INDEX changed_by_version ON changed (version, record);

-- The key of an agent, as a hash. It is in no copy that leaves this file.
CREATE TABLE keys (
    agent INTEGER PRIMARY KEY,
    hash TEXT NOT NULL UNIQUE
) STRICT;
