import { expect, it } from 'vitest';
import { nextPage } from '../src/client/next';

const HUB = 'https://merhavia.tomoni.co.il';

it('follows ?next= to a page of another app', () => {
  for (const path of ['/events', '/events/3?tab=list#top']) {
    expect(nextPage(`?next=${encodeURIComponent(path)}`, HUB)).toEqual({ path, appName: 'Events' });
  }
});

it('ignores ?next= to anywhere else, so it cannot send people to another site', () => {
  for (const next of [
    '',
    '/',
    '/admin', // the hub itself
    '/eventsfoo',
    '/events/../admin',
    'https://evil.example/events',
    '//evil.example/events',
    '/\\evil.example/events',
    `${HUB}.evil.example/events`,
    `${HUB}@evil.example/events`,
    'https://other.tomoni.co.il/events', // another community
    'http://merhavia.tomoni.co.il/events', // not https
    'javascript:alert(1)//events',
    `blob:${HUB}/events`,
  ]) {
    expect([next, nextPage(`?next=${encodeURIComponent(next)}`, HUB)]).toEqual([next, null]);
  }
  expect(nextPage('', HUB)).toBeNull();
  expect(nextPage('?other=/events', HUB)).toBeNull();
});
