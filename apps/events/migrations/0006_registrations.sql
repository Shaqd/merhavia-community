-- Who is coming to an event (docs/DESIGN.md §6): one registration for each person and event, for themself, a couple
-- or a family. It is cancelled, never deleted, and registering again reopens it.
CREATE TABLE events_registrations (
  id           INTEGER PRIMARY KEY,
  event_id     INTEGER NOT NULL REFERENCES events_events (id),
  user_id      INTEGER NOT NULL REFERENCES hub_users (id),
  adults       INTEGER NOT NULL,
  children     INTEGER NOT NULL,
  price        TEXT NOT NULL CHECK (json_valid(price)),  -- JSON: the event's price when they first registered
  owed         INTEGER NOT NULL,                         -- in agorot, by that price
  cancelled_at TEXT,                                     -- NULL while they are coming
  created_by   INTEGER NOT NULL REFERENCES hub_users (id),  -- themself, or an organizer
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_by   INTEGER NOT NULL REFERENCES hub_users (id),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (event_id, user_id)
);
