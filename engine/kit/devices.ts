// What one works with in old places: safes, keypads, levers, valves, fuse boxes, generators. They stand at the wall, move under the hand, are heard, and stay done.
import { MeshBasicMaterial, Object3D, SphereGeometry, Mesh, Vector3, Color } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, pickNamed, warn } from '../core/errors'
import { clamp, toVec, type Place } from '../core/math'
import { finishSculpt, Maker } from '../render/sculpt'
import type { Character } from '../char/character'
import { ringOf } from './combat'
import { glints } from './supplies'
import { askCode, codeOf, online } from './code'
import { t } from '../ui/lines'

interface Kind { /** Width, height, depth. */ size: [number, number, number]; /** Hangs on the wall this high, measured to its middle. */ hung?: number; label: string; hold?: number; /** Heard while it is worked, and how often. */ works?: [string, number, number]; done: [string, number]; /** Metres at which it is heard when it is done. */ noise: number }
const KINDS = {
  safe: { size: [0.62, 0.84, 0.56], label: t`Open the safe`, done: ['door_unlock_open', 0.8], noise: 5 },
  keypad: { size: [0.16, 0.24, 0.05], hung: 1.35, label: t`Enter the code`, done: ['beep_double', 1], noise: 3 },
  lever: { size: [0.24, 0.42, 0.14], hung: 1.25, label: t`Pull the lever`, hold: 0.7, done: ['switch_lever_1', 0.75], noise: 10 },
  valve: { size: [0.62, 1.5, 0.34], label: t`Turn the valve`, hold: 4, works: ['gate_metal', 0.8, 0.55], done: ['impact_metal', 0.6], noise: 12 },
  fusebox: { size: [0.5, 0.72, 0.17], hung: 1.4, label: t`Switch on the power`, hold: 1.2, done: ['switch_lever_2', 0.7], noise: 8 },
  generator: { size: [1.1, 0.9, 0.7], label: t`Start the generator`, hold: 4, works: ['lever_rifle_cycle_1', 0.55, 0.7], done: ['car_start', 0.8], noise: 30 },
} satisfies Record<string, Kind> as unknown as Record<DeviceKind, Kind>
export type DeviceKind = 'safe' | 'keypad' | 'lever' | 'valve' | 'fusebox' | 'generator'
export interface DeviceOptions {
  /** Where, about: without rot it goes to the nearest piece of free wall and looks into the room. */ at: Place
  /** Which way its front looks, in radians. Then it stands exactly at at. */ rot?: number
  /** What opens it: '1934' or 'RAVEN'. The player turns wheels or presses keys; a wrong try is heard. For safe and keypad. */ code?: string
  /** The world goes on while the code is entered. Default: it waits for somebody who plays alone. */ live?: boolean
  /** Said on the prompt. */ label?: string
  /** Seconds the button is held; half done stays half done. 0: at once. */ hold?: number
  /** What is still missing, told to whoever tries: needs: () => !s.fuse && 'A *fuse* is missing.' */ needs?: (who: any) => string | false | undefined
  /** Return false and it is not offered at all. */ when?: (who: any) => boolean
  /** What it does, when it has moved. */ run?: (who: any, self: Device) => void
  /** It can be worked again and again: a lever goes to and fro, done tells which way it is. */ again?: boolean
  color?: string
  tag?: string | string[]
}
export class Device extends Entity {
  /** Done, open, switched on. */ done = false
  /** Where something can lie in it or on it: on the shelf of an open safe. */ readonly shelf = new Vector3()
  /** @internal 0 to 1, as it is drawn */ shown = 0; /** @internal */ lamp?: Mesh; /** @internal */ due = 0
  constructor(g: Game, readonly kind: DeviceKind, readonly o: DeviceOptions, object: Object3D, at: Vector3, rot: number) { super(g, { pos: at, rot, tag: [kind, ...(typeof o.tag === 'string' ? [o.tag] : o.tag ?? [])], name: kind }, object) }
  /** Puts it into a state without running anything: device.set(true). */
  set(on = true) { this.done = on; this.shown = on ? 1 : 0; pose(this, this.shown); return this }
}
declare module '../game' { interface Game {
  /** Something to work with that stands at the wall, moves, sounds and shows how far one is: g.device('safe', { at: l.at(2, 3), code: '1934', run: (who, safe) => g.pickup({ shape: 'key', pos: safe.shelf }) }). Kinds: safe, keypad, lever, valve, fusebox, generator. */
  device(kind: DeviceKind, o: DeviceOptions): Device
} }

