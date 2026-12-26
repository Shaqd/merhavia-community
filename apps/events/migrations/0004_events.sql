-- Events (docs/DESIGN.md §6). The first shape of this table was never used, so it is made afresh: an
-- event now belongs to a space, and its day is a date in Israel instead of a moment in UTC. Events are
-- closed or cancelled, never deleted.
DROP TABLE events_events;
CREATE TABLE events_events (
  id               INTEGER PRIMARY KEY,
  space_id         INTEGER NOT NULL REFERENCES events_spaces (id),
  type             TEXT NOT NULL,                     -- 'shared_bbq', 'byo_bbq': src/shared/settings.ts
  title            TEXT NOT NULL,
  day              TEXT NOT NULL,                     -- 2027-01-15, a date in Israel
  time             TEXT,                              -- 18:30, Israel time; NULL while it isn't known
  register_by      TEXT,                              -- a date in Israel, the last day to register
  location         TEXT NOT NULL,
  about            TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'draft',     -- src/shared/events.ts; the app checks it, so a new one needs no rebuild
  details          TEXT NOT NULL CHECK (json_valid(details)),  -- JSON: the price, and what only this type has
  from_template_id INTEGER REFERENCES events_templates (id),   -- what it started from: a template of the space,
  from_event_id    INTEGER REFERENCES events_events (id),      -- or an earlier event
  created_by       INTEGER NOT NULL REFERENCES hub_users (id),
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_by       INTEGER NOT NULL REFERENCES hub_users (id),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX events_events_space ON events_events (space_id, day);

-- Who made each space and template. NULL for those made before this, and for the first common templates.
ALTER TABLE events_spaces ADD COLUMN created_by INTEGER REFERENCES hub_users (id);
ALTER TABLE events_templates ADD COLUMN created_by INTEGER REFERENCES hub_users (id);

-- Its role became part of the system admin (docs/DESIGN.md §5), and nothing has read it since.
DROP TABLE events_app_admins;
