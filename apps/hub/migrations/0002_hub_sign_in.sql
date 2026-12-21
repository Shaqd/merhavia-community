-- Sign-in: who may open which app, signed-in devices, and the one-time codes sent by email.
-- Only the hub writes these tables. Every app reads hub_sessions and hub_app_memberships through
-- packages/auth to find out who is signed in.

-- One row per person per app. The hub's own row with role 'admin' lets a person manage people.
CREATE TABLE hub_app_memberships (
  user_id    INTEGER NOT NULL REFERENCES hub_users (id),
  app        TEXT NOT NULL,  -- 'hub', 'bbq', ...
  role       TEXT NOT NULL CHECK (role IN ('member', 'admin')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (user_id, app)
);

-- One row per signed-in device. The cookie holds a random token; only its SHA-256 is stored, so a
-- copy of the database can't be used to sign in.
CREATE TABLE hub_sessions (
  id         INTEGER PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,  -- hex SHA-256 of the cookie's token
  user_id    INTEGER NOT NULL REFERENCES hub_users (id),
  created_at TEXT NOT NULL,         -- ISO 8601 UTC, whole seconds, like every timestamp here
  expires_at TEXT NOT NULL
);
CREATE INDEX hub_sessions_user ON hub_sessions (user_id);

-- One row per code sent. The code itself is never stored: only an HMAC keyed by the AUTH_SECRET
-- secret, so six digits can't be brute-forced from a copy of the database.
CREATE TABLE hub_login_codes (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES hub_users (id),
  purpose    TEXT NOT NULL CHECK (purpose IN ('sign_in', 'confirm_email')),
  email      TEXT NOT NULL,              -- where the code was sent
  code_hash  TEXT NOT NULL,              -- hex HMAC-SHA256
  attempts   INTEGER NOT NULL DEFAULT 0, -- wrong guesses so far
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT
);
-- Finding a person's latest code, and counting codes per person per hour.
CREATE INDEX hub_login_codes_user ON hub_login_codes (user_id, purpose, created_at);
-- Counting all codes sent in the last day, for the app-wide cap.
CREATE INDEX hub_login_codes_created ON hub_login_codes (created_at);
