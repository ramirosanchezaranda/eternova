/**
 * Cifrado de claves (RFC 7914), para donde no lo trae el sistema. Da lo mismo que el de Node, y tarda
 * más del triple: un navegador no trae ninguno que conteste en el momento.
 */
import { sha256 } from "./sha256.js";

function hmac(key: Uint8Array, data: Uint8Array): Uint8Array {
  const [inner, outer] = [new Uint8Array(64 + data.length), new Uint8Array(96)];
  inner.set(key.length > 64 ? sha256(key) : key);
  outer.set(inner.subarray(0, 64));
  for (let i = 0; i < 64; i++) { inner[i] ^= 0x36; outer[i] ^= 0x5c; }
  inner.set(data, 64);
  outer.set(sha256(inner), 64);
  return sha256(outer);
}

/** PBKDF2 con una sola vuelta. */
function stretch(password: Uint8Array, salt: Uint8Array, length: number): Uint8Array {
  const out = new Uint8Array(length);
  const block = new Uint8Array(salt.length + 4);
  block.set(salt);
  for (let at = 0, i = 1; at < length; at += 32, i++) {
    new DataView(block.buffer).setUint32(salt.length, i);
    out.set(hmac(password, block).subarray(0, length - at), at);
  }
  return out;
}

const T = new Int32Array(16);
/** to = Salsa20/8(a xor b), de a 16 números. */
function salsa(a: Int32Array, i: number, b: Int32Array, j: number, to: Int32Array, k: number): void {
  for (let n = 0; n < 16; n++) T[n] = a[i + n] ^ b[j + n];
  let [x0, x1, x2, x3, x4, x5, x6, x7, x8, x9, xa, xb, xc, xd, xe, xf] = T;
  for (let round = 0, t = 0; round < 4; round++) {
    t = x0 + xc | 0; x4 ^= t << 7 | t >>> 25; t = x4 + x0 | 0; x8 ^= t << 9 | t >>> 23; t = x8 + x4 | 0; xc ^= t << 13 | t >>> 19; t = xc + x8 | 0; x0 ^= t << 18 | t >>> 14;
    t = x5 + x1 | 0; x9 ^= t << 7 | t >>> 25; t = x9 + x5 | 0; xd ^= t << 9 | t >>> 23; t = xd + x9 | 0; x1 ^= t << 13 | t >>> 19; t = x1 + xd | 0; x5 ^= t << 18 | t >>> 14;
    t = xa + x6 | 0; xe ^= t << 7 | t >>> 25; t = xe + xa | 0; x2 ^= t << 9 | t >>> 23; t = x2 + xe | 0; x6 ^= t << 13 | t >>> 19; t = x6 + x2 | 0; xa ^= t << 18 | t >>> 14;
    t = xf + xb | 0; x3 ^= t << 7 | t >>> 25; t = x3 + xf | 0; x7 ^= t << 9 | t >>> 23; t = x7 + x3 | 0; xb ^= t << 13 | t >>> 19; t = xb + x7 | 0; xf ^= t << 18 | t >>> 14;
    t = x0 + x3 | 0; x1 ^= t << 7 | t >>> 25; t = x1 + x0 | 0; x2 ^= t << 9 | t >>> 23; t = x2 + x1 | 0; x3 ^= t << 13 | t >>> 19; t = x3 + x2 | 0; x0 ^= t << 18 | t >>> 14;
    t = x5 + x4 | 0; x6 ^= t << 7 | t >>> 25; t = x6 + x5 | 0; x7 ^= t << 9 | t >>> 23; t = x7 + x6 | 0; x4 ^= t << 13 | t >>> 19; t = x4 + x7 | 0; x5 ^= t << 18 | t >>> 14;
    t = xa + x9 | 0; xb ^= t << 7 | t >>> 25; t = xb + xa | 0; x8 ^= t << 9 | t >>> 23; t = x8 + xb | 0; x9 ^= t << 13 | t >>> 19; t = x9 + x8 | 0; xa ^= t << 18 | t >>> 14;
    t = xf + xe | 0; xc ^= t << 7 | t >>> 25; t = xc + xf | 0; xd ^= t << 9 | t >>> 23; t = xd + xc | 0; xe ^= t << 13 | t >>> 19; t = xe + xd | 0; xf ^= t << 18 | t >>> 14;
  }
  to[k] = T[0] + x0; to[k + 1] = T[1] + x1; to[k + 2] = T[2] + x2; to[k + 3] = T[3] + x3; to[k + 4] = T[4] + x4; to[k + 5] = T[5] + x5; to[k + 6] = T[6] + x6; to[k + 7] = T[7] + x7;
  to[k + 8] = T[8] + x8; to[k + 9] = T[9] + x9; to[k + 10] = T[10] + xa; to[k + 11] = T[11] + xb; to[k + 12] = T[12] + xc; to[k + 13] = T[13] + xd; to[k + 14] = T[14] + xe; to[k + 15] = T[15] + xf;
}

/** Mezcla 2r bloques: los pares quedan en la primera mitad y los impares en la segunda. */
function mix(from: Int32Array, i: number, to: Int32Array, k: number, r: number): void {
  let [last, at] = [from, i + (2 * r - 1) * 16];
  for (let n = 0; n < 2 * r; n++) {
    const place = k + ((n >> 1) + (n & 1) * r) * 16;
    salsa(last, at, from, i + n * 16, to, place);
    [last, at] = [to, place];
  }
}

export function scrypt(password: Uint8Array, salt: Uint8Array, length: number, { N, r, p }: { N: number; r: number; p: number }): Uint8Array {
  const size = 32 * r; // en números de 4 bytes
  const bytes = stretch(password, salt, p * size * 4);
  const view = new DataView(bytes.buffer);
  const [table, spare] = [new Int32Array(size * N), new Int32Array(size)];
  for (let part = 0; part < p; part++) {
    const x = Int32Array.from({ length: size }, (_, i) => view.getInt32((part * size + i) * 4, true));
    table.set(x);
    for (let i = 1; i < N; i++) mix(table, (i - 1) * size, table, i * size, r);
    mix(table, (N - 1) * size, x, 0, r);
    for (let i = 0; i < N; i++) {
      const from = (x[size - 16] & (N - 1)) * size;
      for (let n = 0; n < size; n++) spare[n] = x[n] ^ table[from + n];
      mix(spare, 0, x, 0, r);
    }
    x.forEach((n, i) => view.setInt32((part * size + i) * 4, n, true));
  }
  return stretch(password, bytes, length);
}
