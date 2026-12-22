// Just enough cryptography to keep a room private on public servers. The browser's own crypto.subtle is missing on plain
// http pages (a game served in a home network), so this brings its own: SHA-256, a sealed box, and the curve secp256k1
// for agreeing on a key and for signing Nostr messages.
import { toBytes } from './codec'

const K = new Uint32Array(64), H0 = new Uint32Array(8), W = new Uint32Array(64)
{ // The constants are the first digits of the roots of the first 64 primes.
  let n = 0; const root = (p: number, k: bigint) => { let lo = 0n, hi = 1n << 40n; const t = BigInt(p) << 32n * k; while (hi - lo > 1n) { const m = lo + hi >> 1n; if ((k === 2n ? m * m : m * m * m) <= t) lo = m; else hi = m } return Number(lo & 0xffffffffn) }
  for (let p = 2; n < 64; p++) { let prime = true; for (let q = 2; q * q <= p; q++) if (p % q === 0) prime = false; if (prime) { if (n < 8) H0[n] = root(p, 2n); K[n++] = root(p, 3n) } }
}
export function sha256(...parts: Uint8Array[]): Uint8Array {
  let len = 0; for (const p of parts) len += p.length
  const m = new Uint8Array((len + 72 >> 6) << 6), v = new DataView(m.buffer), h = H0.slice(); let at = 0
  for (const p of parts) { m.set(p, at); at += p.length } m[len] = 128; v.setUint32(m.length - 8, Math.floor(len / 536870912)); v.setUint32(m.length - 4, len << 3)
  for (let o = 0; o < m.length; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = v.getUint32(o + i * 4)
    for (let i = 16; i < 64; i++) { const a = W[i - 15], b = W[i - 2]; W[i] = W[i - 16] + W[i - 7] + ((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ a >>> 3) + ((b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ b >>> 10) }
    let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7]
    for (let i = 0; i < 64; i++) {
      const t = k + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[i] + W[i] | 0, u = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0
      k = g; g = f; f = e; e = d + t | 0; d = c; c = b; b = a; a = t + u | 0
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k
  }
  const out = new Uint8Array(32), ov = new DataView(out.buffer); for (let i = 0; i < 8; i++) ov.setUint32(i * 4, h[i]); return out
}
export function hmac(key: Uint8Array, data: Uint8Array) { const i = new Uint8Array(64).fill(54), o = new Uint8Array(64).fill(92); for (let n = 0; n < key.length; n++) { i[n] ^= key[n]; o[n] ^= key[n] } return sha256(o, sha256(i, data)) }
export const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))
/** Slow on purpose: makes trying every room code expensive. */
export function stretch(text: string, rounds = 15000) { let k = sha256(toBytes(text)); for (let i = 0; i < rounds; i++) k = sha256(k); return k }

/** Encrypts and signs. Only someone with the same key can read it or make one. */
export function seal(key: Uint8Array, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(24 + data.length), nonce = random(12); out.set(nonce); out.set(data, 24); stream(key, nonce, out.subarray(24))
  out.set(hmac(key, sha256(nonce, out.subarray(24))).subarray(0, 12), 12); return out
}
/** The contents, or null if it was not sealed with this key. */
export function open(key: Uint8Array, box: Uint8Array): Uint8Array | null {
  if (box.length < 24) return null
  const nonce = box.slice(0, 12), out = box.slice(24), mac = hmac(key, sha256(nonce, out)); let bad = 0; for (let i = 0; i < 12; i++) bad |= mac[i] ^ box[12 + i]
  if (bad) return null; stream(key, nonce, out); return out
}
function stream(key: Uint8Array, nonce: Uint8Array, data: Uint8Array) { const n = new Uint8Array(4); for (let o = 0; o < data.length; o += 32) { new DataView(n.buffer).setUint32(0, o); const b = sha256(key, nonce, n); for (let i = 0; i < 32 && o + i < data.length; i++) data[o + i] ^= b[i] } }

// ---- secp256k1 ----
type Point = [bigint, bigint, bigint] // x / z², y / z³
const P = (1n << 256n) - 4294968273n, N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n
const G: Point = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n, 1n]
const mod = (a: bigint, m = P) => { const r = a % m; return r < 0n ? r + m : r }
function invert(a: bigint, m = P) { let r0 = m, r1 = mod(a, m), t0 = 0n, t1 = 1n; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [t0, t1] = [t1, t0 - q * t1] } return mod(t0, m) }
function twice([x, y, z]: Point): Point { const a = mod(x * x), b = mod(y * y), c = mod(b * b), d = mod(2n * ((x + b) * (x + b) - a - c)), e = 3n * a, x3 = mod(e * e - 2n * d); return [x3, mod(e * (d - x3) - 8n * c), mod(2n * y * z)] }
function plus(p: Point, q: Point): Point {
  if (!p[2]) return q; if (!q[2]) return p
  const zz = mod(p[2] * p[2]), ww = mod(q[2] * q[2]), u = mod(p[0] * ww), h = mod(q[0] * zz - u), s = mod(p[1] * ww * q[2]), r = mod(q[1] * zz * p[2] - s)
  if (!h) return r ? [0n, 1n, 0n] : twice(p)
  const hh = mod(h * h), hhh = mod(h * hh), v = mod(u * hh), x = mod(r * r - hhh - 2n * v); return [x, mod(r * (v - x) - s * hhh), mod(p[2] * q[2] * h)]
}
function times(p: Point, k: bigint): [bigint, bigint] { let r: Point = [0n, 1n, 0n]; for (const bit of k.toString(2)) { r = twice(r); if (bit === '1') r = plus(r, p) } const i = invert(r[2]), ii = mod(i * i); return [mod(r[0] * ii), mod(r[1] * ii * i)] }
function power(b: bigint, e: bigint) { let r = 1n; while (e) { if (e & 1n) r = mod(r * b); b = mod(b * b); e >>= 1n } return r }
const toInt = (b: Uint8Array) => { let v = 0n; for (const x of b) v = v << 8n | BigInt(x); return v }
const from = (v: bigint) => { const b = new Uint8Array(32); for (let i = 31; i >= 0; i--) { b[i] = Number(v & 255n); v >>= 8n } return b }
const tagged = (tag: string, ...m: Uint8Array[]) => { const t = sha256(toBytes(tag)); return sha256(t, t, ...m) }

/** A pair of keys for one visit. Nothing about the player is in it. */
export class Keys {
  private d: bigint
  /** 32 bytes to give away. */ readonly pub: Uint8Array
  constructor(secret = random(32)) { let d = mod(toInt(secret), N - 1n) + 1n; const p = times(G, d); if (p[1] & 1n) d = N - d; this.d = d; this.pub = from(p[0]) }
  /** A secret only the two of us can work out, even if everything we sent was overheard. */
  shared(other: Uint8Array): Uint8Array { const x = toInt(other), c = mod(x * x * x + 7n), y = power(c, P + 1n >> 2n); if (x >= P || mod(y * y) !== c) throw new Error('not a key'); return sha256(from(times([x, y, 1n], this.d)[0])) }
  /** Signs 32 bytes (BIP 340). */
  sign(m: Uint8Array): Uint8Array {
    let k = mod(toInt(tagged('BIP0340/nonce', from(this.d ^ toInt(tagged('BIP0340/aux', random(32)))), this.pub, m)), N); const [rx, ry] = times(G, k); if (ry & 1n) k = N - k
    const e = mod(toInt(tagged('BIP0340/challenge', from(rx), this.pub, m)), N), out = new Uint8Array(64); out.set(from(rx)); out.set(from(mod(k + e * this.d, N)), 32); return out
  }
}
