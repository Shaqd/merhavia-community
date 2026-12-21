-- One-time links that an admin sends on WhatsApp (docs/DESIGN.md §5).
--   invite:  an invited person opens it, confirms their email with a code, and is signed in.
--   sign_in: signs an active person in once, for when email fails.
-- Like hub_sessions, the link carries a random token and this table stores only its SHA-256.
-- Only the newest link of each purpose for a person counts.
CREATE TABLE hub_one_time_links (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES hub_users (id),
  purpose    TEXT NOT NULL CHECK (purpose IN ('invite', 'sign_in')),
  token_hash TEXT NOT NULL UNIQUE,                -- hex SHA-256 of the link's token
  created_by INTEGER REFERENCES hub_users (id),   -- the admin; NULL when made by the create-admin script
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT
);
-- Finding a person's newest link of a purpose.
CREATE INDEX hub_one_time_links_user ON hub_one_time_links (user_id, purpose);
