// Materials made from shapes instead of scans: science fiction, a clean chunky toy family, patterns that take any colour, and a few gaps
// the scans leave. Each returns colour in linear light, height in metres, roughness, and where it applies metal, holes and glow.
import { blur, clamp, hex, lin, mix, smooth } from './img.mjs'
import { cells2, fbm2, noise2, rng } from './noise.mjs'

const N = 1024, n = N * N, C = (s) => hex(s).map(lin), plane = (v = 0) => new Float32Array(n).fill(v)
const each = (fn) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) fn(y * N + x, (x + 0.5) / N, (y + 0.5) / N, x, y) }
const maps = () => ({ color: [plane(), plane(), plane()], height: plane(), rough: plane(0.7) })
const put = (m, i, c, k = 1) => { m.color[0][i] = c[0] * k; m.color[1][i] = c[1] * k; m.color[2][i] = c[2] * k }
const over = (m, i, c, a) => { if (a > 0) for (let j = 0; j < 3; j++) m.color[j][i] = mix(m.color[j][i], c[j], a) }
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
/** Distance inside a box with rounded corners: above 0 inside. */
const inside = (x, y, w, h, r) => { const qx = Math.abs(x) - w + r, qy = Math.abs(y) - h + r; return r - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0) }
const rnd = (id, k = 0) => { const h = Math.imul((id ^ (k * 0x9e3779b9)) >>> 0, 2654435761) >>> 0; return ((h ^ (h >>> 15)) >>> 0) / 4294967296 }
const bump = (t) => t <= 0 ? 0 : t >= 1 ? 1 : Math.sqrt(1 - (1 - t) ** 2) // a quarter round

