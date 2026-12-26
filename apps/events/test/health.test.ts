import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

describe('GET /events/api/health', () => {
  it('reads hub users and events from the shared database', async () => {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO hub_users (display_name, phone) VALUES (?, ?)').bind('ישראל ישראלי', '+972501234567'),
      env.DB.prepare('INSERT INTO hub_users (display_name, phone) VALUES (?, ?)').bind('משה כהן', '+972521234567'),
      env.DB.prepare("INSERT INTO events_spaces (id, name) VALUES (1, 'על האש מבוגרים')"),
      env.DB.prepare(
        `INSERT INTO events_events (space_id, type, title, day, location, about, details, created_by, updated_by)
         SELECT 1, 'shared_bbq', 'על האש חורף', '2027-01-15', '', '', '{}', MIN(id), MIN(id) FROM hub_users`,
      ),
    ]);

    const res = await exports.default.fetch('https://hub.test/events/api/health');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ app: 'events', tables: { hub_users: 2, events_events: 1 } });
  });
});
