import { isCompoundFile } from './cfb';
import { decryptAgile, type Integrity } from './decrypt';
import { PayboxFileError } from './errors';
import { isZip, readFirstSheet } from './xlsx';

export { PayboxFileError, type PayboxFileErrorCode } from './errors';

// Reads a Paybox export in the browser. The file and its password never leave the device.

export type Spreadsheet = {
  rows: string[][];
  integrity: Integrity | 'not-encrypted';
};

/** Opens an .xlsx file, decrypting it first if it is password-protected. */
export function openSpreadsheet(file: Uint8Array, password: string): Spreadsheet {
  if (isZip(file)) return { rows: readFirstSheet(file), integrity: 'not-encrypted' };
  if (!isCompoundFile(file)) throw new PayboxFileError('unsupported-format', 'This is not an .xlsx file.');
  const { data, integrity } = decryptAgile(file, password);
  return { rows: readFirstSheet(data), integrity };
}
