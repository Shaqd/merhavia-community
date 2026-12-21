import { openSpreadsheet, PayboxFileError, type PayboxFileErrorCode, type Spreadsheet } from '@merhavia/paybox';
import { AppHeader } from '@merhavia/ui';
import { useState, type FormEvent } from 'react';

// Dev-only page for the M0 spike: open a Paybox export in the browser and show what it holds.
// The file and its password stay in this tab. Nothing is sent to the server.

type Result = { sheet: Spreadsheet; ms: number } | { error: string };

const ERRORS: Record<PayboxFileErrorCode, string> = {
  'unsupported-format': 'This is not an .xlsx file.',
  'wrong-password': 'Wrong password.',
  'unsupported-encryption': "The file is encrypted in a way we don't support.",
  corrupt: 'The file is damaged.',
};

const INTEGRITY: Record<Spreadsheet['integrity'], string> = {
  ok: 'OK',
  mismatch: "doesn't match, so the file may have changed after it was encrypted",
  missing: 'not checked, because the file has no signature',
  'not-encrypted': 'none, the file is not encrypted',
};

export function PayboxSpike() {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) return;
    setBusy(true);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const start = performance.now();
    try {
      const sheet = openSpreadsheet(bytes, String(form.get('password') ?? ''));
      setResult({ sheet, ms: Math.round(performance.now() - start) });
    } catch (error) {
      setResult({ error: error instanceof PayboxFileError ? ERRORS[error.code] : String(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AppHeader title="Test: open a Paybox export" />
      <main className="mx-auto max-w-5xl space-y-4 p-4">
        <p className="text-sm text-stone-600">The file and its password stay in this browser. Nothing is sent to the server.</p>
        <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Export file
            <input name="file" type="file" accept=".xlsx" required />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Password
            <input name="password" type="password" autoComplete="off" className="rounded border border-stone-300 px-2 py-1" />
          </label>
          <button type="submit" disabled={busy} className="rounded bg-stone-800 px-4 py-1.5 text-white disabled:opacity-50">
            {busy ? 'Opening…' : 'Open'}
          </button>
        </form>
        {result && ('error' in result ? <p className="text-red-700">{result.error}</p> : <Sheet {...result} />)}
      </main>
    </>
  );
}

function Sheet({ sheet, ms }: { sheet: Spreadsheet; ms: number }) {
  const [header = [], ...rows] = sheet.rows;
  const typeColumn = header.indexOf('סוג'); // the export's own Hebrew column name: data, not UI
  const types = Map.groupBy(rows, (row) => row[typeColumn] ?? '');

  return (
    <section className="space-y-2">
      <p>
        Opened in {ms} ms · {rows.length} rows · File signature: {INTEGRITY[sheet.integrity]}
      </p>
      <ul className="text-sm">
        {[...types].map(([type, typeRows]) => (
          <li key={type}>
            <bdi>{type || '(no type)'}</bdi>: {typeRows.length}
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr>
              {header.map((cell, i) => (
                <th key={i} dir="auto" className="border border-stone-300 bg-stone-100 px-2 py-1 text-start">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {header.map((_, c) => (
                  <td key={c} dir="auto" className="border border-stone-300 px-2 py-1 whitespace-nowrap">
                    {row[c]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
