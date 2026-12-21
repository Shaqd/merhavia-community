import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readRootStreams } from '../src/cfb';
import { decryptAgile } from '../src/decrypt';
import { openSpreadsheet, PayboxFileError } from '../src/index';
import { readFirstSheet } from '../src/xlsx';

// Made by fixtures/make_fixtures.py: invented data, encrypted by msoffcrypto-tool with the
// settings Paybox uses. The password is not ASCII, to check that it is hashed as UTF-16.
const PASSWORD = 'fixture-סיסמה-2026';
const plain = fixture('fake-export.xlsx');
const encrypted = fixture('fake-export-encrypted.xlsx');

describe('decryptAgile', () => {
  it('restores the exact file that was encrypted, across several segments, and checks its HMAC', () => {
    const { data, integrity } = decryptAgile(encrypted, PASSWORD);
    expect(data).toEqual(plain);
    expect(plain.length).toBeGreaterThan(4096);
    expect(integrity).toBe('ok');
  });

  it('finds the streams wherever they sit in the directory tree', () => {
    // The fixture's root holds EncryptionInfo, with DataSpaces on its left and EncryptedPackage on
    // its right. Relink it as another valid tree, one that reaches EncryptionInfo by a left link.
    const relinked = relinkDirectory(encrypted, [
      [0, 'Root Entry', { child: 1 }],
      [1, 'EncryptedPackage', { left: 10, right: NO_ENTRY }],
      [10, 'EncryptionInfo', { left: 2, right: NO_ENTRY }],
    ]);
    expect(decryptAgile(relinked, PASSWORD).data).toEqual(plain);
  });

  it('rejects a wrong password', () => {
    expect(errorCode(() => decryptAgile(encrypted, 'fixture-סיסמה-2025'))).toBe('wrong-password');
    expect(errorCode(() => decryptAgile(encrypted, ''))).toBe('wrong-password');
  });

  it('reports a package changed after encryption', () => {
    const pkg = readRootStreams(encrypted).get('EncryptedPackage');
    const tampered = encrypted.slice();
    const at = indexOf(encrypted, pkg?.subarray(0, 64)) + 5000; // inside the second segment
    tampered[at] = (tampered[at] ?? 0) ^ 1;
    expect(decryptAgile(tampered, PASSWORD).integrity).toBe('mismatch');
  });
});

describe('openSpreadsheet', () => {
  it('reads the columns and rows of an encrypted export', () => {
    const { rows, integrity } = openSpreadsheet(encrypted, PASSWORD);
    expect(integrity).toBe('ok');
    expect(rows[0]).toEqual([
      'שם',
      'פלאפון',
      'סוג',
      'סכום',
      'תאריך',
      'הערות',
      'שם אפשרות התשלום',
      'שם תיאור אפשרות התשלום',
      'שאלת מנהל',
      'תשובת חבר',
    ]);
    expect(rows.slice(1, 4)).toEqual([
      ['Dana Levi', '972-500000001', 'העברה לקבוצה', '70.00', '2026-11-06 20:15:00'],
      ['Yossi Cohen', '972-500000002', 'העברה לקבוצה', '140.00', '2026-11-06 21:02:11', "גם בשביל צ'אקי"],
      ['Moshe Katz', '972-500000003', 'תשלום מהקבוצה', '-350', '2026-11-07 09:30:00', 'פחמים & שתייה <קבלה>'],
    ]);
    expect(rows).toHaveLength(44);
  });

  it('reads an export that is not encrypted, whatever the password', () => {
    const { rows } = openSpreadsheet(encrypted, PASSWORD);
    expect(openSpreadsheet(plain, 'anything')).toEqual({ rows, integrity: 'not-encrypted' });
  });

  it('rejects files that are not .xlsx', () => {
    expect(errorCode(() => openSpreadsheet(strToU8('שם,פלאפון\nDana,972-500000001\n'), ''))).toBe('unsupported-format');

    // A compound file without EncryptionInfo, such as an old .xls.
    const renamed = encrypted.slice();
    const name = utf16('EncryptionInfo');
    renamed[indexOf(renamed, name) + name.length - 2] = 'X'.charCodeAt(0);
    expect(errorCode(() => openSpreadsheet(renamed, PASSWORD))).toBe('unsupported-format');
  });
});

