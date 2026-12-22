-- Invented people for local development only: `npm run db:seed:local -w apps/hub`.
-- Never run against the deployed database. Safe to run again: existing rows are kept.
INSERT OR IGNORE INTO hub_users (id, display_name, phone, email, status) VALUES
  (1, 'דנה לוי', '+972500000001', 'dana@example.com', 'active'),   -- admin of the hub and the Events app
  (2, 'יוסי כהן', '+972500000002', 'yossi@example.com', 'active'), -- Events member
  (3, 'רינה כץ', '+972500000003', NULL, 'invited');                -- invited, not signed up yet
INSERT OR IGNORE INTO hub_app_memberships (user_id, app, role) VALUES
  (1, 'hub', 'admin'),
  (1, 'events', 'admin'),
  (2, 'events', 'member');
