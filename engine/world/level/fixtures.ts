// Lamps of every kind: the thing that hangs or stands there, its flame or glass, and the light it gives.
import { Color, Vector3 } from 'three'
import type { Level } from './level'
import type { LevelRoom } from './map'
import type { LevelThing } from './things'
import { LevelLamp } from './light'
import { Rng, toColor } from '../../core/math'
import { FURNITURE } from './furniture'
import { WHITE as W } from './air'

interface Fixture {
  /** Library model or furniture. */ model?: string; /** Where the light sits, seen from the thing. */ at: [number, number, number]
  color: string; power: number; range: number; /** Radius of what shines. */ size: number; flicker?: number; /** Shines downwards only. */ down?: boolean; /** What is round it in worn places, where light falls in pools: 1 a tray, 2 a bell, 3 a tube (hoods.ts). */ hood?: number
  flames?: [number, number, number, number][]; halo?: number; /** The thing belongs to the ceiling. */ top?: boolean; /** Its light can be seen in dusty air: radius at the lamp, radius on the floor, strength. */ cone?: [number, number, number]; /** Uses another model when the first is missing. */ or?: string; solid?: boolean; /** What cameras keep out of: half its width, and how far it reaches above and below its light. */ eye?: [number, number, number]
}
const ring = (n: number, r: number, y: number, s: number, from = 0): [number, number, number, number][] => Array.from({ length: n }, (_, i) => { const a = from + i / n * 6.2832; return [Math.sin(a) * r, y, Math.cos(a) * r, s] })
export const FIXTURES: Record<string, Fixture> = {
  torch: { model: 'torch_wall', at: [0, 0.52, 0.34], color: '#ffb873', power: 3, range: 12, size: 0.14, flicker: 0.35, flames: [[0, 0.3, 0.2, 0.34]], halo: 1.7 },
  lantern: { eye: [0.2, 0.9, 0.35], model: 'lantern_wall', at: [0, 0.34, 0.86], color: '#ffcf96', power: 2.6, range: 11, size: 0.1, flicker: 0.1, flames: [[0, 0.2, 0.81, 0.13]], halo: 1.3 },
  chandelier: { eye: [0.62, 0.9, 0.25], model: 'chandelier', at: [0, -0.86, 0], color: '#ffc78c', power: 5, range: 14, size: 0.5, flicker: 0.15, flames: ring(8, 0.55, -0.92, 0.085, 0), halo: 2.4, top: true },
  candelabra: { model: 'candelabra_floor', at: [0, 1.5, 0], color: '#ffc283', power: 1.6, range: 8, size: 0.25, flicker: 0.25, flames: ring(8, 0.31, 1.29, 0.075, 0), halo: 1.1, solid: true },
  candles: { model: 'candelabra', at: [0, 0.6, 0], color: '#ffc283', power: 0.7, range: 6, size: 0.1, flicker: 0.3, flames: [[0.03, 0.44, 0, 0.07], [-0.17, 0.32, 0, 0.07], [0.17, 0.32, 0, 0.07]], halo: 0.8 },
  candle: { model: 'candle_2', at: [0, 0.36, 0], color: '#ffc283', power: 0.45, range: 5, size: 0.06, flicker: 0.35, flames: [[0.02, 0.23, 0, 0.075]], halo: 0.6 },
  brazier: { model: 'brazier', at: [0, 1.45, 0], color: '#ffb06a', power: 4.2, range: 14, size: 0.3, flicker: 0.35, flames: [[0, 0.9, 0, 0.55], [0.16, 0.88, 0.08, 0.36], [-0.15, 0.88, -0.06, 0.4]], halo: 2.6, solid: true },
  fire: { model: 'fireplace', at: [0, 0.75, 0.95], color: '#ffa65e', power: 5, range: 13, size: 0.4, flicker: 0.4, flames: [[0, 0.24, 0.36, 0.5], [0.24, 0.2, 0.36, 0.34], [-0.24, 0.2, 0.36, 0.38]], halo: 2, solid: true },
  campfire: { model: 'campfire', at: [0, 0.8, 0], color: '#ffad66', power: 5, range: 14, size: 0.35, flicker: 0.4, flames: [[0, 0.1, 0, 0.6], [0.2, 0.06, 0.1, 0.4], [-0.18, 0.06, -0.08, 0.42]], halo: 2.6 },
  panel: { model: 'lamp_panel', at: [0, -0.12, 0], color: '#f8f8f4', power: 4.2, range: 11, size: 0.6, down: true, halo: 1.5, top: true },
  tube: { model: 'lamp_tube', at: [0, -0.16, 0], color: W.tube, power: 3.6, range: 11, size: 0.6, down: true, hood: 1, halo: 1.4, top: true, cone: [0.5, 1.5, 0.3] },
  bay: { eye: [0.3, 1.3, 0.1], model: 'lamp_bay', at: [0, -1.35, 0], color: W.halogen, power: 8, range: 17, size: 0.25, down: true, hood: 2, halo: 2.4, top: true, cone: [0.24, 2.3, 1] },
  pendant: { eye: [0.22, 0.9, 0.15], model: 'lamp_pendant', at: [0, -0.95, 0], color: W.halogen, power: 3.4, range: 10, size: 0.18, down: true, hood: 2, halo: 1.3, top: true, cone: [0.18, 1.7, 0.75] },
  bulb: { eye: [0.08, 0.7, 0.1], model: 'lamp_bulb', at: [0, -0.7, 0], color: W.bulb, power: 2.6, range: 9, size: 0.08, halo: 0.9, top: true },
  bulkhead: { model: 'lamp_bulkhead', at: [0, -0.16, 0], color: W.halogen, power: 3, range: 10, size: 0.14, down: true, hood: 1, halo: 1, top: true, cone: [0.12, 1.5, 0.45] },
  theatre: { eye: [0.4, 1, 0.1], model: 'lamp_theatre', at: [0.32, -1.08, 0], color: W.tube, power: 4.4, range: 9, size: 0.34, down: true, hood: 2, halo: 1.5, top: true, cone: [0.36, 1.4, 1] },
  desk: { model: 'lamp_desk', at: [0, 0.42, 0.14], color: W.bulb, power: 2.8, range: 8, size: 0.1, halo: 0.7 },
  emergency: { model: 'lamp_emergency', at: [0, 0, 0.3], color: W.red, power: 0.8, range: 4.2, size: 0.1, halo: 0.8 },
  grow: { model: 'lamp_grow', at: [0, -0.42, 0], color: '#f4e4ea', power: 4.2, range: 11, size: 0.5, down: true, hood: 1, halo: 1.8, top: true },
  surgeon: { eye: [0.8, 1.2, 0.1], model: 'lamp_surgeon', at: [0, -1.26, 0], color: W.tube, power: 8, range: 12, size: 0.5, down: true, hood: 3, halo: 2.2, top: true, cone: [0.62, 1.7, 1] },
  spot: { model: 'lamp_spot', at: [0, -0.52, 0], color: W.halogen, power: 5.5, range: 11, size: 0.16, down: true, hood: 3, halo: 1.3, top: true, cone: [0.14, 1.5, 1.2] },
  mast: { model: 'lamp_mast', at: [0, 4.14, 0.75], color: W.sodium, power: 9, range: 17, size: 0.24, down: true, hood: 2, halo: 2.8, solid: true, cone: [0.2, 2.6, 1.1] },
  /* Light from things that shine themselves: screens, tanks, holes, windows. */ shine: { at: [0, 0, 0], color: W.screen, power: 2.4, range: 7, size: 0.7, halo: 1.6 },
  // Scanned lamps. `or` stands in where the build has not packed them.
  pipe: { model: 'real_lamp_pipe', or: 'desk', at: [0, 0.27, 0.12], color: W.bulb, power: 2.6, range: 8, size: 0.09, halo: 0.6 },
  lantern_oil: { model: 'real_lantern_oil', at: [0, 0.14, 0], color: W.oil, power: 1, range: 6.5, size: 0.05, flicker: 0.16, halo: 0.55 },
  candelabrum: { model: 'real_candelabra_3', at: [0, 0.8, 0], color: W.candle, power: 0.9, range: 6, size: 0.14, flicker: 0.28, flames: [], halo: 0.9 },
  oil: { model: 'real_lamp_oil', at: [0, 0.4, 0], color: W.oil, power: 1.2, range: 7, size: 0.08, flicker: 0.12, halo: 0.7 },
  hanging: { eye: [0.3, 1.2, 0.1], model: 'real_lamp_hanging', or: 'pendant', at: [0, -1.24, 0], color: W.halogen, power: 3.6, range: 11, size: 0.2, down: true, hood: 2, halo: 1.4, top: true, cone: [0.2, 1.8, 0.85] },
  screen: { at: [0, 0, 0], color: W.screen, power: 0.55, range: 5, size: 0.25, flicker: 0.14, halo: 0.9 },
  signal: { model: 'signal', at: [0, -0.14, 0.3], color: W.red, power: 0.5, range: 9, size: 0.08, halo: 0.9 }, buffer: { at: [0, 1.42, 0.3], color: W.red, power: 0.35, range: 6, size: 0.08, halo: 0.8 },
  exit: { model: 'sign_exit', at: [0, -0.02, 0.24], color: '#5cf09a', power: 0.14, range: 3, size: 0.2, halo: 0.4 },
  cage: { model: 'lamp_cage', at: [0, 0, 0.32], color: W.halogen, power: 2.2, range: 10, size: 0.08, halo: 1.5 },
  lamp: { model: 'lamp_floor', at: [0, 1.6, 0], color: W.bulb, power: 2.4, range: 9, size: 0.2, halo: 1.6, solid: true },
  nightstand: { model: 'nightstand', at: [0, 0.98, 0.05], color: W.bulb, power: 1.3, range: 7, size: 0.12, halo: 1.1, solid: true },
  strip: { model: 'lamp_strip', at: [0, 0, 0.35], color: '#cfe8f8', power: 2.6, range: 10, size: 0.6, halo: 2 },
  bar: { model: 'lamp_bar', at: [0, -0.2, 0], color: '#eaf3fa', power: 6, range: 14, size: 0.8, down: true, halo: 2.6, top: true },
  step: { model: 'lamp_step', at: [0, 0.1, 0.4], color: '#58c8ff', power: 0.8, range: 6, size: 0.5, halo: 1.6 },
  reactor: { model: 'reactor', at: [0, 2.1, 0], color: '#59d8ff', power: 9, range: 17, size: 1, halo: 5.5, solid: true },
  holo: { model: 'table_holo', at: [0, 1.5, 0], color: '#5fd4ff', power: 1.8, range: 7, size: 0.4, halo: 2.4, solid: true },
  toytorch: { model: 'toy_torch_mounted', at: [0, 0.85, 0.5], color: '#ffc48a', power: 3, range: 12, size: 0.16, flicker: 0.3, flames: [[0, 0.5, 0.36, 0.42]], halo: 1.9 },
  street: { model: 'low_streetlight_single', at: [0, 4.85, 0], color: '#ffd9a0', power: 5, range: 15, size: 0.25, halo: 3.2, solid: true },
  post: { model: 'lamp_post', at: [0.42, 2.25, 0], color: '#ffbf78', power: 3.4, range: 12, size: 0.14, flicker: 0.1, halo: 2, solid: true },
  crystals: { model: 'crystals', at: [0, 0.8, 0], color: '#7fb4ff', power: 3, range: 12, size: 0.4, halo: 3, solid: true },
  mushrooms: { model: 'mushrooms_glow', at: [0, 0.7, 0], color: '#48e0c0', power: 1.8, range: 9, size: 0.3, halo: 2 },
  tank: { model: 'tank', at: [0, 1.4, 0], color: '#40f0b0', power: 2.4, range: 9, size: 0.5, halo: 3, solid: true },
}
/** Small things that shine: which lamp is in them. */
export const LAMP_IN: Record<string, string> = { real_lantern_oil: 'lantern_oil', real_candelabra_3: 'candelabrum', real_lamp_oil: 'oil', real_lamp_pipe: 'pipe' }
/** Where screens are: across, up, forward, width, height, how far they lean back, colour. */
export const SCREENS: Record<string, [number, number, number, number, number, number, string]> = { real_television: [-0.075, 0.245, 0.236, 0.34, 0.27, 0, '#8fb4d8'], real_television_2: [0, 0.235, 0.176, 0.3, 0.24, 0, '#8fb4d8'], real_laptop_old: [0, 0.33, -0.1, 0.4, 0.28, -0.16, '#6fd8c0'] }
export interface LampOptions { power?: number; color?: string; model?: false; backup?: boolean; /** Never broken, however worn the place is. */ sure?: boolean; /** The thing it stands on or belongs to. */ on?: LevelThing; /** Burns without power too. */ always?: boolean }
/** Puts a fixture into a level. y is where it is mounted. */
export function addFixture(level: Level, kind: string, x: number, y: number, z: number, yaw: number, room: LevelRoom | undefined, o: LampOptions) {
  if (FIXTURES[kind].or && o.model !== false && !level.canPlace(FIXTURES[kind].model!)) kind = FIXTURES[kind].or!; const f = FIXTURES[kind]; if (!f) return
  // Under a round ceiling lamps hang lower at the sides, and on its walls they come in with the wall.
  const V = room && level.vaults, up = y - level.origin.y - (room?.floor ?? 0) * level.shell.rise; if (V && f.top) y = Math.min(y, V.top(room.id, x, z)); else if (V && !f.solid && up > 1.2) { const nx = Math.round(Math.sin(yaw)), nz = Math.round(Math.cos(yaw)), off = V.lean({ x, z, nx, nz, room: room.id }, up + 0.2); x += nx * off; z += nz * off }
  const c = Math.cos(yaw), s = Math.sin(yaw), g = kind === 'chandelier' ? Math.min(1, ((room ? level.tallOf(room) : level.skin.tall) - 2.2) / 1.2) : 1, P = (a: number, b: number, d: number): [number, number, number] => [x + (a * c + d * s) * g, y + b * g, z + (d * c - a * s) * g], id = room?.id ?? -1, floor = room?.floor ?? 0, tone = level.style.lamps?.tone, k = level.style.lamps?.power ?? 1
  // Close walls throw much light back: strong lamps burn lower in small rooms.
  const dim = room && f.power > 2 ? Math.min(1, Math.max(0.58, Math.sqrt(room.size[0] * room.size[1]) / 7)) : 1; const n = level.lamps.length, wear = room ? level.wearOf(room) : level.wear, u = wear > 0 && !f.flames && !o.sure ? new Rng(`${level.seed}/lamp ${n}`).next() : 1, first = !level.lamps.some((l) => l.room === id), off = !first && u < wear * 0.34 && `${f.model}_off` in FURNITURE, bad = off || (u < wear * (first ? 0.16 : 0.5)), what = off ? f.model + '_off' : f.model!
  let thing = o.model === false || !f.model ? o.on : undefined; if (f.model && o.model !== false && level.canPlace(f.model)) thing = level.place(what, x, y, z, yaw, { room: id, floor, scale: g, top: f.top, solid: f.solid, low: f.solid && !/^(street|post|mast)$/.test(kind), far: f.top ? 90 : 70, on: o.on })
  if (kind === 'mast' && f.solid && o.model !== false) { const b = level.bulk.at(-1); if (b && b.x === x && b.z === z) Object.assign(b, { shape: 'drum', w: 0.14, d: 0.14 }) } // only its pole stands in the way, not the air under its arm
  if (!f.top && !f.solid && y - level.origin.y - floor * level.shell.rise > 1.3) { const [hx, , hz] = P(...f.at); level.hung.push({ x: hx, z: hz, floor }) }
  const look = room && level.shell.paint(room.id), own = f.flames || /^(emergency|exit|shine|grow)$/.test(kind) ? undefined : look?.tone; const color = toColor(o.color ?? own ?? (tone && !f.flames ? tone : f.color), new Color()), l = new LevelLamp(new Vector3(...P(...f.at)), color, (o.power ?? 1) * f.power * k * dim, f.range * (level.style.lamps?.range ?? 1), f.size, bad ? 0.9 : f.flicker ?? 0, !!f.down, floor, !!room?.outside || !!look?.open); l.room = id; l.on = !off; if (wear > 0.25 && f.down) l.hood = f.hood ?? 0; l.backup = !!o.backup; l.always = !!o.always; level.lamps.push(l); if (thing) thing.lamp ??= l
  const bulk = f.eye; if (bulk && o.model !== false) { const [bx, by, bz] = P(...f.at), [r, up, down] = bulk; level.shell.boxes.push({ what: 'eye', x0: bx - r * g, x1: bx + r * g, y0: by - down * g, y1: by + up * g, z0: bz - r * g, z1: bz + r * g }) }
  if (f.flames?.length) { const hot = new Color(o.color ?? '#ff8a30'); for (const [a, b, d, size] of f.flames) level.glow.flame(...P(a, b, d), size * g, hot, l, f.top) }
  if (f.cone && level.dusty(room)) { const [bx, by, bz] = P(...f.at), h = by - level.origin.y - floor * level.shell.rise; if (h > 1.2) level.glow.cone(bx, by, bz, h, f.cone[0] * g, f.cone[0] * g + f.cone[1] * Math.min(1, h / 3), color, f.cone[2] * (off ? 0 : 1) * Math.min(1.25, 0.6 + (look?.air?.[1] ?? 0.012) * 22), l) }
  if (f.halo) level.glow.halo(...P(...f.at), f.halo, color, f.down ? 0.55 : 1, l)
  return l
}
