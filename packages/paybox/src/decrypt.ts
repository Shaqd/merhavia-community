import { cbc } from '@noble/ciphers/aes.js';
import { equalBytes } from '@noble/ciphers/utils.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha512 } from '@noble/hashes/sha2.js';
import { concatBytes } from '@noble/hashes/utils.js';
import { readRootStreams } from './cfb';
import { fail, PayboxFileError } from './errors';

// Decrypts a password-protected Office file that uses Agile encryption (MS-OFFCRYPTO 2.3.4.10 to
// 2.3.4.15), as Excel does by default. Paybox exports use AES-256 and SHA-512 with 100,000 spin
// rounds, so this supports AES in CBC mode with SHA-512 only.

/** Whether the encrypted package matches the HMAC stored with it. */
export type Integrity = 'ok' | 'mismatch' | 'missing';

const SEGMENT_SIZE = 4096;

// Fixed values from the spec, one per key derived from the password and for the HMAC key and value.
const VERIFIER_INPUT_BLOCK = hex('fea7d2763b4b9e79');
const VERIFIER_HASH_BLOCK = hex('d7aa0f6d3061344e');
const KEY_VALUE_BLOCK = hex('146e0be7abacd0d6');
const HMAC_KEY_BLOCK = hex('5fb2ad010cb9e1f6');
const HMAC_VALUE_BLOCK = hex('a0677f02b22c8433');

export function decryptAgile(file: Uint8Array, password: string): { data: Uint8Array; integrity: Integrity } {
  const streams = readRootStreams(file);
  const info = streams.get('EncryptionInfo');
  const pkg = streams.get('EncryptedPackage');
  if (!info || !pkg) {
    throw new PayboxFileError('unsupported-format', 'This is an Office file, but not a password-protected .xlsx.');
  }
  const { keyData, passwordKey, dataIntegrity } = parseEncryptionInfo(info);

  // The password key: hash the salted password, then rehash it spinCount times.
  let hash = sha512(concatBytes(passwordKey.salt, utf16le(password)));
  const round = new Uint8Array(4 + hash.length);
  const roundView = new DataView(round.buffer);
  for (let i = 0; i < passwordKey.spinCount; i++) {
    roundView.setUint32(0, i, true);
    round.set(hash, 4);
    hash = sha512(round);
  }
  const keyBytes = passwordKey.keyBits / 8;
  const derive = (block: Uint8Array) => fit(sha512(concatBytes(hash, block)), keyBytes);
  const iv = fit(passwordKey.salt, passwordKey.blockSize);

  const verifierInput = fit(aesCbc(derive(VERIFIER_INPUT_BLOCK), iv, passwordKey.encryptedVerifierHashInput), passwordKey.saltSize);
  const verifierHash = fit(aesCbc(derive(VERIFIER_HASH_BLOCK), iv, passwordKey.encryptedVerifierHashValue), passwordKey.hashSize);
  if (!equalBytes(sha512(verifierInput), verifierHash)) {
    throw new PayboxFileError('wrong-password', 'The password is wrong.');
  }
  const secretKey = fit(aesCbc(derive(KEY_VALUE_BLOCK), iv, passwordKey.encryptedKeyValue), keyData.keyBits / 8);

  // The package is its decrypted size, then 4096-byte segments, each with an IV made from its index.
  if (pkg.length < 8) throw corrupt('the encrypted package is empty');
  const size = Number(new DataView(pkg.buffer, pkg.byteOffset, 8).getBigUint64(0, true));
  const paddedSize = Math.ceil(size / 16) * 16;
  const encrypted = pkg.subarray(8, 8 + paddedSize);
  if (encrypted.length < paddedSize) throw corrupt('the encrypted package is cut short');
  const data = new Uint8Array(encrypted.length);
  const index = new Uint8Array(4);
  for (let offset = 0; offset < encrypted.length; offset += SEGMENT_SIZE) {
    new DataView(index.buffer).setUint32(0, offset / SEGMENT_SIZE, true);
    const segmentIv = fit(sha512(concatBytes(keyData.salt, index)), keyData.blockSize);
    data.set(aesCbc(secretKey, segmentIv, encrypted.subarray(offset, offset + SEGMENT_SIZE)), offset);
  }

  let integrity: Integrity = 'missing';
  if (dataIntegrity) {
    const hmacIv = (block: Uint8Array) => fit(sha512(concatBytes(keyData.salt, block)), keyData.blockSize);
    const hmacKey = fit(aesCbc(secretKey, hmacIv(HMAC_KEY_BLOCK), dataIntegrity.encryptedHmacKey), keyData.hashSize);
    const expected = fit(aesCbc(secretKey, hmacIv(HMAC_VALUE_BLOCK), dataIntegrity.encryptedHmacValue), keyData.hashSize);
    integrity = equalBytes(hmac(sha512, hmacKey, pkg), expected) ? 'ok' : 'mismatch';
  }
  return { data: data.subarray(0, size), integrity };
}