// ---- science fiction ----
/** Splits the tile into panels, again and again, on lines that wrap around. */
function panels(R, least, stop = 0.12) { const out = [], cut = (x, y, w, h, d) => { const wide = w > h * (0.75 + R() * 0.6); if ((wide ? w : h) < least * 2 || (d > 1 && R() < stop)) { out.push({ x, y, w, h, id: Math.floor(R() * 1e9), d }); return } const k = [0.5, 0.5, 1 / 3, 2 / 3, 0.25, 0.75][Math.floor(R() * 6)], s = Math.round((wide ? w : h) * k / 16) * 16; if (s < least || (wide ? w : h) - s < least) { out.push({ x, y, w, h, id: Math.floor(R() * 1e9), d }); return } if (wide) { cut(x, y, s, h, d + 1); cut(x + s, y, w - s, h, d + 1) } else { cut(x, y, w, s, d + 1); cut(x, y + s, w, h - s, d + 1) } }; cut(0, 0, N, N, 0); return out }
function scifi(r, { seed, least = 128, stop = 0.12, base, dark, line, accent, kinds, groove = 3, tone = 0.05, worn = 0.5 }) {
  const m = maps(), R = rng(seed), list = panels(R, least, stop), px = r.tile / N; m.metal = plane()
  const B = C(base), D = C(dark), L = C(line), A = C(accent), steel = C('#a9adb2'), scuff = plane(); each((i, u, v) => { scuff[i] = fbm2(u * 7, v * 7, 7, 5, seed) })
  for (const p of list) {
    const q = rnd(p.id, 1), kind = kinds.find(([, w], k) => q < kinds.slice(0, k + 1).reduce((a, x) => a + x[1], 0))?.[0] ?? 'plain', shade = 1 + (rnd(p.id, 2) - 0.5) * 2 * tone, deep = kind === 'dark' || kind === 'vent', body = deep ? D : B, small = Math.min(p.w, p.h), lift = (rnd(p.id, 3) - 0.5) * 0.004
    for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) {
      const i = y * N + x, cx = x + 0.5 - p.x - p.w / 2, cy = y + 0.5 - p.y - p.h / 2, d = inside(cx, cy, p.w / 2, p.h / 2, 10); let h = lift, c = body.map((w) => w * shade), ro = deep ? 0.5 : 0.42, me = 0
      const edge = smooth(groove, groove + 7, d); h += (edge - 1) * 0.014; if (d < groove + 1) { c = L; ro = 0.8 }
      if (kind === 'inset' || kind === 'dark') { const e = inside(cx, cy, p.w / 2 - 22, p.h / 2 - 22, 14); if (d > groove + 1) { h -= smooth(-3, 5, e) * 0.01; if (e > -2.5 && e < 2.5) c = c.map((w) => w * 0.55) } }
      if (kind === 'vent') { const e = inside(cx, cy, p.w / 2 - 24, p.h / 2 - 24, 10), tall = p.h > p.w, s = ((tall ? cy : cx) + 4096) % 26 / 26; if (e > 0) { h += -0.03 * smooth(0, 4, e) + 0.026 * smooth(0, 4, e) * smooth(0.18, 0.34, s) * smooth(0.98, 0.72, s); c = mix3(L, D, 0.35 + 0.65 * smooth(0.2, 0.4, s)); me = 0.7; ro = 0.45 } }
      if (kind === 'stripe' && d > groove + 3) { const t = (p.w > p.h ? cy : cx) / small; if (Math.abs(t - 0.28) < 0.035) { c = A; ro = 0.35 } }
      if (kind !== 'vent' && small > 100) { const bx = p.w / 2 - 19, by = p.h / 2 - 19, e = 6.5 - Math.hypot(Math.abs(cx) - bx, Math.abs(cy) - by); if (e > -2.5) { h += e > 0 ? 0.0045 * bump(e / 5) : -0.004; c = e > 0 ? steel : c.map((w) => w * 0.5); if (e > 0) { me = 1; ro = 0.35 } } }
      // Paint rubbed off along the edges.
      const rub = clamp((1 - Math.abs(d - groove - 6) / 5)) * smooth(0.12, 0.4, scuff[i] + 0.1 * noise2(x / 16, y / 16, 64, 5)) * worn; if (rub > 0 && d > groove) { c = mix3(c, steel, rub); me = Math.max(me, rub); ro = mix(ro, 0.35, rub) }
      m.height[i] = h; m.rough[i] = clamp(ro + scuff[i] * 0.16, 0.2, 1); m.metal[i] = me; put(m, i, c, 1 + scuff[i] * 0.1)
    }
  }
  return m
}
function scifiFloor(r) { // square plates with raised dots
  const m = maps(), k = 2, s = N / k; m.metal = plane(); const B = C('#7c838a'), L = C('#1b1f24'), S = C('#b9bec4')
  each((i, u, v, x, y) => {
    const cx = (x % s) + 0.5 - s / 2, cy = (y % s) + 0.5 - s / 2, id = (Math.floor(x / s) * 7 + Math.floor(y / s) * 13) + 5, d = inside(cx, cy, s / 2, s / 2, 16), e = inside(cx, cy, s / 2 - 46, s / 2 - 46, 26), f = fbm2(u * 6, v * 6, 6, 5, 9); let h = (smooth(4, 13, d) - 1) * 0.02, c = B.map((w) => w * (0.94 + 0.12 * rnd(id, 3))), ro = 0.5, me = 0.35
    if (d < 5) { c = L; ro = 0.85; me = 0 } else if (e < 3 && e > -3) { h -= 0.004; c = c.map((w) => w * 0.6) }
    if (e > 8) { const q = 40, row = Math.floor(cy / (q * 0.866)), px = cx + (row & 1) * q / 2, gx = px - Math.round(px / q) * q, gy = cy - (row + 0.5) * q * 0.866, o = 11 - Math.hypot(gx, gy); if (o > -2) { h += 0.007 * bump(o / 6); if (o > 0) { const w = smooth(-0.05, 0.3, f); c = mix3(c, S, 0.25 + 0.5 * w); me = 0.35 + 0.5 * w; ro = 0.36 } else c = c.map((w) => w * 0.8) } }
    const b = 10 - Math.hypot(Math.abs(cx) - (s / 2 - 28), Math.abs(cy) - (s / 2 - 28)); if (b > -2) { h += b > 0 ? 0.004 * bump(b / 6) : -0.005; c = b > 0 ? S : c.map((w) => w * 0.5); if (b > 0) { me = 1; ro = 0.35 } }
    m.height[i] = h; m.rough[i] = clamp(ro + f * 0.2, 0.25, 1); m.metal[i] = me; put(m, i, c, 1 + f * 0.12)
  }); return m
}
function scifiLights(r) { // wall panels with two strips of light in every tile
  const m = scifi(r, { seed: 57, least: 256, stop: 0.6, base: '#8d949c', dark: '#4a5058', line: '#14171b', accent: '#e08a2a', kinds: [['inset', 0.25], ['dark', 0.35]], tone: 0.04, worn: 0.35 }); m.glow = [plane(), plane(), plane()]; const G = C('#c4ecff'), frame = C('#2a2f36')
  each((i, u, v, x, y) => { for (const cy of [N * 0.25, N * 0.75]) { const cell = N / 2, cx = (x % cell) - cell / 2 + 0.5, dy = y + 0.5 - cy, o = inside(cx, dy, cell / 2 - 34, 34, 20), e = inside(cx, dy, cell / 2 - 50, 17, 16); if (o > -3) { m.height[i] = -0.004 + 0.012 * smooth(-3, 6, o) - 0.016 * smooth(-3, 4, e); put(m, i, e > 0 ? G : frame); m.rough[i] = e > 0 ? 0.2 : 0.45; m.metal[i] = 0; const k = smooth(-1, 5, e); for (let j = 0; j < 3; j++) m.glow[j][i] = G[j] * k } } })
  const soft = m.glow.map((p) => blur(p, N, N, 16)); for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) m.glow[j][i] = Math.min(1, m.glow[j][i] + soft[j][i] * 0.12); return m
}

