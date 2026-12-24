// The files inside an exported .xlsx (a zip), by name, for tests that read what a workbook really contains.
import { inflateRawSync } from 'node:zlib';

const CENTRAL_ENTRY = 0x02014b50;

export function unzip(archive: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  for (let at = 0; at < archive.length - 4; at += 1) {
    if (archive.readUInt32LE(at) !== CENTRAL_ENTRY) continue;
    const [size, nameLength] = [archive.readUInt32LE(at + 20), archive.readUInt16LE(at + 28)];
    const start = archive.readUInt32LE(at + 42);
    const name = archive.toString('utf8', at + 46, at + 46 + nameLength);
    const from = start + 30 + archive.readUInt16LE(start + 26) + archive.readUInt16LE(start + 28);
    const packed = archive.subarray(from, from + size);
    const stored = archive.readUInt16LE(at + 10) === 0;
    files.set(name, (stored ? packed : inflateRawSync(packed)).toString('utf8'));
  }
  return files;
}
