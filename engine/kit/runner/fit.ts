// Models of the game's own on the way. Each is as large as it was drawn, and what one sees is what one meets: a low jar can be jumped over, on a cake one runs at the
// height of its icing. Only what is too wide for its lane is made smaller as a whole, and what is long goes on along the way, one behind the other.
import { Vector3, type BufferAttribute, type Mesh, type Object3D } from 'three'
import { clamp } from '../../core/math'
import type { Game } from '../../game'
import { SHAPES } from './models'
import { SPECIES } from '../../world/species'
import { KINDS } from '../../char/creature-kinds'
import type { Sculpture } from '../../render/sculpt'
import type { RunnerModel, ThingKind } from './stretch'

/** What there is to know of a model, in metres. */
export interface Box {
  /** Across, from the ground to its top as it was drawn, and deep; its middle and its lowest place. */ w: number; h: number; d: number; x: number; z: number; y: number
  /** One gets through below its middle, so high over the ground; 0: one does not. */ open: number
  /** Round, seen from its side and from its front, so that it can roll. */ rolls: boolean; turns: boolean
  /** Which end is higher, 1 the front, and which side has more on it, 1 the one at +X. */ high: number; rich: number
}
const _v = new Vector3(), _a = new Vector3(), _b = new Vector3()

/** Measures a model once. */
export function boxOf(root: Object3D): Box {
  root.updateMatrixWorld(true); const at: number[] = [], lo = _a.setScalar(Infinity), hi = _b.setScalar(-Infinity), parts: { p: BufferAttribute; ix: ArrayLike<number> | null; from: number }[] = []
  root.traverse((o) => { const g = (o as Mesh).geometry; if (!g?.attributes.position || /_lod\d$/.test(o.name)) return; const p = g.attributes.position as BufferAttribute; parts.push({ p, ix: g.index?.array ?? null, from: at.length / 3 }); for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); at.push(_v.x, _v.y, _v.z); lo.min(_v); hi.max(_v) } })
  const w = Math.max(0.05, hi.x - lo.x), h = Math.max(0.05, hi.y), tall = Math.max(0.05, hi.y - lo.y), d = Math.max(0.05, hi.z - lo.z), x = (lo.x + hi.x) / 2, z = (lo.z + hi.z) / 2, y = lo.y, n = at.length / 3, mid = y + tall / 2; let under = hi.y, rolls = 0, turns = 0, front = -Infinity, back = -Infinity, right = 0, left = 0
  for (let i = 0; i < n; i++) { const X = at[i * 3] - x, Y = at[i * 3 + 1], Z = at[i * 3 + 2] - z; if (Math.hypot(Y - mid, Z) < (tall + d) * 0.285) rolls++; if (Math.hypot(Y - mid, X) < (tall + w) * 0.285) turns++; if (Z > d * 0.25) front = Math.max(front, Y); else if (Z < -d * 0.25) back = Math.max(back, Y); if (X > w * 0.25) right++; else if (X < -w * 0.25) left++ }
  // How high it is free below in its middle: of all faces that reach in there the lowest corner.
  for (const { p, ix, from } of parts) for (let i = 0, m = ix ? ix.length : p.count; i + 2 < m; i += 3) { const a = (from + (ix ? ix[i] : i)) * 3, b = (from + (ix ? ix[i + 1] : i + 1)) * 3, c = (from + (ix ? ix[i + 2] : i + 2)) * 3; if (Math.max(at[a], at[b], at[c]) > x - w * 0.2 && Math.min(at[a], at[b], at[c]) < x + w * 0.2) under = Math.min(under, at[a + 1], at[b + 1], at[c + 1]) }
  const like = (a: number, b: number) => a / b > 0.8 && a / b < 1.25; return { w, h, d, x, z, y, open: under > 0.5 && under > 0.35 * h ? under : 0, rolls: rolls > n * 0.85 && like(tall, d), turns: turns > n * 0.85 && like(tall, w), high: front >= back ? 1 : -1, rich: right >= left ? 1 : -1 }
}

/** The sizes of all models that lie on a way. What the kit draws itself is drawn to fit, what lives stands there as tall as it is, and what a function makes is only known when it has made it: these have none. */
export function boxes(g: Game): (m: RunnerModel | undefined) => Box | undefined {
  const known = new Map<unknown, Box>(); return (m) => {
    if (m === undefined || typeof m === 'function' || (m as { kind?: string }).kind || (m as { alive?: boolean }).alive || typeof m === 'string' && (m in SHAPES || m in SPECIES || m in KINDS || !g.assets.has('model', m) || g.assets.meta('model', m)?.rig)) return
    const key = typeof m === 'string' ? m : (m as Sculpture).shape ?? m; let b = known.get(key); if (!b) known.set(key, b = boxOf(typeof m === 'string' ? g.assets.model(m, 'g.runner').root : (m as Object3D).isObject3D ? m as Object3D : (m as Sculpture).copy())); return b
  }
}