function build(kind: DeviceKind, color?: string): Object3D {
  const m = new Maker(12), [w, h, d] = KINDS[kind].size
  if (kind === 'safe') {
    const c = color ?? '#39463f', t = 0.05; m.paint(c, 'matte'); m.both(() => m.box(t, h, d, 0.012).at(w / 2 - t / 2, h / 2 + 0.03, 0)); for (const y of [0.03 + t / 2, h + 0.03 - t / 2]) m.box(w, t, d, 0.012).at(0, y, 0); m.box(w, h, t, 0.01).at(0, h / 2 + 0.03, -d / 2 + t / 2)
    m.paint('#1a1c1b', 'metal'); for (const s of [-1, 1]) m.both(() => m.cylinder(0.035, 0.04).at(w / 2 - 0.07, 0.02, s * (d / 2 - 0.07))); m.paint('#4c4f4a', 'metal'); m.box(w - t * 2, 0.015, d - 0.14, 0.003).at(0, h * 0.5, -0.02)
    const z = d / 2, q = w - 0.02; m.part('door', [-w / 2 + 0.01, 0, z], () => {
      m.paint(c, 'matte'); m.box(q, h - 0.02, 0.075, 0.012).at(0, h / 2 + 0.03, z); m.box(q - 0.1, h - 0.14, 0.02, 0.01).at(0, h / 2 + 0.03, z + 0.042)
      m.paint('#b99a55', 'metal'); m.cylinder(0.075, 0.018, { sides: 32 }).turn(Math.PI / 2).at(-0.06, h * 0.62, z + 0.06); m.box(0.17, 0.05, 0.006, 0.002).at(0, h * 0.84, z + 0.055); m.both((s = 1) => m.cylinder(0.018, 0.16).at(-q / 2 - 0.004 + 0 * s, h * 0.5 + s * h * 0.27, z + 0.01))
      m.paint('#20231f', 'metal'); m.cylinder(0.05, 0.03, { sides: 24, top: 0.042 }).turn(Math.PI / 2).at(-0.06, h * 0.62, z + 0.078); m.paint('#e8e0c8', 'paint'); m.around(20, 0.063, (i) => m.box(0.003, i % 5 ? 0.008 : 0.014, 0.003, 0).turn(Math.PI / 2)).turn(Math.PI / 2).at(-0.06, h * 0.62, z + 0.071)
      m.paint('#c8ccc6', 'metal'); m.cylinder(0.026, 0.07).turn(Math.PI / 2).at(0.12, h * 0.42, z + 0.08); m.group(() => { for (let i = 0; i < 3; i++) m.capsule(0.011, 0.14).at(0, 0.075, 0).turn(0, 0, i * Math.PI * 2 / 3) }).at(0.12, h * 0.42, z + 0.108)
      m.paint('#8f938c', 'metal'); m.row(3, 0.2, () => m.cylinder(0.016, 0.06).turn(0, 0, Math.PI / 2), 'y').at(q / 2 + 0.004, h / 2 + 0.03, z - 0.01)
    }); return finishSculpt(m, { fade: 0.18, vary: 0.05, shade: 0.8 }, 14)
  }
  if (kind === 'keypad') {
    m.paint(color ?? '#53585a', 'metal'); m.box(w, h, 0.03, 0.008).at(0, 0, 0); m.paint('#0c1210', 'gloss'); m.box(w - 0.04, 0.04, 0.006, 0.002).at(0, h / 2 - 0.04, 0.016); m.paint('#c9cbc4', 'plastic'); for (let r = 0; r < 4; r++) for (let c = -1; c < 2; c++) m.box(0.03, 0.026, 0.012, 0.004).at(c * 0.04, 0.035 - r * 0.036, 0.018); m.paint('#222625', 'metal'); m.both(() => { for (const y of [-1, 1]) m.cylinder(0.005, 0.006).turn(Math.PI / 2).at(w / 2 - 0.012, y * (h / 2 - 0.012), 0.016) }); m.tube([[0, h / 2, 0], [0.004, h / 2 + 0.5, -0.004], [0, h / 2 + 1.4, -0.006]], 0.008, 6)
    return finishSculpt(m, { fade: 0.1, vary: 0.04, shade: 0.8 }, 12)
  }
  if (kind === 'lever') {
    m.paint('#33383a', 'metal'); m.box(w, h, 0.05, 0.01).at(0, 0, -0.03); m.paint(color ?? '#6f6a35', 'paint'); m.box(w - 0.05, h - 0.06, 0.05, 0.012).at(0, 0, 0.01); m.paint('#0b0c0c', 'metal'); m.box(0.035, h - 0.14, 0.01, 0.002).at(0, 0, 0.034); m.paint('#a9aca6', 'metal'); m.both(() => { for (const y of [-1, 1]) m.cylinder(0.01, 0.012, { sides: 6 }).turn(Math.PI / 2).at(w / 2 - 0.014, y * (h / 2 - 0.016), -0.002) })
    m.part('arm', [0, 0, 0.02], () => { m.paint('#9ca09a', 'metal'); m.cylinder(0.035, 0.05).turn(0, 0, Math.PI / 2).at(0, 0, 0.03); m.capsule(0.012, 0.22).turn(Math.PI / 2).at(0, 0, 0.14); m.paint('#8e1f18', 'gloss'); m.capsule(0.022, 0.07).turn(Math.PI / 2).at(0, 0, 0.27) }); m.paint('#565b5c', 'metal'); m.tube([[0, h / 2 - 0.02, -0.03], [0, h / 2 + 1.5, -0.035]], 0.016, 8)
    return finishSculpt(m, { fade: 0.12, vary: 0.05, shade: 0.8 }, 12)
  }
  if (kind === 'valve') {
    m.paint('#596163', 'metal'); m.pipe([[0.2, 0, -0.06], [0.2, 0.72, -0.06], [-0.2, 0.72, -0.06], [-0.2, 2.5, -0.06]], 0.062, 0.1, 14); for (const [x, y] of [[0.2, 0.05], [0.2, 0.5], [-0.2, 1.1]] as const) { m.cylinder(0.105, 0.03, { sides: 18 }).at(x, y, -0.06); m.cylinder(0.105, 0.03, { sides: 18 }).at(x, y + 0.036, -0.06); m.around(6, 0.084, () => m.cylinder(0.011, 0.1, { sides: 6 })).at(x, y + 0.018, -0.06) }
    m.ball(0.12).scale(1, 1.05, 0.9).at(0, 0.72, -0.06); m.cylinder(0.045, 0.2).turn(Math.PI / 2).at(0, 0.98, 0.0); m.cylinder(0.05, 0.28).at(0, 0.86, -0.06); m.paint('#a7a08a', 'metal'); m.cylinder(0.014, 0.12).turn(Math.PI / 2).at(0, 0.98, 0.13)
    m.part('wheel', [0, 0.98, 0.15], () => { m.paint(color ?? '#8c2a1c', 'paint'); m.ring(0.21, 0.019).turn(Math.PI / 2).at(0, 0.98, 0.15); m.cylinder(0.038, 0.05).turn(Math.PI / 2).at(0, 0.98, 0.15); for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; m.tube([[0, 0.98, 0.155], [Math.cos(a) * 0.11, 0.98 + Math.sin(a) * 0.11, 0.165], [Math.cos(a) * 0.205, 0.98 + Math.sin(a) * 0.205, 0.15]], 0.012, 8) } })
    m.paint('#d8d3c0', 'paint'); m.cylinder(0.07, 0.03, { sides: 24 }).turn(Math.PI / 2).at(-0.2, 1.42, 0.03); m.paint('#8f938c', 'metal'); m.ring(0.072, 0.008).turn(Math.PI / 2).at(-0.2, 1.42, 0.045); m.cylinder(0.014, 0.08).turn(Math.PI / 2).at(-0.2, 1.42, -0.01); m.part('hand', [-0.2, 1.42, 0.05], () => { m.paint('#a01c14', 'paint'); m.box(0.006, 0.055, 0.004, 0).at(-0.2, 1.442, 0.05) })
    return finishSculpt(m, { fade: 0.2, vary: 0.05, shade: 0.8 }, 12)
  }
  // Fuse box: open door, rows of fuses, one big switch.
  const c = color ?? '#5b665f'; m.paint(c, 'matte'); m.both(() => m.box(0.02, h, d - 0.02, 0.004).at(w / 2 - 0.01, 0, 0)); m.both((s = 1) => m.box(w, 0.02, d - 0.02, 0.004).at(0, s * (h / 2 - 0.01), 0)); m.paint('#2b3030', 'metal'); m.box(w - 0.02, h - 0.02, 0.02, 0.002).at(0, 0, -d / 2 + 0.03); m.both((s = 1) => m.box(w, 0.02, d - 0.02, 0.004).at(0, -s * (h / 2 - 0.01), 0))
  m.paint('#e4ddc8', 'enamel'); for (const y of [0.24, 0.13]) m.row(5, 0.078, () => { m.box(0.056, 0.085, 0.05, 0.008); m.cylinder(0.014, 0.06).at(0, 0, 0.032) }, 'x').at(-0.015, y, -0.02); m.paint('#1b1e1e', 'plastic'); m.box(0.2, 0.24, 0.05, 0.01).at(0.06, -0.12, -0.02); m.paint('#b88b3a', 'metal'); for (const x of [-0.17, -0.12]) m.tube([[x, 0.2, -0.03], [x - 0.01, 0, -0.02], [x + 0.03, -0.3, -0.03]], 0.007, 6)
  m.part('arm', [0.06, -0.12, 0.01], () => { m.paint('#8d9290', 'metal'); m.box(0.12, 0.016, 0.11, 0.004).at(0.06, -0.12, 0.05); m.paint('#a3261c', 'gloss'); m.cylinder(0.018, 0.15).turn(0, 0, Math.PI / 2).at(0.06, -0.12, 0.11) }); m.part('door', [-w / 2, 0, d / 2 - 0.01], () => { m.paint(c, 'matte'); m.box(w, h, 0.014, 0.004).at(0, 0, d / 2 - 0.01); m.paint('#d9b52c', 'paint'); m.plate([[-0.07, -0.055], [0.07, -0.055], [0, 0.07]], 0.003).at(0, 0.12, d / 2) }); m.paint('#565b5c', 'metal'); m.both(() => m.tube([[0.1, h / 2 - 0.02, -0.04], [0.1, h / 2 + 1.4, -0.045]], 0.016, 8))
  return finishSculpt(m, { fade: 0.12, vary: 0.05, shade: 0.8 }, 12)
}
const RED = new Color(2.6, 0.16, 0.08), GREEN = new Color(0.2, 2.4, 0.5), smooth = (t: number) => t * t * (3 - 2 * t)
/** Everything that moves, for how far it is. */
function pose(e: Device, k: number) {
  const part = (n: string) => e._ob.getObjectByName(n), s = smooth(clamp(k)), door = part('door'), arm = part('arm'), wheel = part('wheel'), hand = part('hand'); if (e.kind === 'safe' && door) door.rotation.y = -1.9 * s; if (e.kind === 'fusebox' && door) door.rotation.y = -2.05
  if (arm) arm.rotation.x = e.kind === 'lever' ? -0.85 + 1.7 * s : -0.6 + 1.2 * s; if (wheel) wheel.rotation.z = -k * 13; if (hand) hand.rotation.z = 2.1 - 4 * k; if (e.lamp) (e.lamp.material as MeshBasicMaterial).color.copy(e.done ? GREEN : RED)
}
const _d = new Vector3(), _f = new Vector3()
/** The nearest piece of wall in the room of a place, and the way that looks into the room. Furniture that stands there makes room. undefined: there is none. */
export function wallNear(g: Game, at: Vector3, size: readonly [number, number, number], hung?: number): { pos: Vector3; rot: number } | undefined {
  const l = ((g as any)._levels?.() ?? []).find((x: any) => x.under?.(at)?.room); if (!l) return; const room = l.under(at).room, [w, h, d] = size, floor = l.under(at).pos?.y ?? at.y, turn = l.yaw ?? 0, low = hung ? hung - h / 2 : 0.3, high = hung ? hung + h / 2 : Math.max(0.5, h - 0.08), over = floor + Math.min(2.3, (l.tall ?? l.style?.skin?.tall ?? 2.6) - 0.3), reach = Math.max(2.6, (l.cell ?? 2) * 1.4); let best: { pos: Vector3; rot: number } | undefined, least = Infinity
  for (let i = 0; i < 49; i++) {
    const x = at.x + ((i % 7) - 3) * 0.5, z = at.z + (Math.floor(i / 7) - 3) * 0.5; if (l.roomAt([x, floor, z]) !== room) continue
    for (let q = 0; q < 4; q++) {
      const a = turn + q * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a), hit = g.physics.ray(_f.set(x, over, z), _d.set(dx, 0, dz), { max: reach }); if (!hit) continue; const px = x + dx * (hit.dist - d / 2 - 0.02), pz = z + dz * (hit.dist - d / 2 - 0.02), far = Math.hypot(px - at.x, pz - at.z); if (far >= least - 0.01 || l.under([x + dx * (hit.dist + 0.3), floor, z + dz * (hit.dist + 0.3)])?.room === room) continue // a beam
      // Up there one sees the wall over the furniture; below it nothing may be open: no door, no window.
      let flat = true; for (const s of [-1, 0, 1]) for (const y of [over, floor + low, floor + high]) { const n = g.physics.ray(_f.set(x + dz * s * w * 0.55, y, z - dx * s * w * 0.55), _d, { max: reach + 0.1 }); if (!n || (y === over ? Math.abs(n.dist - hit.dist) > 0.04 : n.dist > hit.dist + 0.04)) { flat = false; break } } if (!flat) continue
      if (g.entities.some((e: any) => e.is?.('door') ? Math.hypot(e.pos.x - px, e.pos.z - pz) < 0.75 + w / 2 : e.data.$at && Math.hypot(e.pos.x - px, e.pos.z - pz) < (e.data.$at + w) / 2 + 0.06)) continue
      least = far; best = { pos: new Vector3(px, floor + (hung ?? 0), pz), rot: a + Math.PI }
    }
  }
  if (best) { // whatever stands or hangs there goes
    const { pos, rot } = best, s = Math.sin(rot), c = Math.cos(rot); for (const t of [...l.things]) { if (!t.here || t.base) continue; const x = t.pos.x - pos.x, z = t.pos.z - pos.z, across = Math.abs(x * c - z * s), out = x * s + z * c, k = Math.abs(Math.cos(t.yaw - rot)) > 0.7, tw = t.size[k ? 0 : 2] / 2, td = t.size[k ? 2 : 0] / 2; if (across < tw + w / 2 + 0.04 && out > -d / 2 - 0.08 /* on this side of the wall */ && out - td < (hung ? 0.5 : d / 2 + 0.7) && t.pos.y - floor < 2.2 && (!hung || t.pos.y + t.size[1] > floor + low - 0.12)) t.take() }
  }
  return best
}
/** Nothing to hang it on. */
export const loose = (what: string) => warn(`${what}: there is no free wall near that place, so it hangs in the air.`, 'Give a place in a room of g.level, or one before a wall of your own and the way it faces: { at: [x, z], rot: Math.PI }.')
/** A place on the floor where something small can lie: not inside a cupboard, but on a table that stands there. */
export function lay(g: Game, at: Vector3, room = 0.2): Vector3 {
  const l = ((g as any)._levels?.() ?? []).find((x: any) => x.under?.(at)?.room); if (!l) return at; const floor = l.under(at).pos?.y ?? at.y; if (Math.abs(at.y - floor) > 0.3) return at
  for (const t of l.things) { if (!t.here || t.base) continue; const x = at.x - t.pos.x, z = at.z - t.pos.z, s = Math.sin(t.yaw), c = Math.cos(t.yaw), up = t.top - floor; if (Math.abs(x * c - z * s) < t.size[0] / 2 && Math.abs(x * s + z * c) < t.size[2] / 2 && up > 0.35 && up < 1.15 && /table|desk|bench|counter|commode|nightstand|crate|sideboard/.test(t.name)) return at.set(at.x, t.top, at.z) }
  return l.free([at.x, floor, at.z], room) ? at : at.copy(l.nearest([at.x, floor, at.z], room))
}
export const devicesPlugin: Plugin = {
  name: 'devices', order: 9,
  install(g) {
    g.device = (kind, o) => {
      pickNamed(KINDS, kind, 'device', 'g.device()'); check(o, 'DeviceOptions', 'g.device'); const K = KINDS[kind]; if (o.at === undefined) fail(`g.device('${kind}') was not told where.`, `Example: g.device('${kind}', { at: l.at(2, 3), run: () => … }).`); if (kind === 'keypad' && !o.code) fail("g.device('keypad') has no code.", "Give it one: { code: '4711' }, or take a 'lever'.") ; if (o.code && kind !== 'safe' && kind !== 'keypad') fail(`g.device('${kind}') takes no code.`, "Only 'safe' and 'keypad' do. Put a keypad beside it."); if (o.code) codeOf(o.code, (x) => `g.device('${kind}', { code: ${x} })`, 'code')
      const p = toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z), 'g.device at'), w = o.rot === undefined ? wallNear(g, p, K.size, K.hung) : undefined, pos = w?.pos ?? p; if (!w && K.hung && o.rot === undefined) loose(`g.device('${kind}')`); if (!w && K.hung && (Array.isArray(o.at) ? o.at.length < 3 : true)) pos.y += K.hung
      const ob = kind === 'generator' ? g.assets.model('real_generator', 'g.device').root.clone(true) : build(kind, o.color), e = new Device(g, kind, o, ob, pos, w?.rot ?? o.rot ?? 0); g.physics.add(e, { body: 'static', shape: 'box' }); e.data.$at = Math.max(K.size[0], K.size[2]); e.data.$bulk = [K.hung ? 0 : kind === 'valve' ? 0.98 : K.size[1] / 2, Math.min(0.4, K.size[1] / 2)]; if (kind === 'safe') e.shelf.set(0, 0.47, 0).applyAxisAngle(_up, e.yaw).add(e.pos); else e.shelf.copy(e.pos)
      if (kind === 'keypad') { e.lamp = new Mesh(new SphereGeometry(0.007, 10, 8), new MeshBasicMaterial({ color: RED })); e.lamp.position.set(0.045, 0.08, 0.021); e.lamp.userData.noCollide = true; ob.add(e.lamp) } pose(e, 0); let trying = false
      const finish = (who: any) => { e.done = !e.done; g.sfx?.(K.done[0] as any, { at: e, pitch: K.done[1] }); if (e.done) g.noise?.(e.pos, K.noise, who); e.due = kind === 'safe' ? 0.75 : 0.25; e.data.$by = who }
      g.use(e, { label: o.label ?? K.label, hold: (o.code ? 0 : o.hold ?? K.hold) || undefined, needs: o.needs, when: (who) => (!e.done || !!o.again) && !e.due && !trying && (!o.when || o.when(who)), run: (who: Character) => {
        if (!o.code) { finish(who); return } trying = true; void askCode(g, { title: o.label ?? K.label, answer: o.code, look: kind === 'safe' ? 'wheels' : 'keys', live: o.live, player: who.player, wrong: () => { if (!online(g)) g.noise?.(e.pos, 9, who) } }).then((ok) => { trying = false; if (ok && e.alive) finish(who) })
      } }); return e
    }
  },
  tick(g, dt) {
    for (const e of g.entities) {
      if (!(e instanceof Device)) continue; const K = KINDS[e.kind]; if (e.due > 0 && (e.due -= dt) <= 0) { e.due = 0; e.emit('done', e.done); e.o.run?.(e.data.$by, e) }
      // Whoever works it hears it.
      if (K.works) for (const p of g.players) { const u = p.data.$use as any; if (u?.e !== e || e.done) continue; const got = ringOf(u, p), was = e.data.$got ?? 0; if (got > was + 1e-6) { if ((e.data.$tick = (e.data.$tick ?? 0) - dt) <= 0) { e.data.$tick = K.works[1]; g.sfx?.(K.works[0] as any, { at: e, volume: 0.35, pitch: K.works[2] * (0.92 + got * 0.25) }); g.noise?.(e.pos, 7, p.entity) } } e.data.$got = got }
    }
  },
  frame(g, dt) {
    glints(g)
    for (const e of g.entities) {
      if (!(e instanceof Device)) continue; let to = e.done ? 1 : 0; if (!e.done && !e.due) for (const p of g.players) { const u = p.data.$use as any; if (u?.e === e) to = Math.max(to, ringOf(u, p)) } if (!e.done && e.kind === 'safe') to = 0; if (!e.done && KINDS[e.kind].works && to < e.shown) to = Math.max(to, e.data.$got ?? 0)
      if (Math.abs(to - e.shown) > 1e-4 || e.lamp) { e.shown += (to - e.shown) * (1 - Math.exp(-dt * (e.kind === 'safe' ? 3.2 : 12))); pose(e, e.shown) } if (e.kind === 'generator' && e.done) { e._ob.position.y += Math.sin(g.time * 90) * 0.0012 }
    }
  },
}
const _up = new Vector3(0, 1, 0)