// ---- toy family: big soft shapes, few colours, no grain ----
const blobs = (u, v, p, s, w = 0.18) => { const a = fbm2(u * p, v * p, p, 3, s) * w, b = fbm2(u * p, v * p, p, 3, s + 9) * w; return noise2((u + a) * p, (v + b) * p, p, s + 20) }
/** Rounded stones packed together: height, distance to the gap, number of the stone. */
const stones = (u, v, p, s, j = 0.8) => { const a = fbm2(u * 4, v * 4, 4, 2, s) * 0.02, b = fbm2(u * 4, v * 4, 4, 2, s + 5) * 0.02; return cells2((u + a) * p, (v + b) * p, p, s, j) }
const TOY = {
  toy_grass() { const m = maps(), A = C('#78b54e'), B = C('#80bd54'), D = C('#70ac48'), T = C('#9fd46a'), S = C('#5f9a40'); each((i, u, v) => {
    const k = blobs(u, v, 4, 3), q = blobs(u, v, 7, 5); put(m, i, mix3(mix3(A, B, smooth(-0.1, 0.22, k)), D, smooth(0.04, 0.3, q))); m.height[i] = 0.03 * k; m.rough[i] = 0.92
    for (const [p, s, big] of [[9, 11, 1], [13, 12, 0.8]]) { const xi = Math.floor(u * p), yi = Math.floor(v * p); for (let dy = 0; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const id = ((((xi + dx) % p) + p) % p) * 131 + ((((yi + dy) % p) + p) % p) * 7919 + s * 101; if (rnd(id) > 0.42) continue; const x = u * p - (xi + dx) - 0.25 - 0.5 * rnd(id, 1), y = (yi + dy) + 0.35 + 0.5 * rnd(id, 2) - v * p, light = rnd(id, 4) > 0.35; if (y < 0 || y > 0.42 * big) continue; for (const [o, l, h] of [[-0.09, -0.14, 0.27], [0, 0.03, 0.4], [0.09, 0.16, 0.3]]) { const t = y / (h * big); if (t > 1) continue; const w = 0.045 * (1 - t * t) * big, d = w - Math.abs(x - o * big - l * t * big * 0.8); if (d > 0) { over(m, i, light ? T : S, smooth(0, 0.008, d)); m.height[i] += 0.014 * bump(d / 0.03) } } } }
  }); return m },
  toy_dirt() { const m = maps(), A = C('#b98a5e'), B = C('#b08255'), D = C('#c19467'), S = C('#cfae88'); each((i, u, v) => {
    const k = blobs(u, v, 4, 31), q = blobs(u, v, 6, 33); put(m, i, mix3(mix3(A, B, smooth(-0.1, 0.2, k)), D, smooth(0.02, 0.28, q))); m.height[i] = 0.04 * k; m.rough[i] = 0.95
    for (const [p, s] of [[8, 41], [14, 42]]) { const c = cells2(u * p, v * p, p, s, 0.7), rr = 0.08 + 0.13 * rnd(c[2], 1); if (rnd(c[2]) < 0.26) { const d = rr - c[0]; over(m, i, mix3(S, A, rnd(c[2], 2) * 0.7), smooth(0, 0.03, d)); m.height[i] += 0.1 / p * bump(d / rr) } }
  }); return m },
  toy_sand() { const m = maps(), A = C('#efd59c'), B = C('#e4c484'), D = C('#f7e4b8'); each((i, u, v) => {
    const w = fbm2(u * 3, v * 3, 3, 3, 51) * 0.55, t = 0.5 + 0.5 * Math.sin((v * 9 + w * 2.2) * 6.2832), k = blobs(u, v, 3, 53), a = smooth(-0.15, 0.2, k); put(m, i, mix3(mix3(A, D, smooth(0.1, 0.3, -k)), B, smooth(0.55, 0.9, t) * 0.75 * a)); m.height[i] = 0.02 * t * a + 0.015 * k; m.rough[i] = 0.95; const c = cells2(u * 15, v * 15, 15, 55, 0.8); if (rnd(c[2]) < 0.2) over(m, i, B, smooth(0, 0.02, 0.07 - c[0]))
  }); return m },
  toy_snow() { const m = maps(), A = C('#eef5fc'), B = C('#e2edf9'), D = C('#fafdff'); each((i, u, v) => { const k = blobs(u, v, 3, 61), q = blobs(u, v, 5, 63); put(m, i, mix3(mix3(A, B, smooth(-0.1, 0.2, k)), D, smooth(0.0, 0.24, q))); m.height[i] = -0.045 * smooth(-0.2, 0.3, k) + 0.02 * q; m.rough[i] = 0.75; const c = cells2(u * 18, v * 18, 18, 65, 0.9); if (rnd(c[2]) < 0.16) over(m, i, D, smooth(0, 0.02, 0.05 - c[0])) }); return m },
  toy_stone() { const m = maps(), K = ['#a3abb5', '#929ba6', '#b2b9c1', '#9aa2b0'].map(C), G = C('#6b727d'); each((i, u, v) => { const c = stones(u, v, 7, 71), e = c[1] - c[0], t = smooth(0.05, 0.13, e); put(m, i, mix3(G, K[Math.floor(rnd(c[2]) * 4)], t), 0.94 + 0.12 * rnd(c[2], 2) + 0.05 * smooth(0.35, 0.1, e) * t); m.height[i] = 0.07 * bump((e - 0.05) / 0.4); m.rough[i] = 0.85 }); return m },
  toy_path() { const m = maps(), K = ['#d8ccb6', '#c9bba2', '#e2d8c5'].map(C), G = C('#a98558'), G2 = C('#b8946a'); each((i, u, v) => { const c = stones(u, v, 5, 81, 0.75), e = c[1] - c[0], w = 0.17 + 0.07 * noise2(u * 12, v * 12, 12, 83), t = smooth(w, w + 0.05, e); put(m, i, mix3(mix3(G, G2, smooth(-0.1, 0.1, blobs(u, v, 8, 85))), K[Math.floor(rnd(c[2]) * 3)], t), 0.95 + 0.1 * rnd(c[2], 2)); m.height[i] = 0.05 * bump((e - w) / 0.3); m.rough[i] = 0.9 }); return m },
  toy_bricks(r) { return courses(r, { rows: 8, across: 4, round: 0.28, gap: 0.05, deep: 0.03, colors: ['#d5714d', '#cb6341', '#df805b', '#d06a50'], mortar: '#efdcc6' }) },
  toy_blocks(r) { return courses(r, { rows: 4, across: 2, round: 0.16, gap: 0.03, deep: 0.05, colors: ['#b9bdc6', '#a9aeb9', '#c5c9d0'], mortar: '#757b88' }) },
  toy_planks(r) { return courses(r, { rows: 6, across: 1, round: 0.1, gap: 0.022, deep: 0.018, colors: ['#c89058', '#bb8249', '#d49d66', '#c08a56'], mortar: '#6d4526', grain: '#a26c3a', mixed: true }) },
  toy_tiles() { const m = maps(), A = C('#f3efe4'), B = C('#cfe0e4'), G = C('#aeb9bd'), k = 4; each((i, u, v) => { const x = u * k, y = v * k, xi = Math.floor(x), yi = Math.floor(y), d = inside(x - xi - 0.5, y - yi - 0.5, 0.475, 0.475, 0.09); put(m, i, mix3(G, (xi + yi) & 1 ? A : B, smooth(0, 0.012, d)), 1 + 0.03 * smooth(0.2, 0, d)); m.height[i] = 0.016 * bump(d / 0.05); m.rough[i] = d > 0 ? 0.35 : 0.9 }); return m },
  toy_rock() { const m = maps(), K = C('#99a0a8'); const p = 5; each((i, u, v) => { let h = 0, tone = 0; for (const [q, s, a] of [[p, 91, 1], [p * 2, 92, 0.35]]) { const c = cells2(u * q, v * q, q, s, 1), g = rnd(c[2], 1) * 6.2832, l = 0.5 + 0.5 * rnd(c[2], 2); h += a * (c[0] * -0.9 * l + 0.25 * rnd(c[2], 3) + 0.25 * Math.cos(g) * c[0]); tone += a * (rnd(c[2], 4) - 0.5) } put(m, i, K, 1 + tone * 0.16); m.height[i] = h * 0.22; m.rough[i] = 0.9 }); return m },
  toy_roof(r) { const m = maps(), K = ['#d85c43', '#cb4f38', '#e06b50'].map(C), G = C('#8e3022'), rows = 6, across = 6; void r; each((i, u, v) => {
    let best = -9, c = G, tone = 1; for (let o = 0; o <= 1; o++) { const y = v * rows + o, row = Math.floor(y), f = y - row, s = u * across + ((((row % rows) + rows) % rows) & 1) * 0.5, xi = Math.floor(s), x = s - xi - 0.5, id = ((row + rows * 4) % rows) * 97 + (((xi % across) + across) % across) * 13, Y = f, d = Y < 0.62 ? 0.49 - Math.abs(x) : 0.49 - Math.hypot(x, (Y - 0.62) * 1.28); if (d <= 0) continue; const h = 0.035 * (Y + (o ? -1 : 0)) + 0.012 * bump(d / 0.14); if (h > best) { best = h; c = K[Math.floor(rnd(id) * 3)]; tone = 0.96 + 0.08 * rnd(id, 2) - (d < 0.035 ? 0.18 : 0) } }
    put(m, i, c, tone); m.height[i] = best < -1 ? -0.03 : best; m.rough[i] = 0.75 }); return m },
  toy_lava() { const m = maps(), A = C('#ff8a1f'), B = C('#ffd24a'), K = C('#4d2c2f'), K2 = C('#6a3c3a'); m.glow = [plane(), plane(), plane()]; each((i, u, v) => { const c = stones(u, v, 5, 101, 0.95), e = c[1] - c[0] + 0.07 * noise2(u * 9, v * 9, 9, 103), t = smooth(0.2, 0.25, e), hot = mix3(B, A, smooth(0.02, 0.2, e)); put(m, i, mix3(hot, mix3(K, K2, smooth(0.3, 0.24, e)), t)); for (let j = 0; j < 3; j++) m.glow[j][i] = hot[j] * (1 - t); m.height[i] = 0.05 * bump((e - 0.2) / 0.25); m.rough[i] = mix(0.4, 0.95, t) }); return m },
}
/** Bricks, blocks and planks: rows of rounded pieces. */
function courses(r, { rows, across, round, gap, deep, colors, mortar, grain, mixed }) {
  const m = maps(), K = colors.map(C), M = C(mortar), G = grain && C(grain), asp = rows / across
  each((i, u, v) => {
    const y = v * rows, row = Math.floor(y), off = mixed ? rnd(row, 7) : (row & 1) * 0.5, x = u * across + off, col = Math.floor(x), id = row * 131 + (((col % across) + across) % across) * 17, X = (x - col - 0.5) * asp, Y = y - row - 0.5, d = inside(X, Y, asp / 2 - gap, 0.5 - gap, round), t = smooth(0, 0.03, d)
    let c = K[Math.floor(rnd(id) * K.length)], k = 0.97 + 0.06 * rnd(id, 2)
    if (G && d > 0) { const w = fbm2(u * 3, v * rows * 1.2, 3 * 1, 2, 7 + row) * 0.32, s = Math.abs(((Y + w + 0.5) * 3.2 + rnd(id, 3)) % 1 - 0.5); c = mix3(c, G, smooth(0.05, 0.02, s) * 0.5 * smooth(0.02, 0.12, d)) }
    k += 0.06 * smooth(0.12, 0.02, d) * t; put(m, i, mix3(M, c, t), k); m.height[i] = deep * bump(d / (round * 0.9 + 0.06)); m.rough[i] = d > 0 ? 0.72 : 0.95
  }); return m
}

