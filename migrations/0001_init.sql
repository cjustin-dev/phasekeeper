-- One row per profile, game, rules preset or saved phase list. `data` is JSON written by the app.
CREATE TABLE docs (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  updated_at INTEGER NOT NULL, -- the device's edit time; the newest edit wins
  deleted INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL,
  seq INTEGER NOT NULL, -- server order; devices ask for everything after the last seq they saw
  PRIMARY KEY (kind, id)
);
CREATE INDEX docs_seq ON docs (seq);

-- Wrong passcode counters, per address and for everyone together ("all").
CREATE TABLE attempts (
  who TEXT PRIMARY KEY,
  tries INTEGER NOT NULL,
  resets_at INTEGER NOT NULL
);