/** Where it is to stand. */
export interface Room {
  /** Metres across that it has to close, how many lanes these are (0: it stands in none), and how wide one of them is. */ span: number; lanes: number; lane: number
  /** What the game has said, and how long such a thing usually is here. */ h?: number; long?: number; usual: number
  /** Free height under what hangs, and height that can be jumped over, for those who run. */ under: number; hop: number; /** Of a wall beside the way: -1 left, 1 right. */ side: number
}
/** How it stands there. */
export interface Fit {
  /** What the rules take it for. */ h: number; long: number; wide: number
  /** Copies side by side and one behind the other, how each is stretched along its own axes, how it is turned, and how high its foot is. */ nx: number; nz: number; sx: number; sy: number; sz: number; turn: number; up: number
  /** What had to be bent by more than a quarter, and how to draw it. */ told?: [what: string, fix: string]
}
/** By so much a model may be stretched one way and not the others before anybody says something. */ const QUARTER = 1.25
/** Things that go on along the way. */ const LONG: Partial<Record<ThingKind, true>> = { deck: true, rail: true, side: true }
const m = (n: number) => +n.toFixed(2), PI = Math.PI

export function fitOf(kind: ThingKind, b: Box, r: Room): Fit {
  // The front looks at whoever comes, that of a wall beside the way at the way. What is long lies along the way, however it was drawn; of a wedge the low end comes first.
  const poster = kind === 'side' && b.w >= b.d, crossed = poster || (kind === 'deck' || kind === 'rail') && b.w > b.d * 1.4, w = crossed ? b.d : b.w, d = crossed ? b.w : b.d
  const turn = poster ? r.side * PI / 2 : crossed ? PI / 2 : kind === 'side' ? b.rich * r.side > 0 ? 0 : PI : kind === 'ramp' && b.high > 0 ? 0 : PI
  // As wide as a lane, or as all it has to close if it was drawn for that. It keeps the size it has unless that is too much.
  const one = r.lanes < 2 || w > r.span * 0.7 ? r.span : r.lane, fits = Math.min(1, one * 1.12 / w); let k = fits, wide = fits, h = b.h, up = 0, nx = 1, told: Fit['told']
  if (kind === 'deck' || kind === 'ramp') {
    if (!r.lanes) nx = Math.max(1, Math.round(one / w)); wide = one / nx / w; k = clamp(wide, 1 / QUARTER, QUARTER); h = clamp(b.h * k, 0.5, kind === 'ramp' ? 1.9 : 3.4); if (wide > 1.6 || wide < 0.6) told = [`is ${m(w)} m wide and was made ${m(one / nx)} m wide`, `Draw it as wide as a lane: ${m(r.lane)} m.`]
  } else if (kind === 'high' && b.open) {
    const to = r.under / b.open; h = (b.h - b.open) * to; if (to > QUARTER || to < 1 / QUARTER) told = [`is open below up to ${m(b.open)} m and was made ${to < 1 ? 'lower' : 'higher'}: whoever runs here ${to < 1 ? 'would pass under it upright' : 'would not fit under it'}`, `Draw its opening ${m(r.under)} m high.`]
  } else if (kind === 'high') { k = wide = w < one * 0.6 ? Math.min(1.6, one / w) : fits; up = r.under - b.y * k; h = clamp((b.h - b.y) * k, 0.2, 1.6) }
  else if (kind === 'side') h = clamp(b.h, 2.4, 6)
  else { if (kind !== 'wall' && kind !== 'comes') k = Math.min(k, r.hop * (kind === 'rail' ? 1.2 : 1) / b.h); if (r.h) k = Math.min(r.h / b.h, one * 1.12 / w); wide = k; h = Math.max(kind === 'rail' ? 0.35 : 0.3, b.h * k) }
  if (r.h && !(kind === 'high' && b.open)) h = r.h; const gate = kind === 'high' && !!b.open, sy = gate ? r.under / b.open : kind === 'high' ? h / (b.h - b.y) : h / b.h
  if (!told && !gate && kind !== 'ramp' && (sy / k > QUARTER || k / sy > QUARTER)) told = [`is ${m(b.h)} m high and was made ${m(h)} m high`, r.h ? 'Draw it as high as you say with h, or leave h out: then it is as high as you drew it.' : `Draw it ${m(h)} m high.`]
  // Something narrow stands there several times, or it would look as if there were a way past it. What comes, crosses or is slid along is always one.
  const across = w * wide, room = r.lanes ? one : r.span; const alone = kind === 'rolls' || kind === 'rail' || kind === 'side'; if (!alone && kind !== 'comes' && kind !== 'deck' && kind !== 'ramp' && across < room * 0.6) nx = clamp(Math.floor(room / across), 1, 9); if (one !== r.span && !alone) nx *= r.lanes
  const deep = d * k, goes = !!LONG[kind] || kind !== 'ramp' && (r.long ?? 0) > deep * 1.3, long = r.long ?? (LONG[kind] || kind === 'ramp' ? r.usual : clamp(deep * 0.8, 0.3, 6)), nz = goes ? Math.max(1, Math.round(long / Math.max(0.2, deep))) : 1, sz = goes || kind === 'ramp' ? long / nz / d : k
  return { h, long, wide: across * nx, nx, nz, sx: crossed ? sz : wide, sy, sz: crossed ? wide : sz, turn, up, told }
}
