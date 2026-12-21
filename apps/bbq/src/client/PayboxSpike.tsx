import { openSpreadsheet, PayboxFileError, type PayboxFileErrorCode, type Spreadsheet } from '@merhavia/paybox';
import { AppHeader } from '@merhavia/ui';
import { useState, type FormEvent } from 'react';

// Dev-only page for the M0 spike: open a Paybox export in the browser and show what it holds.
// The file and its password stay in this tab. Nothing is sent to the server.

type Result = { sheet: Spreadsheet; ms: number } | { error: string };

const ERRORS: Record<PayboxFileErrorCode, string> = {
  'unsupported-format': 'זה לא קובץ xlsx.',
  'wrong-password': 'הסיסמה שגויה.',
  'unsupported-encryption': 'הקובץ מוצפן בשיטה שאין לנו תמיכה בה.',
  corrupt: 'הקובץ פגום.',
};

const INTEGRITY: Record<Spreadsheet['integrity'], string> = {
  ok: 'תקינה',
  mismatch: 'לא תואמת, ייתכן שהקובץ השתנה אחרי ההצפנה',
  missing: 'לא נבדקה, אין בקובץ חתימה',
  'not-encrypted': 'הקובץ לא מוצפן',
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
      <AppHeader title="בדיקה: פתיחת קובץ Paybox" />
      <main className="mx-auto max-w-5xl space-y-4 p-4">
        <p className="text-sm text-stone-600">הקובץ והסיסמה נשארים בדפדפן. שום דבר לא נשלח לשרת.</p>
        <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            קובץ הייצוא
            <input name="file" type="file" accept=".xlsx" required />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            סיסמה
            <input name="password" type="password" autoComplete="off" className="rounded border border-stone-300 px-2 py-1" />
          </label>
          <button type="submit" disabled={busy} className="rounded bg-stone-800 px-4 py-1.5 text-white disabled:opacity-50">
            {busy ? 'פותח…' : 'פתיחה'}
          </button>
        </form>
        {result && ('error' in result ? <p className="text-red-700">{result.error}</p> : <Sheet {...result} />)}
      </main>
    </>
  );
}

function Sheet({ sheet, ms }: { sheet: Spreadsheet; ms: number }) {
  const [header = [], ...rows] = sheet.rows;
  const typeColumn = header.indexOf('סוג');
  const types = Map.groupBy(rows, (row) => row[typeColumn] ?? '');

  return (
    <section className="space-y-2">
      <p>
        נפתח ב־{ms} אלפיות שנייה · {rows.length} שורות · חתימת הקובץ: {INTEGRITY[sheet.integrity]}
      </p>
      <ul className="text-sm">
        {[...types].map(([type, typeRows]) => (
          <li key={type}>
            {type || '(ללא סוג)'}: {typeRows.length}
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr>
              {header.map((cell, i) => (
                <th key={i} className="border border-stone-300 bg-stone-100 px-2 py-1 text-start">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {header.map((_, c) => (
                  <td key={c} className="border border-stone-300 px-2 py-1 whitespace-nowrap">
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
