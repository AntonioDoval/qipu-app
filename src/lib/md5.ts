// MD5 fingerprint of a file, written out (RFC 1321) because browsers do not offer MD5.
// Google Drive keeps an MD5 for every file it stores, so a PDF on this computer can be compared
// with the PDFs already in Drive without downloading them. (A fingerprint, not for security.)

const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);

class Md5 {
  private h = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]);
  private block = new Uint8Array(64);
  private filled = 0;
  private length = 0; // bytes
  private words = new Uint32Array(16);

  update(bytes: Uint8Array): void {
    this.length += bytes.length;
    let i = 0;
    if (this.filled) {
      const take = Math.min(64 - this.filled, bytes.length);
      this.block.set(bytes.subarray(0, take), this.filled);
      this.filled += take;
      i = take;
      if (this.filled < 64) return;
      this.compress(this.block, 0);
      this.filled = 0;
    }
    for (; i + 64 <= bytes.length; i += 64) this.compress(bytes, i);
    if (i < bytes.length) {
      this.block.set(bytes.subarray(i));
      this.filled = bytes.length - i;
    }
  }

  digest(): string {
    const bits = this.length * 8;
    const pad = new Uint8Array((this.filled < 56 ? 56 : 120) - this.filled + 8);
    pad[0] = 0x80;
    const n = pad.length;
    // Length in bits, little-endian, 64 bits.
    for (let b = 0; b < 8; b++) pad[n - 8 + b] = Math.floor(bits / 2 ** (8 * b)) & 0xff;
    this.length -= pad.length; // padding does not count
    this.update(pad);
    let hex = '';
    for (const word of this.h) for (let b = 0; b < 4; b++) hex += ((word >>> (8 * b)) & 0xff).toString(16).padStart(2, '0');
    return hex;
  }

  private compress(bytes: Uint8Array, at: number): void {
    const M = this.words;
    for (let j = 0; j < 16; j++) {
      const o = at + j * 4;
      M[j] = bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24);
    }
    let [a, b, c, d] = this.h;
    for (let j = 0; j < 64; j++) {
      let f: number;
      let g: number;
      if (j < 16) {
        f = (b & c) | (~b & d);
        g = j;
      } else if (j < 32) {
        f = (d & b) | (~d & c);
        g = (5 * j + 1) % 16;
      } else if (j < 48) {
        f = b ^ c ^ d;
        g = (3 * j + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * j) % 16;
      }
      const x = (a + f + K[j] + M[g]) | 0;
      a = d;
      d = c;
      c = b;
      b = (b + ((x << S[j]) | (x >>> (32 - S[j])))) | 0;
    }
    this.h[0] = (this.h[0] + a) | 0;
    this.h[1] = (this.h[1] + b) | 0;
    this.h[2] = (this.h[2] + c) | 0;
    this.h[3] = (this.h[3] + d) | 0;
  }
}

/** MD5 of some bytes, as 32 lowercase hex characters (Drive's md5Checksum). */
export function md5Bytes(bytes: Uint8Array): string {
  const m = new Md5();
  m.update(bytes);
  return m.digest();
}

/** MD5 of a file, read in slices so a large book does not have to sit in memory twice. */
export async function md5File(file: Blob): Promise<string> {
  const m = new Md5();
  const SLICE = 8 * 1024 * 1024;
  for (let at = 0; at < file.size; at += SLICE) m.update(new Uint8Array(await file.slice(at, at + SLICE).arrayBuffer()));
  return m.digest();
}
