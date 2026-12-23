// Fewer triangles for the bodies of real/: node thin.mjs <body without ending> <triangles near> <middle> <far>. Writes <body>.low.json and .low.bin: which triangles each piece keeps on each level.
import fs from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
await MeshoptSimplifier.ready
/** Fewer triangles; faces keep three times their share. x: { n, pos, nrm, uv, idx, head }. */
export function thinned(x, want, error, lvl) {
  if (x.idx.length <= want * 3) return x.idx; const n = x.n, big = new Float32Array(n * 3), s = 5, at = new Float32Array(n * s); for (let i = 0; i < n; i++) { const k = 1 + (lvl ? 0.5 : 1.1) * x.head[i]; for (let c = 0; c < 3; c++) { big[i * 3 + c] = x.pos[i * 3 + c] * k; at[i * s + c] = x.nrm[i * 3 + c] } at[i * s + 3] = x.uv[i * 2]; at[i * s + 4] = x.uv[i * 2 + 1] }
  const w = [0.35, 0.12, 0.05][lvl], u = [0.6, 0.25, 0.05][lvl], [idx] = MeshoptSimplifier.simplifyWithAttributes(x.idx, big, 3, at, s, [w, w, w, u, u], null, Math.max(12, Math.round(want)) * 3, error, lvl ? ['Prune', 'Permissive'] : ['Prune']); if (idx.length > want * 4.2 && error < 1) return thinned(x, want, error * 4, Math.max(1, lvl)); return idx.length ? idx : x.idx.slice(0, 3)
}
/** How many triangles each piece gets on a level. */
export function shares(all, want) { const cut = all.filter((x) => x.sheet).reduce((s, x) => s + x.idx.length / 3, 0), hair = Math.min(cut, want * 0.34), share = (x) => x.detail * x.idx.length / 3 * (1 + 0.5 * x.head.reduce((a, b) => a + b, 0) / x.n) ** 1 / (x.dense ?? 1), sum = [0, 1].map((k) => all.filter((x) => x.sheet === k).reduce((s, x) => s + share(x), 0)); return all.map((x) => share(x) / sum[x.sheet] * (x.sheet ? hair : want - hair)) }
if (process.argv[1]?.endsWith('thin.mjs')) {
  const [, , body, ...want] = process.argv, j = JSON.parse(fs.readFileSync(body + '.json')), buf = fs.readFileSync(body + '.bin'), A = ([o, n, t]) => { const C = { f4: Float32Array, u4: Uint32Array, u2: Uint16Array }[t]; return new C(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + n * C.BYTES_PER_ELEMENT)) }
  const parts = j.parts.map((p) => ({ ...p, pos: A(p.pos), nrm: A(p.nrm), uv: A(p.uv), idx: A(p.idx), head: A(p.head) })), out = Object.fromEntries(parts.map((p) => [p.name, []])), blob = []; let off = 0
  want.map(Number).forEach((w, lvl) => { const all = parts.filter((x) => lvl < 2 || !/tongue|teeth|fangs|eyelash/.test(x.name)), s = shares(all, w); for (const x of parts) { const i = all.indexOf(x), idx = i < 0 ? new Uint32Array(0) : thinned(x, s[i], [0.01, 0.05, 0.3][lvl], lvl); out[x.name].push([off, idx.length]); blob.push(Buffer.from(Uint32Array.from(idx).buffer)); off += idx.length * 4 } })
  fs.writeFileSync(body + '.low.json', JSON.stringify(out)); fs.writeFileSync(body + '.low.bin', Buffer.concat(blob))
}