const BUILD = {
  ...TOY,
  // ---- patterns in white and grey: `color` paints them ----
  checker() { const m = maps(), A = C('#f4f4f2'), B = C('#aeb2b8'); each((i, u, v) => { const x = u * 2, y = v * 2, d = Math.min(...[x, y].map((t) => Math.min(t % 1, 1 - t % 1))); put(m, i, (Math.floor(x) + Math.floor(y)) & 1 ? A : B, 1 - 0.12 * smooth(0.006, 0.002, d)); m.height[i] = -0.002 * smooth(0.012, 0.0, d); m.rough[i] = 0.55 }); return m },
  grid() { const m = maps(), A = C('#7b828b'), L = C('#d4dbe2'), S = C('#949ca6'); each((i, u, v) => { const f = (k) => { const x = u * k, y = v * k; return Math.min(Math.min(x % 1, 1 - x % 1), Math.min(y % 1, 1 - y % 1)) / k }, one = f(4), quarter = f(16); put(m, i, mix3(mix3(A, S, smooth(0.0011, 0.0004, quarter)), L, smooth(0.0026, 0.0014, one))); const q = (Math.floor(u * 4) + Math.floor(v * 4)) & 1; for (let j = 0; j < 3; j++) m.color[j][i] *= q ? 1.06 : 0.97; m.rough[i] = 0.7 }); return m },
  stripes() { const m = maps(), A = C('#f4f4f2'), B = C('#b0b4ba'); each((i, u, v) => { const t = ((u + v) * 4) % 1, d = Math.abs(t - 0.5) - 0.25; put(m, i, mix3(A, B, smooth(0.008, -0.008, d))); m.rough[i] = 0.55 }); return m },
  dots() { const m = maps(), A = C('#f4f4f2'), B = C('#b0b4ba'); each((i, u, v) => { const s = (a, b) => { const x = (u * 4 + a) % 1 - 0.5, y = (v * 4 + b) % 1 - 0.5; return Math.hypot(x, y) }, d = Math.min(s(0, 0), s(0.5, 0.5)); put(m, i, mix3(A, B, smooth(0.196, 0.184, d))); m.rough[i] = 0.55 }); return m },
  // ---- science fiction ----
  scifi_wall: (r) => scifi(r, { seed: 12, least: 150, stop: 0.2, base: '#c3c9cf', dark: '#87909a', line: '#1f242a', accent: '#e0852a', kinds: [['inset', 0.26], ['dark', 0.14], ['vent', 0.12], ['stripe', 0.14]] }),
  scifi_hull: (r) => scifi(r, { seed: 33, least: 80, stop: 0.12, base: '#aab0b6', dark: '#7a828a', line: '#3b4148', accent: '#b5432e', kinds: [['inset', 0.12], ['dark', 0.14], ['vent', 0.05], ['stripe', 0.04]], tone: 0.09, worn: 0.8, groove: 2 }),
  scifi_floor: scifiFloor, scifi_lights: scifiLights,
  // ---- gaps in the scans ----
  concrete() { const m = maps(), A = C('#a9a7a2'); each((i, u, v) => {
    const big = fbm2(u * 4 + 0.3, v * 4, 4, 5, 111), mid = fbm2(u * 14, v * 14, 14, 4, 113), fine = noise2(u * 190, v * 190, 190, 117); let h = 0.0022 * big + 0.0007 * mid + 0.00022 * fine, k = 1 + 0.16 * big + 0.1 * mid + 0.05 * fine
    for (const [p, s, many] of [[14, 121, 0.22], [34, 122, 0.3], [80, 123, 0.4]]) { const c = cells2(u * p, v * p, p, s, 0.95); if (rnd(c[2]) < many) { const rr = 0.04 + 0.1 * rnd(c[2], 1) ** 2, d = 1 - c[0] / rr; if (d > -0.5) { const t = smooth(-0.1, 0.5, d); h -= t * Math.min(0.0035, rr / p * r0); k -= 0.2 * t } } }
    put(m, i, A, k); m.height[i] = h; m.rough[i] = 0.78 - 0.1 * big }); return m },
  fence() { const m = maps(), p = 6, w = 0.072, S = C('#b6babd'); m.metal = plane(1); m.alpha = plane(); each((i, u, v) => {
    const a = (u + v) * p, b = (u - v) * p + p, ia = Math.floor(a), ib = Math.floor(b), da = Math.abs(a - ia - 0.5), db = Math.abs(b - ib - 0.5), za = Math.cos(Math.PI * (b - 0.5 + ia)), zb = -Math.cos(Math.PI * (a - 0.5 + ib)), ha = da < w * 1.6 ? 0.55 * za + Math.sqrt(Math.max(0, 1 - (da / w) ** 2)) : -3, hb = db < w * 1.6 ? 0.55 * zb + Math.sqrt(Math.max(0, 1 - (db / w) ** 2)) : -3, h = Math.max(ha, hb), d = h === ha ? da : db
    m.alpha[i] = clamp(1 - (Math.min(da, db) - w * 0.55) / (w * 0.9)); m.height[i] = Math.max(h, -0.6) * 0.0035; const g = noise2(u * 24, v * 24, 24, 131); put(m, i, S, (0.86 + 0.14 * Math.sqrt(Math.max(0, 1 - (d / w) ** 2))) * (1 + 0.14 * g)); m.rough[i] = 0.42 + 0.12 * g }); return m },
  flesh: () => organic({ seed: 141, colors: ['#5e1a1c', '#a0403c', '#d9857a'], vein: '#6a1f3a', p: 5, rough: 0.34 }),
  slime() { const m = maps(), D = C('#3a6a12'), M = C('#74b52c'), L = C('#cdf06a'); each((i, u, v) => {
    const a = fbm2(u * 3, v * 3, 3, 3, 151) * 0.14, b = fbm2(u * 3, v * 3, 3, 3, 155) * 0.14, big = fbm2((u + a) * 4, (v + b) * 4, 4, 3, 157), fold = 1 - Math.abs(noise2((u + a) * 5, (v + b) * 5, 5, 159)) * 1.6; let h = 0.05 * big + 0.012 * fold, t = 0.42 + 0.7 * big + 0.12 * fold
    for (const [p, s, many] of [[6, 161, 0.5], [13, 162, 0.42], [27, 163, 0.3]]) { const c = cells2((u + a * 0.3) * p, (v + b * 0.3) * p, p, s, 0.8), rr = 0.16 + 0.24 * rnd(c[2], 1), d = 1 - c[0] / rr; if (rnd(c[2]) < many && d > -0.15) { h += d > 0 ? 0.11 / p * bump(d) : 0; t += d > 0 ? 0.05 + 0.4 * smooth(0.35, 0.0, d) - 0.1 * d : -0.25 * (1 + d / 0.15) } }
    t = clamp(t); put(m, i, t < 0.5 ? mix3(D, M, t * 2) : mix3(M, L, t * 2 - 1)); m.height[i] = h; m.rough[i] = 0.1 + 0.08 * (1 - t) }); return m },
  crystal() { const m = maps(), A = C('#d9dce4'); each((i, u, v) => {
    let h = 0, k = 1, line = 0; for (const [p, s, w] of [[4, 171, 1], [9, 172, 0.4]]) { const a = fbm2(u * 2, v * 2, 2, 2, s) * 0.03, c = cells2((u + a) * p, (v - a) * p, p, s, 1), f = noise2(u * p, v * p, p, s + 3); h += w / p * (0.5 * rnd(c[2], 2) - 0.75 * c[0] + 0.1 * f); k *= 1 + w * (0.42 * (rnd(c[2], 3) - 0.5) + 0.3 * f * c[0]); line = Math.max(line, w * smooth(0.05, 0.0, c[1] - c[0])) }
    put(m, i, A, clamp(k * 0.8 + line * 0.35, 0.25, 1.15)); m.height[i] = h * 0.75; m.rough[i] = 0.08 + 0.25 * line }); return m },
}
const r0 = 6
function organic({ seed, colors, vein, p, rough }) { // swellings with veins
  const m = maps(), [D, M, L] = colors.map(C), V = C(vein); each((i, u, v) => {
    const a = fbm2(u * 3, v * 3, 3, 3, seed) * 0.12, b = fbm2(u * 3, v * 3, 3, 3, seed + 4) * 0.12, c = cells2((u + a) * p, (v + b) * p, p, seed + 7, 0.95), s = cells2((u + b * 0.5) * p * 3, (v + a * 0.5) * p * 3, p * 3, seed + 8, 0.9), e = smooth(0, 0.42, c[1] - c[0]), f = smooth(0, 0.35, s[1] - s[0]), n1 = fbm2(u * 9, v * 9, 9, 4, seed + 9), ridge = 1 - Math.abs(noise2((u + a) * 6, (v + b) * 6, 6, seed + 11)) * 5
    const vn = smooth(0.35, 0.95, ridge) * (0.5 + 0.5 * smooth(-0.1, 0.2, n1)), t = clamp(0.62 * e + 0.25 * f + n1 * 0.25), h = 0.05 * bump(e) + 0.008 * f + 0.006 * vn; let q = t < 0.55 ? mix3(D, M, t / 0.55) : mix3(M, L, (t - 0.55) / 0.45); q = mix3(q, V, vn * 0.65); put(m, i, q); m.height[i] = h; m.rough[i] = clamp(rough + n1 * 0.12 + (1 - e) * 0.12, 0.06, 1)
  }); return m
}
export const build = (r) => BUILD[r.build](r)
