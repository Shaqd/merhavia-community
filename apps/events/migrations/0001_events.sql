-- Community events. Events are closed, never deleted, so history accumulates across them.
CREATE TABLE events_events (
  id         INTEGER PRIMARY KEY,
  type       TEXT NOT NULL,  -- 'shared_bbq', 'byo_bbq'; no CHECK, so adding one needs no rebuild
  title      TEXT NOT NULL,
  starts_at  TEXT NOT NULL,  -- ISO 8601, UTC
  status     TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  details    TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(details)),  -- JSON: the price, and what only this type has
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
