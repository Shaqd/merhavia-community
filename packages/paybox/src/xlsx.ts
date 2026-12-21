import { strFromU8, unzipSync, type Unzipped } from 'fflate';
import { fail, PayboxFileError } from './errors';

// Reads the first worksheet of an .xlsx file as rows of cell text. Only cell values are read:
// numbers come back as Excel stores them (e.g. "-350"), and formatting is ignored. The XML is
// machine-written, so plain pattern matching is enough, and it runs in any JavaScript runtime.

export function isZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** Each row lists its cells by column, with '' for an empty cell. */
export function readFirstSheet(xlsx: Uint8Array): string[][] {
  let files: Unzipped;
  try {
    files = unzipSync(xlsx, { filter: (file) => file.name.startsWith('xl/') });
  } catch {
    throw corrupt('it is not a valid zip archive');
  }
  const read = (name: string) => {
    const file = files[name];
    return file && strFromU8(file);
  };

  const workbook = read('xl/workbook.xml') ?? fail(corrupt('it has no workbook'));
  const firstSheet = /<(?:\w+:)?sheet\b[^>]*>/.exec(workbook)?.[0] ?? fail(corrupt('it has no worksheets'));
  const relationId = /\s\w+:id="([^"]*)"/.exec(firstSheet)?.[1];
  const relations = read('xl/_rels/workbook.xml.rels') ?? '';
  const target = [...relations.matchAll(/<Relationship\b[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => tag.includes(` Id="${relationId}"`))
    .map((tag) => /\sTarget="([^"]*)"/.exec(tag)?.[1])[0];
  if (!target) throw corrupt('its first worksheet is missing');
  const sheet = read(target.startsWith('/') ? target.slice(1) : `xl/${target}`) ?? fail(corrupt('its first worksheet is missing'));

  const sharedStrings = [...(read('xl/sharedStrings.xml') ?? '').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(
    ([, item]) => richText(item ?? ''),
  );

  const rows: string[][] = [];
  for (const [, row] of sheet.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const cells: string[] = [];
    for (const [, attrs = '', body = ''] of (row ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const column = /\sr="([A-Z]+)\d+"/.exec(attrs)?.[1];
      const index = column ? columnIndex(column) : cells.length;
      while (cells.length < index) cells.push('');
      cells[index] = cellText(/\st="(\w+)"/.exec(attrs)?.[1], body, sharedStrings);
    }
    rows.push(cells);
  }
  return rows;
}

function cellText(type: string | undefined, body: string, sharedStrings: string[]): string {
  if (type === 'inlineStr') return richText(/<is>([\s\S]*?)<\/is>/.exec(body)?.[1] ?? '');
  const value = decodeXml(/<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '');
  if (type === 's') return sharedStrings[Number(value)] ?? fail(corrupt('a cell points to a missing string'));
  if (type === 'b') return value === '1' ? 'TRUE' : 'FALSE';
  return value;
}

/** The text of a string item: all its runs, without phonetic guides. */
function richText(xml: string): string {
  return [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)]
    .map(([, text]) => decodeXml(text ?? ''))
    .join('');
}

const NAMED_ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

function decodeXml(text: string): string {
  return (
    text
      .replace(/&(?:#(\d+)|#x([0-9a-fA-F]+)|(lt|gt|amp|quot|apos));/g, (_, dec, hex, name) =>
        name ? (NAMED_ENTITIES[name] ?? '') : String.fromCodePoint(parseInt(dec ?? hex, dec ? 10 : 16)),
      )
      // Excel escapes characters XML can't hold as _xHHHH_, and a literal "_x" as _x005F_x.
      .replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  );
}

function columnIndex(letters: string): number {
  return [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

function corrupt(reason: string): PayboxFileError {
  return new PayboxFileError('corrupt', `The spreadsheet is damaged: ${reason}.`);
}
