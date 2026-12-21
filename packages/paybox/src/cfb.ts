import { fail, PayboxFileError } from './errors';

// A minimal reader for OLE compound files (MS-CFB), the container that Office wraps around a
// password-protected file. It returns the streams directly under the root storage, which is all
// that decryption needs: EncryptionInfo and EncryptedPackage.

const SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const END_OF_CHAIN = 0xfffffffe;
const NO_ENTRY = 0xffffffff;
const DIRECTORY_ENTRY_SIZE = 128;
const STREAM_ENTRY = 2;

export function isCompoundFile(bytes: Uint8Array): boolean {
  return bytes.length >= 512 && SIGNATURE.every((byte, i) => bytes[i] === byte);
}

export function readRootStreams(bytes: Uint8Array): Map<string, Uint8Array> {
  const file = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (offset: number) => readU32(file, offset);
  const sectorSize = 1 << file.getUint16(0x1e, true);
  const miniSectorSize = 1 << file.getUint16(0x20, true);
  const miniStreamCutoff = u32(0x38);
  const sectorOffset = (sector: number) => (sector + 1) * sectorSize; // the header fills sector -1

  // The FAT's own sectors are listed in the header (first 109) and then in a chain of DIFAT sectors.
  const fatSectorCount = u32(0x2c);
  const fatSectors: number[] = [];
  for (let i = 0; i < 109 && fatSectors.length < fatSectorCount; i++) fatSectors.push(u32(0x4c + i * 4));
  const perDifatSector = sectorSize / 4 - 1; // the last slot points to the next DIFAT sector
  for (let difat = u32(0x44); fatSectors.length < fatSectorCount; ) {
    for (let i = 0; i < perDifatSector && fatSectors.length < fatSectorCount; i++) {
      fatSectors.push(u32(sectorOffset(difat) + i * 4));
    }
    difat = u32(sectorOffset(difat) + perDifatSector * 4);
  }
  const fat = fatSectors.flatMap((sector) =>
    Array.from({ length: sectorSize / 4 }, (_, i) => u32(sectorOffset(sector) + i * 4)),
  );

  const readChain = (start: number, next: number[], unit: number, source: (n: number) => Uint8Array) => {
    const parts: Uint8Array[] = [];
    for (let sector = start; sector !== END_OF_CHAIN; ) {
      if (parts.length > next.length) throw corrupt('a sector chain loops');
      parts.push(source(sector));
      sector = next[sector] ?? fail(corrupt('a sector chain leaves the file'));
    }
    return concat(parts, parts.length * unit);
  };
  const sector = (n: number) => bytes.subarray(sectorOffset(n), sectorOffset(n) + sectorSize);
  const readStream = (start: number, size: number) => readChain(start, fat, sectorSize, sector).subarray(0, size);

  const directory = readChain(u32(0x30), fat, sectorSize, sector);
  const entries = Array.from({ length: directory.length / DIRECTORY_ENTRY_SIZE }, (_, i) =>
    readEntry(directory.subarray(i * DIRECTORY_ENTRY_SIZE, (i + 1) * DIRECTORY_ENTRY_SIZE)),
  );
  const root = entries[0] ?? fail(corrupt('the directory is empty'));

  // Streams smaller than the cutoff live in the mini stream, which is the root entry's own stream.
  const miniStream = readStream(root.start, root.size);
  const miniFatBytes = u32(0x3c) === END_OF_CHAIN ? new Uint8Array() : readStream(u32(0x3c), u32(0x40) * sectorSize);
  const miniFatView = new DataView(miniFatBytes.buffer, miniFatBytes.byteOffset, miniFatBytes.byteLength);
  const miniFat = Array.from({ length: miniFatBytes.length / 4 }, (_, i) => readU32(miniFatView, i * 4));
  const miniSector = (n: number) => miniStream.subarray(n * miniSectorSize, (n + 1) * miniSectorSize);

  // The root's children form a tree linked by left and right sibling ids.
  const streams = new Map<string, Uint8Array>();
  const pending = [root.child];
  const seen = new Set<number>();
  while (pending.length > 0) {
    const id = pending.pop() ?? NO_ENTRY;
    if (id === NO_ENTRY || seen.has(id)) continue;
    seen.add(id);
    const entry = entries[id] ?? fail(corrupt('a directory entry is missing'));
    pending.push(entry.left, entry.right);
    if (entry.type !== STREAM_ENTRY) continue;
    const data =
      entry.size < miniStreamCutoff
        ? readChain(entry.start, miniFat, miniSectorSize, miniSector).subarray(0, entry.size)
        : readStream(entry.start, entry.size);
    if (data.length < entry.size) throw corrupt(`stream ${entry.name} is cut short`);
    streams.set(entry.name, data);
  }
  return streams;
}

function readEntry(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const nameBytes = Math.max(0, Math.min(64, view.getUint16(0x40, true)) - 2); // the length counts a closing null
  return {
    name: new TextDecoder('utf-16le').decode(bytes.subarray(0, nameBytes)),
    type: view.getUint8(0x42),
    left: readU32(view, 0x44),
    right: readU32(view, 0x48),
    child: readU32(view, 0x4c),
    start: readU32(view, 0x74),
    size: readU32(view, 0x78), // the high 32 bits are unused in practice, and garbage in version 3 files
  };
}

function readU32(view: DataView, offset: number): number {
  if (offset + 4 > view.byteLength) throw corrupt('it points past the end of the file');
  return view.getUint32(offset, true);
}

function concat(parts: Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out.subarray(0, offset);
}

function corrupt(reason: string): PayboxFileError {
  return new PayboxFileError('corrupt', `The file's container is damaged: ${reason}.`);
}
