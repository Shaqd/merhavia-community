-- Templates (docs/DESIGN.md §6): a full set of event settings. A common template has no space and is
-- for everyone. A space's own is a copy that remembers what it was copied from. Templates are hidden,
-- never deleted, so an origin can always be looked up.
CREATE TABLE events_templates (
  id              INTEGER PRIMARY KEY,
  space_id        INTEGER REFERENCES events_spaces (id),     -- NULL for a common template
  name            TEXT NOT NULL,
  type            TEXT NOT NULL,                             -- as events_events.type; never changes
  settings        TEXT NOT NULL CHECK (json_valid(settings)),  -- JSON: src/shared/settings.ts
  origin_id       INTEGER REFERENCES events_templates (id),  -- the template it was copied from
  origin_settings TEXT CHECK (json_valid(origin_settings)),  -- that template's settings at that moment
  hidden          INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX events_templates_space ON events_templates (space_id);

-- App admins edit the common templates, and can do everything a community admin can. Set by a script
-- (scripts/add-app-admin.ts).
CREATE TABLE events_app_admins (
  user_id  INTEGER PRIMARY KEY REFERENCES hub_users (id),
  added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- The first common templates. The amounts, in agorot, are examples for the app admin to change.
INSERT INTO events_templates (name, type, settings) VALUES
  ('Shared BBQ, price per person', 'shared_bbq',
   '{"title":"BBQ","location":"","price":{"kind":"per_person","adult":7000,"child":3000},"extras":{}}'),
  ('Shared BBQ, fixed price', 'shared_bbq',
   '{"title":"BBQ","location":"","price":{"kind":"fixed","amount":20000},"extras":{}}'),
  ('Bring-your-own BBQ', 'byo_bbq',
   '{"title":"BBQ","location":"","price":{"kind":"free"},"extras":{"grills":2}}');
