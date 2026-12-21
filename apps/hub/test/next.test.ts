import { expect, it } from 'vitest';
import { nextPage } from '../src/client/next';

// Tests run like `npm run dev` (import.meta.env.DEV), so the apps' local addresses are the ones
// that count. packages/auth tests the deployed ones, and lookalike addresses, through appAt.
it('follows ?next= only to a page of another app', () => {
  expect(import.meta.env.DEV).toBe(true);
  const bbqPage = 'http://localhost:5174/events/3?tab=list#top';
  expect(nextPage(`?next=${encodeURIComponent(bbqPage)}`)).toEqual({ url: bbqPage, appName: 'BBQ' });

  for (const search of [
    '',
    '?other=1',
    '?next=',
    `?next=${encodeURIComponent('http://localhost:5173/admin')}`, // the hub itself
    `?next=${encodeURIComponent('https://merhavia-bbq.dahan-eldad.workers.dev/')}`, // deployed, not local
    `?next=${encodeURIComponent('https://evil.example/')}`,
    `?next=${encodeURIComponent('//localhost:5174/')}`,
    `?next=${encodeURIComponent('javascript:alert(1)')}`,
  ]) {
    expect([search, nextPage(search)]).toEqual([search, null]);
  }
});
