// Draws a QR code for a link: bytes, error correction M, versions 1 to 10 (up to 213 letters).
const BLOCKS: [ecc: number, blocks: number, data: number][] = [[10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27], [18, 4, 31], [22, 4, 38], [22, 5, 36], [26, 5, 43]] // data bytes of the shorter blocks
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346], ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]
const EXP = new Uint8Array(512), LOG = new Uint8Array(256); { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x > 127 ? 0x11d : 0) } }
const mul = (a: number, b: number) => a && b ? EXP[LOG[a] + LOG[b]] : 0
/** What is left of a division by the generator polynomial: the correction bytes. */
function correct(data: number[], n: number): number[] {
  let gen = [1]; for (let i = 0; i < n; i++) { const next = new Array(gen.length + 1).fill(0); gen.forEach((c, k) => { next[k] ^= c; next[k + 1] ^= mul(c, EXP[i]) }); gen = next }
  const r = new Array(n).fill(0); for (const d of data) { const f = d ^ r.shift()!; r.push(0); for (let i = 0; i < n; i++) r[i] ^= mul(gen[i + 1], f) } return r
}
/** The squares of the code, dark ones true. */
export function qrCode(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)]; let v = 1; const room = (v: number) => TOTAL[v - 1] - BLOCKS[v - 1][0] * BLOCKS[v - 1][1]
  while (v <= 10 && bytes.length + (v > 9 ? 3 : 2) > room(v)) v++; if (v > 10) throw new Error(`The link is too long for a QR code: ${bytes.length} letters.`)
  // The text as bits, filled up to size, cut into blocks, with correction bytes, and interleaved.
  const bits: number[] = [], put = (x: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push(x >> i & 1) }, size = room(v); put(4, 4); put(bytes.length, v > 9 ? 16 : 8); for (const b of bytes) put(b, 8); put(0, Math.min(4, size * 8 - bits.length)); while (bits.length % 8) bits.push(0)
  const data: number[] = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let p = 0xec; data.length < size; p ^= 0xfd) data.push(p)
  const [ecc, count, short] = BLOCKS[v - 1], parts: number[][] = [], checks: number[][] = [], longer = size - short * count; for (let i = 0, at = 0; i < count; i++) { const n = short + (i >= count - longer ? 1 : 0); parts.push(data.slice(at, at += n)); checks.push(correct(parts[i], ecc)) }
  const all: number[] = []; for (let i = 0; i <= short; i++) for (const p of parts) if (i < p.length) all.push(p[i]); for (let i = 0; i < ecc; i++) for (const c of checks) all.push(c[i])
  // The fixed patterns.
  const n = v * 4 + 17, m: number[][] = Array.from({ length: n }, () => new Array(n).fill(-1)), set = (x: number, y: number, d: boolean | number) => { if (x >= 0 && y >= 0 && x < n && y < n) m[y][x] = +d }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const r = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, r !== 2 && r !== 4) }
  const al = ALIGN[v - 1]; for (const y of al) for (const x of al) if (m[y][x] < 0) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) set(x + a, y + b, Math.max(Math.abs(a), Math.abs(b)) !== 1)
  for (let i = 8; i < n - 8; i++) { m[6][i] = m[i][6] = +(i % 2 === 0) } set(8, n - 8, 1)
  const format = (mask: number) => { let r = mask; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; const f = (mask << 10 | r) ^ 0x5412, bit = (i: number) => f >> i & 1; for (let i = 0; i < 6; i++) { set(8, i, bit(i)); set(5 - i, 8, bit(i + 9)) } set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i)) }
  format(0); if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1f25; const f = v << 12 | r; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = Math.floor(i / 3); set(a, b, f >> i & 1); set(b, a, f >> i & 1) } }
  // The data goes up and down in columns two wide.
  const free: [number, number][] = []; for (let x = n - 1, up = true; x > 0; x -= 2, up = !up) { if (x === 6) x--; for (let k = 0; k < n; k++) { const y = up ? n - 1 - k : k; for (const c of [x, x - 1]) if (m[y][c] < 0) free.push([c, y]) } }
  const MASKS = [(x: number, y: number) => (x + y) % 2, (_: number, y: number) => y % 2, (x: number) => x % 3, (x: number, y: number) => (x + y) % 3, (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x: number, y: number) => x * y % 2 + x * y % 3, (x: number, y: number) => (x * y % 2 + x * y % 3) % 2, (x: number, y: number) => ((x + y) % 2 + x * y % 3) % 2]
  let best: number[][] = m, low = Infinity
  for (let k = 0; k < 8; k++) { format(k); free.forEach(([x, y], i) => { m[y][x] = (all[i >> 3] >> 7 - (i & 7) & 1) ^ +(MASKS[k](x, y) === 0) }); const p = ugly(m); if (p < low) { low = p; best = m.map((r) => [...r]) } }
  return best.map((r) => r.map((d) => d === 1))
}
/** How hard it is to read: long runs, blocks, patterns that look like corners, too dark or too light. */
function ugly(m: number[][]): number {
  const n = m.length; let p = 0, dark = 0
  for (const at of [(i: number, k: number) => m[i][k], (i: number, k: number) => m[k][i]]) for (let i = 0; i < n; i++) { let run = 1, line = ''; for (let k = 0; k < n; k++) { line += at(i, k); if (k && at(i, k) === at(i, k - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++ } else run = 1 } for (let k = line.indexOf('1011101'); k >= 0; k = line.indexOf('1011101', k + 1)) if (/^0000$/.test(line.slice(k - 4 < 0 ? 0 : k - 4, k)) || /^0000/.test(line.slice(k + 7))) p += 40 }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { dark += m[y][x]; if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3 }
  return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10
}
/** The code as an SVG picture, with the quiet edge that readers need. */
export function qrSvg(text: string): string { const q = qrCode(text), n = q.length + 8; let d = ''; q.forEach((r, y) => r.forEach((on, x) => { if (on && !r[x - 1]) { let w = 1; while (r[x + w]) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z` } })); return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path fill="#fff" d="M0 0h${n}v${n}h-${n}z"/><path fill="#000" d="${d}"/></svg>` }
