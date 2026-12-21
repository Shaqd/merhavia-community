export type PayboxFileErrorCode =
  /** Not an .xlsx file, encrypted or plain. An old .xls lands here too. */
  | 'unsupported-format'
  | 'wrong-password'
  /** Encrypted, but not with the Agile AES/SHA-512 settings that Excel and Paybox use. */
  | 'unsupported-encryption'
  | 'corrupt';

export class PayboxFileError extends Error {
  readonly code: PayboxFileErrorCode;

  constructor(code: PayboxFileErrorCode, message: string) {
    super(message);
    this.name = 'PayboxFileError';
    this.code = code;
  }
}

/** Throws from an expression, e.g. `value ?? fail(error)`. */
export function fail(error: Error): never {
  throw error;
}
