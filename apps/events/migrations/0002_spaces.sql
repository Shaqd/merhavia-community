-- Event spaces (docs/DESIGN.md §6): one group's events and its guest list, e.g. "Adults BBQ".
-- Spaces are renamed, never deleted, so the history of their events stays.
CREATE TABLE events_spaces (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- A space's guest list: one row per person. Its admins are guests too, with role 'admin'. Community
-- admins manage every space without a row here (their role is in hub_app_memberships).
CREATE TABLE events_space_members (
  space_id INTEGER NOT NULL REFERENCES events_spaces (id),
  user_id  INTEGER NOT NULL REFERENCES hub_users (id),
  role     TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (space_id, user_id)
);
-- Finding the spaces a person belongs to.
CREATE INDEX events_space_members_user ON events_space_members (user_id);