describe('readFirstSheet', () => {
  const workbook = (sheet: string) =>
    zipSync({
      'xl/workbook.xml': strToU8(
        '<workbook xmlns:r="r"><sheets><sheet name="A" sheetId="2" r:id="rId7"/><sheet name="B" sheetId="1" r:id="rId3"/></sheets></workbook>',
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
        '<Relationships><Relationship Id="rId3" Target="worksheets/sheet1.xml"/><Relationship Target="/xl/worksheets/data.xml" Id="rId7"/></Relationships>',
      ),
      'xl/sharedStrings.xml': strToU8(
        '<sst><si><t>plain</t></si>' +
          '<si><r><t>rich </t></r><r><rPr/><t xml:space="preserve">text</t></r><rPh><t>phonetic</t></rPh></si>' +
          '<si><t>a_x000D_b _x005F_x0041_</t></si></sst>',
      ),
      'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData><row r="1"><c r="A1"><v>2</v></c></row></sheetData></worksheet>'),
      'xl/worksheets/data.xml': strToU8(`<worksheet><sheetData>${sheet}</sheetData></worksheet>`),
    });

  it('reads the first sheet listed, keeping cells in their columns', () => {
    const rows = readFirstSheet(
      workbook(
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>inline &amp; &#1488;&#x5D1;</t></is></c></row>' +
          '<row r="2"><c r="B2"><v>-350</v></c><c r="C2" t="b"><v>1</v></c><c r="D2" s="3"/><c r="E2" t="s"><v>1</v></c></row>' +
          '<row r="3"/>' +
          '<row r="4"><c r="AA4" t="s"><v>2</v></c></row>',
      ),
    );
    expect(rows.slice(0, 3)).toEqual([['plain', '', 'inline & אב'], ['', '-350', 'TRUE', '', 'rich text'], []]);
    expect(rows[3]).toEqual([...Array<string>(26).fill(''), 'a\rb _x0041_']);
  });

  it('rejects a damaged file', () => {
    expect(errorCode(() => readFirstSheet(strToU8('PK\x03\x04 not really a zip')))).toBe('corrupt');
    expect(errorCode(() => readFirstSheet(workbook('<row r="1"><c r="A1" t="s"><v>9</v></c></row>')))).toBe('corrupt');
  });
});

function fixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
}

function errorCode(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof PayboxFileError ? error.code : `not a PayboxFileError: ${String(error)}`;
  }
  return undefined;
}

function indexOf(haystack: Uint8Array, needle: Uint8Array | undefined): number {
  if (!needle) throw new Error('nothing to look for');
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((byte, j) => haystack[i + j] === byte)) return i;
  }
  throw new Error('not found');
}

function utf16(text: string): Uint8Array {
  return Uint8Array.from([...text].flatMap((char) => [char.charCodeAt(0), 0]));
}

const NO_ENTRY = 0xffffffff;
type Links = { left?: number; right?: number; child?: number };

/** Rewrites directory links in a copy of a compound file whose directory sectors are contiguous. */
function relinkDirectory(file: Uint8Array, changes: [id: number, name: string, links: Links][]): Uint8Array {
  const out = file.slice();
  const view = new DataView(out.buffer);
  const sectorSize = 1 << view.getUint16(0x1e, true);
  const directory = (view.getUint32(0x30, true) + 1) * sectorSize;
  const field = { left: 0x44, right: 0x48, child: 0x4c };
  for (const [id, name, links] of changes) {
    const entry = directory + id * 128;
    expect(new TextDecoder('utf-16le').decode(out.subarray(entry, entry + name.length * 2))).toBe(name);
    for (const [link, value] of Object.entries(links)) {
      view.setUint32(entry + field[link as keyof Links], value, true);
    }
  }
  return out;
}
