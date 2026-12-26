import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import { isEventType, storedSettings } from '../src/shared/settings';
import { parseSettings } from '../src/worker/settings';

// A migration adds the first common templates as plain JSON, which nothing checks as it goes in. This
// file never resets the database, so it sees them as the migration left them.
it('the first common templates have settings the app itself would save', async () => {
  const { results } = await env.DB.prepare('SELECT name, type, settings FROM events_templates WHERE space_id IS NULL').all<{
    name: string;
    type: string;
    settings: string;
  }>();
  expect(results.map((t) => t.name)).toEqual([
    'על האש, לפי מספר האנשים',
    'על האש, מחיר קבוע למשפחה',
    'על האש, כל משפחה מביאה',
  ]);
  for (const { type, settings } of results) {
    const data = storedSettings(settings);
    expect(data.title).toBe('על האש');
    expect(isEventType(type) && parseSettings(type, data)).toEqual({ ok: true, data });
  }
});
