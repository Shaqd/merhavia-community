import { AppHeader } from '@merhavia/ui';
import { useEffect, useState } from 'react';

type Health = { app: string; tables: { hub_users: number; bbq_events: number } };

export function App() {
  const [health, setHealth] = useState<Health | 'error' | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? (res.json() as Promise<Health>) : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(setHealth, () => setHealth('error'));
  }, []);

  return (
    <>
      <AppHeader title="BBQ" />
      <main className="mx-auto max-w-xl p-4">
        <p>Under construction.</p>
        <p className="mt-2 text-sm text-stone-500">{statusText(health)}</p>
      </main>
    </>
  );
}

function statusText(health: Health | 'error' | null): string {
  if (health === null) return 'Checking the database connection…';
  if (health === 'error') return 'No database connection.';
  return `Connected to the database · ${count(health.tables.bbq_events, 'event')} · ${count(health.tables.hub_users, 'user')}`;
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}