function parseEncryptionInfo(info: Uint8Array) {
  const view = new DataView(info.buffer, info.byteOffset, info.byteLength);
  const version = `${view.getUint16(0, true)}.${view.getUint16(2, true)}`;
  if (version !== '4.4') {
    throw new PayboxFileError('unsupported-encryption', `Encryption version ${version} is not Agile encryption.`);
  }
  const xml = new TextDecoder().decode(info.subarray(8));
  const keyData = attributes(xml, 'keyData') ?? fail(corrupt('EncryptionInfo has no keyData'));
  const passwordEncryptor =
    /<(?:\w+:)?keyEncryptor\b[^>]*uri="http:\/\/schemas\.microsoft\.com\/office\/2006\/keyEncryptor\/password"[^>]*>([\s\S]*?)<\/(?:\w+:)?keyEncryptor>/.exec(
      xml,
    )?.[1] ?? fail(new PayboxFileError('unsupported-encryption', 'The file is not protected by a password.'));
  const passwordKey = attributes(passwordEncryptor, 'encryptedKey') ?? fail(corrupt('EncryptionInfo has no encryptedKey'));
  const dataIntegrity = attributes(xml, 'dataIntegrity');

  for (const params of [keyData, passwordKey]) {
    const scheme = `${params.cipherAlgorithm}-${params.keyBits} ${params.cipherChaining} ${params.hashAlgorithm}`;
    if (
      params.cipherAlgorithm !== 'AES' ||
      !['128', '192', '256'].includes(params.keyBits ?? '') ||
      params.cipherChaining !== 'ChainingModeCBC' ||
      params.hashAlgorithm !== 'SHA512' ||
      params.blockSize !== '16' ||
      params.hashSize !== '64'
    ) {
      throw new PayboxFileError('unsupported-encryption', `Encryption ${scheme} is not supported.`);
    }
  }
  const number = (params: Record<string, string>, name: string) => Number(params[name] ?? NaN);
  const base64 = (params: Record<string, string>, name: string) => fromBase64(params[name] ?? '');
  return {
    keyData: {
      salt: base64(keyData, 'saltValue'),
      keyBits: number(keyData, 'keyBits'),
      blockSize: number(keyData, 'blockSize'),
      hashSize: number(keyData, 'hashSize'),
    },
    passwordKey: {
      salt: base64(passwordKey, 'saltValue'),
      saltSize: number(passwordKey, 'saltSize'),
      spinCount: number(passwordKey, 'spinCount'),
      keyBits: number(passwordKey, 'keyBits'),
      blockSize: number(passwordKey, 'blockSize'),
      hashSize: number(passwordKey, 'hashSize'),
      encryptedVerifierHashInput: base64(passwordKey, 'encryptedVerifierHashInput'),
      encryptedVerifierHashValue: base64(passwordKey, 'encryptedVerifierHashValue'),
      encryptedKeyValue: base64(passwordKey, 'encryptedKeyValue'),
    },
    dataIntegrity: dataIntegrity && {
      encryptedHmacKey: base64(dataIntegrity, 'encryptedHmacKey'),
      encryptedHmacValue: base64(dataIntegrity, 'encryptedHmacValue'),
    },
  };
}

/** The attributes of the first element with this local name, whatever its namespace prefix. */
function attributes(xml: string, element: string): Record<string, string> | undefined {
  const tag = new RegExp(`<(?:\\w+:)?${element}\\b([^>]*)>`).exec(xml)?.[1];
  if (tag === undefined) return undefined;
  return Object.fromEntries([...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
}

function aesCbc(key: Uint8Array, iv: Uint8Array, data: Uint8Array): Uint8Array {
  if (data.length === 0 || data.length % 16 !== 0) throw corrupt('an encrypted value has the wrong length');
  return cbc(key, iv, { disablePadding: true }).decrypt(data);
}

/** Cuts to length, or pads with 0x36 as the spec says. */
function fit(bytes: Uint8Array, length: number): Uint8Array {
  if (bytes.length >= length) return bytes.slice(0, length);
  const out = new Uint8Array(length).fill(0x36);
  out.set(bytes);
  return out;
}

function utf16le(text: string): Uint8Array {
  const out = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    out[2 * i] = unit & 0xff;
    out[2 * i + 1] = unit >> 8;
  }
  return out;
}

function fromBase64(text: string): Uint8Array {
  try {
    return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
  } catch {
    throw corrupt('EncryptionInfo has a value that is not base64');
  }
}

function hex(text: string): Uint8Array {
  return Uint8Array.from(text.match(/../g) ?? [], (byte) => parseInt(byte, 16));
}

function corrupt(reason: string): PayboxFileError {
  return new PayboxFileError('corrupt', `The encrypted file is damaged: ${reason}.`);
}
