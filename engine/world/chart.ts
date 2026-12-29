// A large land as a map: the colours of its ground, light from the north-west, lines of equal height, woods, rivers and roads. All of it is there at once, roughly, and what one looks at closely gets finer sheets, a few in every picture.
import { Color } from 'three'
import { clamp, smooth } from '../core/math'
import type { WorldMap } from './map'
import { CELLS, PAD, SIDE, worn, type Tile } from './wide/tile'
import type { Wide } from './wide'
import type { World } from './world'

/** Pixels along the side of a sheet. */ const DOTS = 128, /** Sheets that are kept, and milliseconds a picture may spend on new ones: in play, and while the map lies open. */ MOST = 260, BUDGET = 3, OPEN = 9
type RGB = [number, number, number]
const rgb = (c: string): RGB => { const x = new Color(c).convertLinearToSRGB(); return [x.r * 255, x.g * 255, x.b * 255] }, blend = (a: RGB, b: RGB, k: number, out: RGB) => { for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k }
/** Metres between two lines of equal height, by how wide a sheet is. */ const LINES = [5, 5, 10, 20, 50, 100, 100, 100, 100]

export class Chart {
  readonly map: WorldMap; private sheets = new Map<number, { image: HTMLCanvasElement; turn: number; used: number }>(); private tick = 0; private readonly soil: Wide; /** Its edge lies under the sea, which goes on beyond it. */ private readonly isle: boolean; /** So far from the middle it reaches: as far as one can fly. */ private readonly far: number; private c: Record<'a' | 'b' | 'cliff' | 'shore' | 'top' | 'path' | 'wood' | 'shallow' | 'deep', RGB>; private lines: { pts: { x: number; z: number }[]; width: number; water: boolean; path?: Path2D; n: number }[] = []
  constructor(readonly w: World) {
    const { def } = w, L = def.ground.layers, half = w.size / 2, far = this.far = Math.ceil(w.rim.far), of = (l: { colors: string[] } | undefined, or: RGB): RGB => l ? rgb(l.colors[1]) : or, a: RGB = [0, 0, 0]; this.soil = w.soil as Wide; blend(of(L.a, a), def.ground.grass ? rgb(def.ground.grass) : of(L.a, a), 0.7, a)
    const sea = (w.sea?.material as any)?.uniforms, wet = (u: any, or: RGB): RGB => u ? [u.value.x, u.value.y, u.value.z].map((v) => Math.sqrt(v) * 255) as RGB : or; this.c = { a, b: of(L.b, a), cliff: of(L.cliff, a), shore: of(L.shore, a), top: of(L.top, [235, 240, 248]), path: of(L.path, [190, 160, 120]), wood: rgb(def.leaf?.[0] ?? '#2c4a24'), shallow: wet(sea?.uShallow, [110, 180, 190]), deep: wet(sea?.uDeep, [40, 90, 130]) }
    // A muddy lake would look like a hole: on a map water is blue, whatever is in it. Lava is lava.
    if (!/lava|slime/.test(def.water ?? '')) { blend(this.c.shallow, [104, 178, 190], 0.5, this.c.shallow); blend(this.c.deep, [30, 84, 128], 0.6, this.c.deep) }
    const plan = w.land.plan!, low = w.level ?? -1e9; let wets = 0; for (let i = 0; i < 80; i++) { const u = (i % 20 / 20 * 2 - 1) * half * 0.98, s = i < 40 ? -half * 0.98 : half * 0.98; wets += +((i / 20 | 0) % 2 ? plan.height(u, s) < low : plan.height(s, u) < low) } this.isle = wets > 60
    const canvas = document.createElement('canvas'), N = canvas.width = canvas.height = 640; this.whole(canvas, N, far); this.map = { image: canvas, canvas, x: -far, z: -far, w: far * 2, h: far * 2, bounds: [-far, -far, far, far], turn: 0, draw: (x, cx, cz, k, reach, open) => this.draw(x, cx, cz, k, reach, open) }; if (this.isle) this.map.rim = `rgb(${this.c.deep.map(Math.round).join()})`
  }
  /** One dot: its colour, for a height, a slope towards x and z, how high the water stands, and what the masks say. */
  private dot(out: RGB, y: number, gx: number, gz: number, sea: number, path: number, vary: number, wood: number, step: number) {
    const { c, w: { def: { ground: G }, soil } } = this, slope = Math.sqrt(gx * gx + gz * gz); void soil; if (y < sea) { blend(c.shallow, c.deep, smooth(0, 9, sea - y), out); return }
    const cl = G.cliff ?? [0.62, 0.95], top = this.w.ground.spec.top; blend(c.a, c.b, vary * 0.5, out); if (wood) blend(out, c.wood, wood * 0.75, out); if (sea > -900) blend(out, c.shore, smooth(1.6, 0.3, y - sea) * 0.8, out); const high = top ? smooth(top[0] - top[1] * 0.5, top[0] + top[1], y) : 0; blend(out, c.cliff, smooth(cl[0] * 0.8, cl[1], slope) * (1 - high * 0.6), out); if (high) blend(out, c.top, high * smooth(1.6, 0.8, slope), out); if (path) blend(out, c.path, path, out)
    // Light as on every map: from the upper left. Coarse sheets know only gentle slopes, so there it is stronger; and the shade of a steep wall is still a colour.
    const s = (gx + gz) * (0.85 + Math.log2(step) * 0.22), light = 1 + 0.42 * s / Math.sqrt(1 + s * s); for (let i = 0; i < 3; i++) out[i] = Math.min(255, (out[i] * 0.86 + 30) * light)
  }
  private paint(canvas: HTMLCanvasElement, N: number, height: (i: number, j: number) => number, rest: (i: number, j: number) => [sea: number, path: number, vary: number, wood: number], cell: number, step: number, every: number) {
    const x = canvas.getContext('2d')!, img = x.createImageData(N, N), d = img.data, h = new Float32Array((N + 1) * (N + 1)), c: RGB = [0, 0, 0]; for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++, k++) h[k] = height(i, j)
    for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
      const k = j * (N + 1) + i, y = h[k], gx = (h[k + 1] - y) / cell, gz = (h[k + N + 1] - y) / cell, [sea, path, vary, wood] = rest(i, j); this.dot(c, y, gx, gz, sea, path, vary, wood, step)
      if (y >= sea) { const q = Math.floor(y / every), a = Math.floor(h[k + 1] / every), b = Math.floor(h[k + N + 1] / every); if ((a !== q || b !== q) && Math.abs(gx) + Math.abs(gz) < every / cell / 5 /* where lines would lie on each other the shade says it */) { const m = Math.max(q, a, b) % 5 ? 0.86 : 0.7; c[0] *= m; c[1] *= m; c[2] *= m } } else if (h[k + 1] >= sea || h[k + N + 1] >= sea) { c[0] *= 0.6; c[1] *= 0.6; c[2] *= 0.68 }
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255
    } x.putImageData(img, 0, 0)
  }
  /** At the edge of an island the sea is as deep as beyond it, on the map, and nothing is cut through. */
  private deep(y: number, x: number, z: number, low: number) { if (!this.isle) return y; const h = this.far, e = Math.max(Math.abs(x), Math.abs(z)) / h; return y < low ? y - 14 * Math.max(smooth(0.86, 0.99, e), smooth(0.9, 1.02, Math.sqrt(x * x + z * z) / h)) : y - 80 * smooth(0.95, 1, e) }
  /** All of the land, from its rough plan. */
  private whole(canvas: HTMLCanvasElement, N: number, half: number) {
    const { land } = this.w, plan = land.plan!, { soil } = this, edge = this.w.size / 2, high = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < edge ? plan.height(x, z) : soil.rough(x, z, Math.min(5, soil.top)) /* the plan ends there */, k = half * 2 / N, low = this.w.level ?? land.o.level ?? -1000, wood = new Float32Array(81 * 81); for (let j = 0, q = 0; j <= 80; j++) for (let i = 0; i <= 80; i++, q++) { const x = (i / 80 - 0.5) * half * 2, z = (j / 80 - 0.5) * half * 2; wood[q] = land.woods?.cover(x, z, high(x, z), plan.slope(x, z)) ?? 0 }
    this.paint(canvas, N, (i, j) => this.deep(high(i * k - half, j * k - half), i * k - half, j * k - half, low), (i, j) => { const u = i / N * 80, v = j / N * 80, a = u | 0, b = v | 0, p = u - a, q = v - b, o = b * 81 + a; return [low, 0, 0.3, (wood[o] * (1 - p) + wood[o + 1] * p) * (1 - q) + (wood[o + 81] * (1 - p) + wood[o + 82] * p) * q] }, k, plan.step, this.w.size > 5000 ? 100 : 50)
  }
  /** A sheet for one piece of the land. */
  private sheet(t: Tile): HTMLCanvasElement {
    const image = document.createElement('canvas'); image.width = image.height = DOTS; const { h, mask, sea, step } = t, two = DOTS / CELLS, ice = this.w.def.water === 'ice' ? this.w.level ?? undefined : undefined, { woods } = this.w.land, wood = new Float32Array(17 * 17); if (woods) for (let j = 0, q = 0; j <= 16; j++) for (let i = 0; i <= 16; i++, q++) { const k = (j * 4 + PAD) * SIDE + i * 4 + PAD; wood[q] = woods.cover(t.x + i * 4 * step, t.z + j * 4 * step, h[k], Math.hypot(h[k + 1] - h[k], h[k + SIDE] - h[k]) / step) }
    const at = (a: ArrayLike<number>, i: number, j: number, each: number, o: number) => { const u = i / two, v = j / two, p = u | 0, q = v | 0, f = u - p, g = v - q, k = ((q + PAD) * SIDE + p + PAD) * each + o, n = SIDE * each; return (a[k] * (1 - f) + a[k + each] * f) * (1 - g) + (a[k + n] * (1 - f) + a[k + n + each] * f) * g }
    this.paint(image, DOTS, (i, j) => this.deep(at(h, i, j, 1, 0), t.x + i / two * step, t.z + j / two * step, this.w.level ?? -1e9), (i, j) => { const u = i / DOTS * 16, v = j / DOTS * 16, p = u | 0, q = v | 0, f = u - p, g = v - q, k = q * 17 + p; return [ice ?? sea[((j / two | 0) + PAD) * SIDE + (i / two | 0) + PAD], worn(at(mask, i, j, 4, 1) / 255, step), t.level < 3 ? at(mask, i, j, 4, 0) / 255 : 0.3, (wood[k] * (1 - f) + wood[k + 1] * f) * (1 - g) + (wood[k + 17] * (1 - f) + wood[k + 18] * f) * g] }, step / two, step, LINES[t.level]); return image
  }
  private make([l, i, j]: readonly number[]) { const { soil } = this; this.sheets.set(soil.key(l, i, j), { image: this.sheet(soil.piece(l, i, j)), turn: soil.turn, used: ++this.tick }) }
  /** Draws the land round a place, k pixels for a metre, as far as reach metres from it. */
  private draw(x: CanvasRenderingContext2D, cx: number, cz: number, k: number, reach: number, open?: [number, number]) {
    const [wide, high] = open ?? [reach, reach];
    const { map: m, soil, sheets } = this, until = performance.now() + (open ? OPEN : BUDGET); x.imageSmoothingEnabled = true; x.drawImage(m.canvas, (m.x - cx) * k, (m.z - cz) * k, m.w * k, m.h * k); if (m.w * k <= m.canvas.width * 1.5) return this.over(x, cx, cz, k)
    // The finest sheets that this scale can show, and the coarser ones below them for as long as those are missing.
    const best = clamp(Math.round(Math.log2(DOTS / CELLS / k)), 0, soil.top - 1), half = m.w / 2, todo: [number, number, number, number][] = []; for (let l = Math.min(soil.top - 1, best + 2); l >= best; l--) {
      const s = CELLS << l, a = (v: number) => Math.floor((v + soil.reach) / s); for (let j = a(Math.max(-half, cz - high)); j <= a(Math.min(half - 1, cz + high)); j++) for (let i = a(Math.max(-half, cx - wide)); i <= a(Math.min(half - 1, cx + wide)); i++) { const q = sheets.get(soil.key(l, i, j)); if (q) { q.used = ++this.tick; x.drawImage(q.image, (i * s - soil.reach - cx) * k, (j * s - soil.reach - cz) * k, s * k + 0.6, s * k + 0.6) } if (!q || l === best && q.turn !== soil.turn) todo.push([l, i, j, Math.hypot((i + 0.5) * s - soil.reach - cx, (j + 0.5) * s - soil.reach - cz) + (best + 2 - l) * s]) }
    } todo.sort((p, q) => p[3] - q[3]); const { g } = this.w; let n = 0; for (; n < todo.length && performance.now() <= until; n++) if (soil.ask(todo[n][0], todo[n][1], todo[n][2])) this.make(todo[n])
    // While tools let time run nobody looks at it; for a picture all of it is made, piece by piece.
    if (g.tool.hold && n < todo.length) g.assets.rough.set(this, async () => { for (; n < todo.length; n++) { this.make(todo[n]); if (n % 8 === 7) await new Promise((r) => setTimeout(r)) } }); if (sheets.size > MOST) { const old = [...sheets.entries()].sort((p, q) => p[1].used - q[1].used); for (const [key] of old.slice(0, MOST >> 2)) sheets.delete(key) } this.over(x, cx, cz, k)
  }
  private edge?: Path2D
  /** The line along which the wind gets up, in a square that has all of the map in it. */
  private border(F: number): Path2D {
    const { rim, land } = this.w, l: string[] = []; for (let i = 0; i < 96; i++) { const a = i / 96 * 6.28319, c = Math.cos(a), s = Math.sin(a); let lo = 0, hi = F; for (let q = 0; q < 14; q++) { const m = (lo + hi) / 2; if (land.out(c * m, s * m) > rim.from) hi = m; else lo = m } l.push(`${i ? 'L' : 'M'}${(c * lo).toFixed(0)} ${(s * lo).toFixed(0)}`) }
    return new Path2D(`${l.join('')}ZM${-F} ${-F}H${F}V${F}H${-F}Z`)
  }
  /** Rivers and roads are drawn as lines, never thinner than one can see; pools that the game has dug, and lava, in their own colours. */
  private over(x: CanvasRenderingContext2D, cx: number, cz: number, k: number) {
    const { land } = this.w; let brooks = 0; for (const q of this.w.g.water.all) if (q.line && q.alive && q.terrain === this.soil) brooks++; if (this.lines.length !== brooks + land.trails.length) this.lines = [...this.w.g.water.all.filter((q) => q.line && q.alive && q.terrain === this.soil).map(({ line: r, wide }) => ({ pts: r!, width: r![r!.length >> 1].w ?? wide, water: true, n: 6 })), ...land.trails.map((t) => ({ pts: t.pts, width: t.width, water: false, n: 8 }))]
    x.save(); x.scale(k, k); x.translate(-cx, -cz); x.lineCap = x.lineJoin = 'round'
    // Farther than this line the wind lets nobody fly.
    const F = this.far * 2; this.edge ??= this.border(F); if (!this.isle) { x.fillStyle = 'rgba(8,14,22,.4)'; x.fill(this.edge, 'evenodd') } x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 1.6 / k; x.setLineDash([9 / k, 7 / k]); x.stroke(this.edge); x.setLineDash([])
    for (const q of this.w.g.water.all) if (q.shore && q.alive && q.shore.r * k > 1) { const s = q.shore; x.beginPath(); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832, d = s.reach(a); x[i ? 'lineTo' : 'moveTo'](s.x + Math.cos(a) * d, s.z + Math.sin(a) * d) } x.closePath(); x.fillStyle = q.tint; x.fill(); x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 1 / k; x.stroke() }
    for (const l of this.lines) { const p = l.path ??= new Path2D(l.pts.map((q, i) => i % l.n && i < l.pts.length - 1 ? '' : `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.z.toFixed(1)}`).join('')), wide = Math.max(l.water ? 2 / k : l.width > 3.6 ? 2.4 / k : 1.7 / k, l.water ? l.width * 0.9 : l.width * 0.8); if (l.water) { x.strokeStyle = `rgb(${this.c.shallow.map((v, i) => Math.round(v * 0.5 + this.c.deep[i] * 0.5)).join()})`; x.lineWidth = wide; x.stroke(p) } else { const road = l.width > 3.6, large = road || wide * k > 3.5 /* else it is a line of dashes */; x.strokeStyle = large ? 'rgba(40,26,14,.6)' : 'rgba(255,244,214,.55)'; x.lineWidth = wide + (large ? 1.8 : 2.2) / k; x.stroke(p); x.strokeStyle = road ? '#f4e2b8' : large ? `rgb(${this.c.path.map((v) => Math.round(v * 0.55 + 105)).join()})` : '#6b4020'; x.lineWidth = wide; if (!large) x.setLineDash([6 / k, 3.5 / k]); x.stroke(p); x.setLineDash([]) } }
    // An airstrip is a light bar with a dark rim, at any scale long enough to be found, and the line in its middle once there is room for that.
    for (const { a, b, width } of land.strips) { x.lineCap = 'butt'; const w = Math.max(width, 5 / k), line = () => { x.beginPath(); x.moveTo(a.x, a.z); x.lineTo(b.x, b.z); x.stroke() }; x.strokeStyle = 'rgba(30,24,16,.75)'; x.lineWidth = w + 3 / k; line(); x.strokeStyle = '#efe6d2'; x.lineWidth = w; line(); if (w * k > 9) { x.strokeStyle = 'rgba(60,50,40,.8)'; x.lineWidth = 1.4 / k; x.setLineDash([10 / k, 8 / k]); line(); x.setLineDash([]) } } x.restore()
  }
}
