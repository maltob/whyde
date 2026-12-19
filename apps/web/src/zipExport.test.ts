import { describe, it, expect } from 'vitest';
import { createZipBytes, crc32 } from './zipExport.js';

describe('zipExport', () => {
  it('computes standard IEEE 802.3 CRC-32 checksum', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(crc32(bytes)).toBe(0xcbf43926);
  });

  it('builds a valid PKZIP archive containing multiple nested files', () => {
    const zip = createZipBytes([
      { path: 'src/main.py', content: 'print("hello")\n' },
      { path: 'data/scores.csv', content: 'Alice,95\nBob,88\n' },
    ]);

    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    // Starts with Local File Header signature PK\x03\x04
    expect(view.getUint32(0, true)).toBe(0x04034b50);

    // Ends with End of Central Directory signature PK\x05\x06 (last 22 bytes)
    const eocdOffset = zip.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    // Total entries = 2
    expect(view.getUint16(eocdOffset + 10, true)).toBe(2);

    // Verify embedded filenames and file contents are present in the store archive
    const text = new TextDecoder().decode(zip);
    expect(text).toContain('src/main.py');
    expect(text).toContain('print("hello")');
    expect(text).toContain('data/scores.csv');
    expect(text).toContain('Alice,95');
  });
});
