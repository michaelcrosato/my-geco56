// Reads a SoundFont 2 file and plays single notes of it into samples.
import fs from 'node:fs'
const cents = (c) => 2 ** (c / 1200)
export class SoundFont {
  constructor(file) {
    const d = this.d = fs.readFileSync(file), L = {}; for (let o = 12; o < d.length;) { const id = d.toString('latin1', o, o + 4), n = d.readUInt32LE(o + 4); if (id === 'LIST') for (let p = o + 12; p < o + 8 + n;) { const m = d.readUInt32LE(p + 4); L[d.toString('latin1', p, p + 4)] = [p + 8, m]; p += 8 + m + (m & 1) } o += 8 + n + (n & 1) }
    const rows = (k, size, f) => { const [o, n] = L[k]; return Array.from({ length: n / size }, (_, i) => f(o + i * size)) }, name = (o) => d.toString('latin1', o, o + 20).split('\0')[0].trim()
    this.smpl = L.smpl[0]; this.presets = rows('phdr', 38, (o) => ({ name: name(o), program: d.readUInt16LE(o + 20), bank: d.readUInt16LE(o + 22), bag: d.readUInt16LE(o + 24) })); this.pbag = rows('pbag', 4, (o) => d.readUInt16LE(o)); this.pgen = rows('pgen', 4, (o) => [d.readUInt16LE(o), d.readInt16LE(o + 2), d.readUInt8(o + 2), d.readUInt8(o + 3)])
    this.inst = rows('inst', 22, (o) => ({ name: name(o), bag: d.readUInt16LE(o + 20) })); this.ibag = rows('ibag', 4, (o) => d.readUInt16LE(o)); this.igen = rows('igen', 4, (o) => [d.readUInt16LE(o), d.readInt16LE(o + 2), d.readUInt8(o + 2), d.readUInt8(o + 3)])
    this.shdr = rows('shdr', 46, (o) => ({ name: name(o), start: d.readUInt32LE(o + 20), end: d.readUInt32LE(o + 24), loopStart: d.readUInt32LE(o + 28), loopEnd: d.readUInt32LE(o + 32), rate: d.readUInt32LE(o + 36), key: d.readUInt8(o + 40), fine: d.readInt8(o + 41), type: d.readUInt16LE(o + 44) }))
  }
  zones(bags, gens, from, to, last) { const out = []; let base = {}; for (let b = from; b < to; b++) { const g = {}; for (let i = bags[b]; i < bags[b + 1]; i++) { const [op, v, lo, hi] = gens[i]; g[op] = op === 43 || op === 44 ? [lo, hi] : v } if (g[last] === undefined) { if (b === from) base = g } else out.push({ ...base, ...g }) } return out }
  /** The samples that sound for a key: [{ sample, gens }]. */
  layers(bank, program, key, vel) {
    const i = this.presets.findIndex((p) => p.bank === bank && p.program === program); if (i < 0) throw new Error(`no preset ${bank}:${program}`)
    const fits = (z) => (!z[43] || (key >= z[43][0] && key <= z[43][1])) && (!z[44] || (vel >= z[44][0] && vel <= z[44][1])), out = []
    for (const p of this.zones(this.pbag, this.pgen, this.presets[i].bag, this.presets[i + 1].bag, 41)) { if (!fits(p)) continue; const n = p[41]; for (const z of this.zones(this.ibag, this.igen, this.inst[n].bag, this.inst[n + 1].bag, 53)) if (fits(z)) { const g = { ...z }; for (const [k, v] of Object.entries(p)) if (![41, 43, 44].includes(+k)) g[k] = (g[k] ?? { 8: 13500, 33: -12000, 34: -12000, 35: -12000, 36: -12000, 38: -12000 }[k] ?? 0) + v; out.push({ sample: this.shdr[z[53]], gens: g }) } }
    return out
  }
  /** One note as [left, right] at 44.1 kHz. */
  note(bank, program, key, vel, seconds, { release = true } = {}) {
    const sr = 44100, n = Math.round(seconds * sr), L = new Float32Array(n), R = new Float32Array(n), d = this.d
    for (const { sample: s, gens: g } of this.layers(bank, program, key, vel)) {
      const root = g[58] !== undefined && g[58] >= 0 ? g[58] : s.key, scale = g[56] ?? 100, step = cents((key - root) * scale + (g[51] ?? 0) * 100 + (g[52] ?? 0) + s.fine) * s.rate / sr, loops = (g[54] ?? 0) & 1, start = s.start + (g[0] ?? 0) + (g[4] ?? 0) * 32768, a = s.loopStart + (g[2] ?? 0) + (g[45] ?? 0) * 32768, b = s.loopEnd + (g[3] ?? 0) + (g[50] ?? 0) * 32768, end = s.end
      const vol = 10 ** (-(g[48] ?? 0) * 0.4 / 200) * (vel / 127) ** 1.2, pan = Math.max(-1, Math.min(1, (g[17] ?? 0) / 500)), gl = vol * Math.min(1, 1 - pan), gr = vol * Math.min(1, 1 + pan), T = (k) => g[k] === undefined || g[k] <= -12000 ? 0.001 : cents(g[k]), at = T(34), hold = T(35), dec = T(36), sus = 10 ** (-(g[37] ?? 0) / 200), t1 = at + hold
      const fc = Math.min(18000, 8.176 * cents(g[8] ?? 13500)), k = Math.tan(Math.PI * Math.min(0.45, fc / sr)), a1 = 1 / (1 + k * (k + 1.414)), a2 = k * a1, a3 = k * a2, filter = fc < 16000; let p = start, s1 = 0, s2 = 0
      const at16 = (i) => { if (loops && i >= b) i = a + ((i - a) % Math.max(1, b - a)); return i < end && i >= s.start ? d.readInt16LE(this.smpl + i * 2) / 32768 : 0 }
      for (let i = 0; i < n; i++) {
        const q = Math.floor(p), f = p - q, y0 = at16(q - 1), y1 = at16(q), y2 = at16(q + 1), y3 = at16(q + 2); let v = y1 + 0.5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0)))
        const t = i / sr, e = t < at ? t / at : t < t1 ? 1 : Math.max(sus, 10 ** (-(t - t1) / dec * 5)); v *= e
        if (filter) { const v3 = v - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; v = v2 }
        L[i] += v * gl; R[i] += v * gr; p += step; if (loops && p >= b) p -= b - a; else if (p >= end) break
      }
    }
    void release; return [L, R]
  }
}
