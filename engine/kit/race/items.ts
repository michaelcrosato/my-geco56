// Items for races: boxes to drive through, a draw that favours those behind, and ten things to use on each other.
import { BatchedMesh, Matrix4, Mesh, Object3D, Quaternion, SphereGeometry, Vector3, type BufferGeometry, type Material } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { check, fail, pickNamed, suggest } from '../../core/errors'
import { clamp, lerp, Rng, smooth, yawOf } from '../../core/math'
import { Shader } from '../../gpu/shader'
import { atDetail, egg, lathe, LIGHT, loft, paintMaterial, plate, quad, rbox, Shop, tube, warp, type P3 } from '../garage/bodyshop'
import type { Vehicle } from '../vehicle'
import type { TrackNear } from '../../world/track'
import type { Hazard } from './driver'
import type { Race, Racer } from './race'
import { t } from '../../ui/lines'

/** One item. Give your own to g.race({ items: { add: { … } } }). */
export interface ItemOptions {
  /** Shown to players. */
  label: string
  /** What it does, in a few words, for How to play. */
  text?: string
  /** A library icon by name. */
  icon?: string
  /** Or your own picture: SVG or HTML. */
  art?: string
  /** #rrggbb behind the picture. */
  color?: string
  /** How often it comes up in front, in the middle and at the back of the field. 1 is average, 0 never. */
  odds?: [number, number, number]
  /** How many times it can be used. Default 1. */
  uses?: number
  /** What it does. Return false to keep it. */
  use: (race: any, racer: any) => void | boolean
  /** When a computer driver should use it. Default: a few seconds after getting it. */
  when?: (race: any, racer: any) => boolean
}
export interface ItemsOptions {
  /** Which of the ready ones to have: boost, triple, homing, shot, trap, shield, star, lightning, bomb, swap. Default all. */
  only?: string[]
  /** Your own, by name, or changes to ready ones: { boost: { label: 'Chilli', art: '<svg…>' } }. */
  add?: Record<string, any>
  /** Seconds until a box comes back. Default 1.8. */
  every?: number
}

const svg = (body: string) => `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">${body}</svg>`, FLAME = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-26C10-14 16-6 15 6 14 17 7 24 0 24S-14 17-15 6C-15-2-11-6-7-12-6-6-3-5-1-7 2-12-1-18 0-26Z" fill="#ff5a1f"/><path d="M1-8C7 0 9 4 8 10 7 17 4 20 0 20S-8 17-8 10C-8 5-4 3-2-1-1 2 1 2 1-1 1-3 0-5 1-8Z" fill="#ffd23f"/></g>`
export const ART: Record<string, string> = {
  boost: svg(FLAME(32, 34, 1.05)), triple: svg(FLAME(17, 40, 0.62) + FLAME(47, 40, 0.62) + FLAME(32, 26, 0.72)),
  homing: svg('<path d="M46 6c8 0 12 0 12 0s0 4 0 12c-1 12-14 24-24 32L22 38C29 27 35 8 46 6Z" fill="#ff4a4a"/><path d="M22 38 34 50l-9 8c-2-2-1-7-3-10s-8-2-10-4Z" fill="#c21f2e"/><circle cx="43" cy="21" r="6" fill="#fff"/><circle cx="44.500" cy="20" r="3" fill="#16181d"/><path d="M14 50 4 60M9 45l-5 5M19 55l-5 5" stroke="#ffb13d" stroke-width="4" stroke-linecap="round"/>'),
  shot: svg('<ellipse cx="32" cy="38" rx="25" ry="14" fill="#1366c9"/><ellipse cx="32" cy="32" rx="25" ry="14" fill="#39a0ff"/><ellipse cx="32" cy="31" rx="14" ry="7.500" fill="#d8f0ff"/><path d="M4 16h14M2 24h8M50 12h10" stroke="#9fd4ff" stroke-width="4" stroke-linecap="round"/>'),
  trap: svg('<path d="M8 44c0-8 8-9 11-14s3-12 13-12 10 8 14 12 11 5 11 13-10 12-25 12S8 51 8 44Z" fill="#8a3ffc"/><path d="M16 42c2-4 7-5 9-9s4-7 8-7" fill="none" stroke="#d9b8ff" stroke-width="4" stroke-linecap="round"/><circle cx="46" cy="14" r="5" fill="#8a3ffc"/><circle cx="18" cy="17" r="3.500" fill="#8a3ffc"/>'),
  shield: svg('<circle cx="32" cy="32" r="25" fill="#1fc9b0" fill-opacity=".35" stroke="#5ff5df" stroke-width="4"/><path d="M32 16l13 5c0 14-5 22-13 27-8-5-13-13-13-27Z" fill="#fff"/><path d="M32 21v22c5-4 8-10 8-18Z" fill="#9deedd"/>'),
  star: svg('<path d="M32 5l8 17 19 2-14 13 4 19-17-9.500L15 56l4-19L5 24l19-2Z" fill="#ffce1f" stroke="#ff9d00" stroke-width="3" stroke-linejoin="round"/><path d="M25 27v8M39 27v8" stroke="#3a2a00" stroke-width="4.500" stroke-linecap="round"/>'),
  lightning: svg('<path d="M37 3 12 36h16l-6 25 30-36H35Z" fill="#ffe14d" stroke="#ff9d00" stroke-width="3" stroke-linejoin="round"/>'),
  bomb: svg('<circle cx="29" cy="38" r="21" fill="#2a2e38"/><circle cx="21" cy="30" r="5.500" fill="#79839a"/><rect x="36" y="13" width="12" height="10" rx="2" transform="rotate(40 42 18)" fill="#4a5163"/><path d="M46 14c3-7 9-6 12-9" fill="none" stroke="#c9a26a" stroke-width="3.500" stroke-linecap="round"/><path d="M58 0v10M53 5h10" stroke="#ffb13d" stroke-width="3.500" stroke-linecap="round"/>'),
  swap: svg('<path d="M10 26C13 13 25 7 36 10l-3-7 17 9-12 14-1-8c-8-2-15 2-17 9Z" fill="#ff5fa2"/><path d="M54 38C51 51 39 57 28 54l3 7-17-9 12-14 1 8c8 2 15-2 17-9Z" fill="#39c6ff"/>'),
}
type Def = Required<Pick<ItemOptions, 'label' | 'color' | 'odds' | 'uses' | 'use'>> & ItemOptions
/** Someone ahead (or behind) in the road: metres along, and to the side. */
const around = (race: Race, r: Racer, from: number, to: number, wide = 99) => race.racers.some((o) => { if (o === r || o.done) return false; const d = race.gap(r, o); return d > from && d < to && Math.abs(o.vehicle.near.side - r.vehicle.near.side) < wide })
const straight = (race: Race, r: Racer) => Math.abs(race.track.bend[(r.vehicle.near.i + 8) % race.track.line.n]) < 1 / 90
export const ITEMS: Record<string, Def> = {
  boost: { label: t`Boost`, text: t`A burst of speed`, color: '#ff7a1a', odds: [1, 1.3, 1.1], uses: 1, use: (_, r) => { r.vehicle.boost(1.5, 0.42) }, when: straight },
  triple: { label: t`Triple boost`, text: t`Three bursts of speed`, color: '#ff5a1f', odds: [0, 0.8, 1.6], uses: 3, use: (_, r) => { r.vehicle.boost(1.2, 0.38) }, when: (race, r) => r.vehicle.boosting <= 0.1 && straight(race, r) },
  shot: { label: t`Disc`, text: t`Flies straight and bounces off walls`, color: '#1f7fe5', odds: [1.1, 1.2, 0.7], uses: 1, use: (race, r) => race.items.shoot(r, 'shot'), when: (race, r) => around(race, r, 4, 30, 2.4) && straight(race, r) || r.place === 1 && r.heldFor > 5 },
  homing: { label: t`Seeker`, text: t`Finds the racer ahead`, color: '#e8322c', odds: [0.5, 1.4, 1.1], uses: 1, use: (race, r) => race.items.shoot(r, 'homing'), when: (race, r) => r.place > 1 ? around(race, r, 6, 70) : r.heldFor > 5 },
  trap: { label: t`Goo`, text: t`Leave it behind you`, color: '#8a3ffc', odds: [2, 0.8, 0.2], uses: 1, use: (race, r) => race.items.drop(r), when: (race, r) => around(race, r, -16, -3) || r.heldFor > 9 },
  shield: { label: t`Shield`, text: t`Holds one hit`, color: '#12b59f', odds: [1.7, 0.8, 0.4], uses: 1, use: (_, r) => { r.shield = 9 }, when: (race, r) => around(race, r, -25, -2) || r.heldFor > 7 },
  star: { label: t`Star`, text: t`Fast, and nothing hurts you`, color: '#ffb800', odds: [0, 0.35, 1.3], uses: 1, use: (_, r) => { r.star = 7 } },
  lightning: { label: t`Lightning`, text: t`Spins everybody ahead`, color: '#e0a800', odds: [0, 0.12, 0.8], uses: 1, use: (race, r) => race.items.lightning(r), when: (_, r) => r.place > 2 },
  bomb: { label: t`Bomb`, text: t`Thrown over those ahead`, color: '#3a4152', odds: [0.4, 0.9, 0.8], uses: 1, use: (race, r) => race.items.throwBomb(r), when: (race, r) => around(race, r, 9, 26, 5) },
  swap: { label: t`Switch`, text: t`Change places with the one ahead`, color: '#e0559a', odds: [0, 0.6, 0.7], uses: 1, use: (race, r) => race.items.swap(r), when: (race, r) => around(race, r, 12, 200) },
}

interface Flying { e: Entity; kind: 'shot' | 'homing' | 'bomb'; by: Racer; near: TrackNear; age: number; bounces: number; target?: Racer; spin: Object3D }
interface Goo { e: Entity; by: Racer; s: number; side: number; age: number; x: number; z: number; r: number }
const _v = new Vector3(), _w = new Vector3(), _m = new Matrix4(), _q = new Quaternion(), _s = new Vector3(), Y = new Vector3(0, 1, 0), UP: P3 = [-Math.PI / 2, 0, 0]
const shapes = new WeakMap<Game, Map<string, BufferGeometry>>()
/** What flies about and lies on the road: two colours and a shape. */
const THINGS: Record<'shot' | 'homing' | 'bomb' | 'goo', [string, string, (s: Shop) => void]> = {
  shot: ['#2f8fff', '#d8f0ff', (s) => { s.put(warp(lathe([[0.18, -0.12], [0.42, -0.1], [0.52, 0], [0.42, 0.13], [0.2, 0.17], [0, 0.18]], 22, 2), (x, y, z) => [x, z, -y]), 'paint'); s.put(warp(lathe([[0.49, -0.05], [0.56, 0], [0.49, 0.05]], 22), (x, y, z) => [x, z, -y]), 'glow'); for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; s.put(rbox(0.12, 0.05, 0.3, 0.02), 'white', { at: [Math.sin(a) * 0.28, 0.15, Math.cos(a) * 0.28], rot: [0.12, a, 0] }) } }],
  homing: ['#ff3b34', '#ffd23f', (s) => { s.put(loft([{ z: -0.45, w: 0.16, h: 0.16 }, { z: -0.1, w: 0.24, h: 0.24 }, { z: 0.3, w: 0.2, h: 0.2 }, { z: 0.55, w: 0.06, h: 0.06 }], { ring: 18, cap: [0.05, 0.02] }), 'paint'); s.put(loft([{ z: -0.18, w: 0.245, h: 0.245 }, { z: -0.05, w: 0.245, h: 0.245 }], { ring: 18, grow: 0.01, cap: [null, null] }), 'white'); for (let k = 0; k < 4; k++) s.put(plate([[-0.12, 0], [0.2, 0], [-0.04, 0.22], [-0.16, 0.22]], 0.03, 0.01), 'accent', { at: [Math.cos(k * 1.5708 + 0.785) * 0.17, Math.sin(k * 1.5708 + 0.785) * 0.17, -0.3], rot: [0, -Math.PI / 2, 0] }); s.put(egg(0.09, 0.1, 0.06), 'eye', { at: [0.1, 0.12, 0.33], rot: [-0.3, 0.4, 0], mirror: true }); s.put(egg(0.045, 0.06, 0.04), 'pupil', { at: [0.095, 0.125, 0.385], mirror: true }); s.put(lathe([[0.1, 0], [0.13, -0.1]].reverse() as [number, number][], 12), 'iron', { at: [0, 0, -0.44] }); s.put(quad(0.16, 0.16), 'glow', { at: [0, 0, -0.5], rot: [0, Math.PI, 0] }) }],
  bomb: ['#2b2f3a', '#ff9a3c', (s) => { s.put(egg(0.42, 0.42, 0.42, { seg: 20 }), 'paint'); s.put(lathe([[0.14, 0], [0.15, 0.1], [0.12, 0.13], [0, 0.13]], 14), 'steel', { at: [0, 0.38, 0], rot: UP }); s.put(tube([[0, 0.5, 0], [0.05, 0.62, 0.02], [0.14, 0.66, 0.05]], 0.022, { seg: 6 }), 'leather'); s.put(egg(0.06, 0.06, 0.06), 'glow', { at: [0.15, 0.665, 0.05] }); s.put(egg(0.1, 0.13, 0.05), 'eye', { at: [0.14, 0.08, 0.37], rot: [0, 0.35, 0], mirror: true }); s.put(egg(0.05, 0.07, 0.03), 'pupil', { at: [0.13, 0.075, 0.415], mirror: true }) }],
  goo: ['#8a3ffc', '#c79bff', (s) => { s.put(warp(egg(0.85, 0.2, 0.85, { seg: 26, lat: [0, 0.25] }), (x, y, z) => { const a = Math.atan2(z, x), k = 1 + 0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5 + 2); return [x * k, y, z * k] }), { c: '#ffffff', r: 0.12, k: 1, slot: 1 }); for (const [x, z, q] of [[0.2, 0.1, 0.2], [-0.32, 0.24, 0.14], [-0.05, -0.36, 0.16]]) s.put(egg(q, q * 0.9, q), { c: '#ffffff', r: 0.1, k: 1, slot: 1 }, { at: [x, 0.17, z] }); s.put(egg(0.08, 0.1, 0.05), 'eye', { at: [0.13, 0.36, 0.24], rot: [-0.3, 0.2, 0], mirror: true }); s.put(egg(0.04, 0.055, 0.03), 'pupil', { at: [0.125, 0.365, 0.285], mirror: true }) }],
}
export class Items {
  readonly defs: Record<string, Def> = {}; readonly boxes: { pos: Vector3; s: number; side: number; up: boolean; back: number; size: number }[] = []
  /** What lies on the road. */ readonly goo: Goo[] = []; /** What drivers can see lying there. */ readonly hazards: Hazard[] = []; private flying: Flying[] = []; private mesh?: BatchedMesh; private rng: Rng; private every: number; private bubbles = new Map<Racer, Mesh>(); private mats = new Map<string, any>()
  constructor(readonly race: Race, o: ItemsOptions, /** Do their boxes lie on the road? */ lie = true) {
    const g = race.g; this.rng = new Rng(`items/${g.seed}`); this.every = o.every ?? 1.8; check(o, 'ItemsOptions', 'g.race → items')
    for (const n of o.only ?? Object.keys(ITEMS)) if (n in ITEMS) this.defs[n] = { ...ITEMS[n], art: ART[n] }; else if (!o.add?.[n]) fail(`g.race → items: there is no item called "${n}".`, `${suggest(n, Object.keys(ITEMS))} Or describe it yourself in add: { ${n}: { label, use(race, racer) { … } } }.`)
    for (const [n, x] of Object.entries(o.add ?? {})) { const base = this.defs[n] ?? ITEMS[n]; if (!base) check(x, 'ItemOptions', `g.race → items.add.${n}`); this.defs[n] = { color: '#5a6b86', odds: [1, 1, 1], uses: 1, ...(base ? { art: ART[n], ...base } : {}), ...x } as Def; if (typeof this.defs[n].use !== 'function') fail(`g.race → items.add.${n}: "use" must be a function.`, 'Example: use(race, racer) { racer.vehicle.jump(9) }.') }
    if (!Object.keys(this.defs).length) fail('g.race → items: there are no items left.', 'Leave out only, or name at least one.')
    if (lie) for (const b of race.track.boxes) this.boxes.push({ pos: b.pos.clone(), s: b.t * race.track.length, side: b.side, up: true, back: 0, size: 1 })
    if (this.boxes.length) for (const [n, d] of Object.entries(this.defs)) (g as any).ui?.lore.set(`item:${n}`, { title: d.label, text: d.text, icon: d.icon, art: d.art, color: d.color })
    if (this.boxes.length) { const cube = this.shape('box', (s) => { s.put(rbox(1.15, 1.15, 1.15, 0.16, 2), 'white') }), n = this.boxes.length, m = this.mesh = new BatchedMesh(n, cube.attributes.position.count, cube.index!.count, boxMaterial()), id = m.addGeometry(cube); for (let i = 0; i < n; i++) m.addInstance(id); m.renderOrder = 3; m.castShadow = g.render.quality.name !== 'low'; m.userData.noCollide = true; m.name = 'item boxes'; race.root.add(m); g.render.pipeline.needsCopy++; this.draw(0); void g.prepare(() => [this.bubble(), ...Object.keys(THINGS).map((k) => this.thing(k as keyof typeof THINGS))]) }
  }
  private shape(name: string, make: (s: Shop) => void) { let all = shapes.get(this.race.g); if (!all) shapes.set(this.race.g, all = new Map()); let g = all.get(name); if (!g) { g = atDetail(0.8, () => { const s = new Shop(); make(s); return s.geometry() }); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); all.set(name, g) } return g }
  private thing(kind: keyof typeof THINGS) { const [a, b, make] = THINGS[kind]; let m = this.mats.get(kind); if (!m) this.mats.set(kind, m = paintMaterial(this.race.g, a, b)); const x = new Mesh(this.shape(kind, make), m); x.castShadow = true; x.userData.noCollide = true; return x }
  private bubble() { const b = new Mesh(BUBBLE[0] ??= new SphereGeometry(1, 28, 18), BUBBLE[1] ??= bubbleMaterial()); b.userData.noCollide = true; b.renderOrder = 4; return b }

  /** Draws lots: those behind get the stronger things. */
  lot(r: Racer): string {
    const n = this.race.racers.length, f = n > 1 ? (r.place - 1) / (n - 1) : 0.5, w: Record<string, number> = {}; for (const [k, d] of Object.entries(this.defs)) { const [a, b, c] = d.odds; w[k] = f < 0.5 ? lerp(a, b, f * 2) : lerp(b, c, f * 2 - 1) }
    if (this.race.time < 25 && w.lightning) w.lightning = 0; if (!Object.values(w).some((x) => x > 0)) for (const k in w) w[k] = 1; return this.rng.weighted(w)
  }
  /** Gives a racer an item: by name, or drawn by lot after a moment's suspense. */
  give(r: Racer, name?: string) { if (name) pickNamed(this.defs, name, 'item', 'race.items.give'); r.item = null; r.roll = name ? 0.01 : 1.35; r.next = name ?? this.lot(r); r.heldFor = 0 }
  /** Uses what the racer holds. */
  use(r: Racer) {
    const d = r.item && this.defs[r.item]; if (!d || r.vehicle.spinning || r.vehicle.held) return false; const name = r.item!; const kept = d.use(this.race, r) === false; if (kept) return false
    this.race.g.emit('item', r, name); r.left--; r.heldFor = 0; if (r.left <= 0) r.item = null; return true
  }

  // ---- things that fly and lie about ----
  shoot(r: Racer, kind: 'shot' | 'homing') {
    const v = r.vehicle, f = v.forward, spin = this.thing(kind), o = new Object3D(); o.add(spin); const e = this.race.g.add(o, { pos: v.pos.clone().addScaledVector(f, v.half.z + 0.9).addScaledVector(v.up, 0.35), tag: 'shot', body: 'none' }); e.yaw = v.yaw; e.vel.copy(f).multiplyScalar(Math.max(kind === 'shot' ? 46 : 42, v.speed + 13))
    this.flying.push({ e, kind, by: r, near: { ...v.near }, age: 0, bounces: 0, target: kind === 'homing' ? this.race.racers.find((x) => x.place === r.place - 1 && !x.done) : undefined, spin }); this.race.sound('item_throw', v)
  }
  throwBomb(r: Racer) {
    const v = r.vehicle, f = v.forward, spin = this.thing('bomb'), o = new Object3D(); o.add(spin)
    const e = this.race.g.add(o, { pos: v.pos.clone().addScaledVector(f, 1).addScaledVector(v.up, 1.6), tag: 'shot', body: 'none' }); e.yaw = v.yaw; e.vel.copy(v.vel).addScaledVector(f, 13).addScaledVector(v.up, 6.5); this.flying.push({ e, kind: 'bomb', by: r, near: { ...v.near }, age: 0, bounces: 0, spin }); this.race.sound('item_throw', v)
  }
  /** Leaves a puddle of goo behind. */
  drop(r: Racer) {
    const v = r.vehicle, f = v.forward, m = this.thing('goo'), o = new Object3D(); o.add(m)
    const p = v.pos.clone().addScaledVector(f, -v.half.z - 1.3), near = this.race.track.nearest(p, v.near.i); if (near.dist < 4) p.y = this.race.track.level(near) + 0.03; const e = this.race.g.add(o, { pos: p, tag: 'goo', body: 'none' }); e.yaw = v.yaw + Math.PI
    const goo = { e, by: r, s: near.t * this.race.track.length, side: near.side, age: 0, x: p.x, z: p.z, r: 0.95 }; this.goo.push(goo); this.hazards.push(goo); if (this.goo.length > 14) this.forget(0); this.race.sound('item_drop', v)
  }
  private forget(k: number) { const g = this.goo[k]; g.e.remove(); this.goo.splice(k, 1); const i = this.hazards.indexOf(g); if (i >= 0) this.hazards.splice(i, 1) }
  lightning(r: Racer) { const g = this.race.g as any; g.flash?.('#fff6c0', 0.7, 0.35); this.race.sound('lightning', r.vehicle); for (const o of this.race.racers) if (o !== r && !o.done && !(o.star > 0)) { if (o.shield > 0) { o.shield = 0; continue } o.vehicle.shrink(lerp(5.5, 3, (o.place - 1) / this.race.racers.length)); o.vehicle.vel.multiplyScalar(0.6); o.item = null; o.roll = 0; g.fx?.('lightning', o.vehicle.pos, { scale: 0.7 }) } }
  /** Changes places with the racer in front. */
  swap(r: Racer) {
    const o = this.race.racers.filter((x) => x !== r && !x.done && x.place < r.place).sort((a, b) => b.place - a.place)[0]; if (!o) return false; const a = r.vehicle, b = o.vehicle, g = this.race.g as any
    for (const v of [a, b]) g.fx ? g.fx('teleport', v.pos.clone(), {}) : this.race.burst('charge', v, '#ff5fa2'); _v.copy(a.pos); _q.copy(a.quat); _w.copy(a.vel); const pr = r.progress, near = { ...a.near }
    a.pos.copy(b.pos); a.quat.copy(b.quat); a._yaw = null; a.vel.copy(b.vel); Object.assign(a.near, b.near); a._hint = b._hint; b.pos.copy(_v); b.quat.copy(_q); b._yaw = null; b.vel.copy(_w); Object.assign(b.near, near); b._hint = near.i; r.progress = o.progress; o.progress = pr; r._t = a.near.t; o._t = near.t; const laps = r.lap; r.lap = o.lap; o.lap = laps; a._snap(); b._snap()
    this.race.sound('teleport', a); if (r.player?.local) r.player.camera.cut(); if (o.player?.local) o.player.camera.cut()
  }
  private burst(e: Entity, r: number, by: Racer) {
    const g = this.race.g as any; if (g.fx) { g.fx('explosion', e.pos.clone(), { scale: 1 }); g.shake?.(0.5, e.pos) } else { this.race.burst('sparks', e, '#ff9a3c', 26); this.race.burst('dust', e, '#6a6258', 14) } this.race.sound('explosion', e)
    for (const o of this.race.racers) { const d = o.vehicle.pos.distanceTo(e.pos); if (d < r && !o.done && o !== by) this.race.strike(o, { by, kind: 'bomb', toss: lerp(7, 3.5, d / r) }) }
  }

  /** @internal nothing flies or lies about any longer */ clear() { for (const f of this.flying.splice(0)) f.e.remove(); while (this.goo.length) this.forget(0) }
  /** @internal gives back what this race used on the graphics card */ _free() { for (const m of this.mats.values()) m.dispose(); if (this.mesh) { this.mesh.dispose(); (this.mesh.material as Material).dispose(); this.race.g.render.pipeline.needsCopy-- } }

  // ---- every step ----
  tick(dt: number) {
    const { race } = this, T = race.track, len = T.length
    for (const b of this.boxes) { if (!b.up) { b.back -= dt; if (b.back <= 0) b.up = true; continue } for (const r of race.racers) { const v = r.vehicle; if (r.done || Math.abs(v.pos.y + 0.8 - b.pos.y) > 1.8 || (v.pos.x - b.pos.x) ** 2 + (v.pos.z - b.pos.z) ** 2 > (0.95 + v.half.x) ** 2) continue; b.up = false; b.back = this.every; if (!r.item && r.roll <= 0) this.give(r); race.burst('charge', { pos: b.pos, vel: v.vel }, '#ffe9a8', 10); race.sound('item_box', v, 0.8); break } }
    for (const r of race.racers) { if (r.roll > 0) { r.roll -= dt; if (r.roll <= 0) { r.item = r.next; r.left = this.defs[r.item!].uses; r.heldFor = 0; if (r.player?.local) race.sound('item_get', r.vehicle, 0.9) } } else if (r.item) r.heldFor += dt }
    for (let k = this.flying.length - 1; k >= 0; k--) { const f = this.flying[k], e = f.e; f.age += dt; if (!e.alive || !this.fly(f, dt, len)) { if (e.alive) e.remove(); this.flying.splice(k, 1) } }
    for (let k = this.goo.length - 1; k >= 0; k--) { const g = this.goo[k]; g.age += dt; let gone = g.age > 70; for (const r of race.racers) { const v = r.vehicle; if (r.done || (r === g.by && g.age < 1.2) || !v.grounded || v.pos.distanceToSquared(g.e.pos) > (g.r + v.half.x * 0.6) ** 2) continue; race.strike(r, { by: g.by, kind: 'goo' }); gone = true; break } if (gone) { race.burst('dust', g.e, '#a76bff', 10); this.forget(k) } }
  }
  private fly(f: Flying, dt: number, len: number): boolean {
    const { race } = this, T = race.track, e = f.e, n = T.nearest(e.pos, f.near.i, f.near), ground = T.level(n) + (f.kind === 'bomb' ? 0.4 : 0.42), wall = T.line.half[n.i] + T.style.verge - 0.5, speed = e.vel.length()
    if (f.kind === 'bomb') {
      e.vel.y -= 20 * dt; if (e.pos.y <= ground && e.vel.y < 0 && n.dist < 6) { e.pos.y = ground; e.vel.y = Math.abs(e.vel.y) * 0.35; const k = Math.exp(-2.6 * dt * 8); e.vel.x *= k; e.vel.z *= k } if (Math.abs(n.side) > wall && n.dist < 6) { const a = T.at(n.t).right; const out = e.vel.dot(a) * Math.sign(n.side); if (out > 0) e.vel.addScaledVector(a, -1.6 * out * Math.sign(n.side)) }
      if (f.age > 1.75 || e.pos.y < T.floor || race.racers.some((r) => !r.done && (r !== f.by || f.age > 0.7) && r.vehicle.pos.distanceTo(e.pos) < 1.7)) { this.burst(e, 5.2, f.by); return false } return true
    }
    if (f.kind === 'homing') {
      const t = f.target?.vehicle; let goal: Vector3; if (t && f.target && !f.target.done) { const d = race.gapS(n.t, t.near.t); goal = d > -3 && d < 17 && Math.abs(t.pos.y - e.pos.y) < 3 ? t.pos : T.along(n.t * len + 9, T.best[(n.i + 4) % T.line.n]).pos } else goal = T.along(n.t * len + 9, 0).pos
      _v.copy(goal).sub(e.pos).setY(0).normalize().multiplyScalar(speed); const k = 1 - Math.exp(-8 * dt); e.vel.x += (_v.x - e.vel.x) * k; e.vel.z += (_v.z - e.vel.z) * k; const q = Math.hypot(e.vel.x, e.vel.z) || 1; e.vel.x *= speed / q; e.vel.z *= speed / q
    }
    if (Math.abs(n.side) > wall && n.cut < 0) { const a = T.at(n.t).right, out = e.vel.dot(a) * Math.sign(n.side); if (out > 0) { if (f.kind === 'homing' || ++f.bounces > 5) { race.burst('sparks', e, '#ffd7a0', 14); race.sound('item_break', e); return false } e.vel.addScaledVector(a, -2 * out * Math.sign(n.side)); race.burst('sparks', e, '#9fd4ff', 6); race.sound('item_bounce', e, 0.6) } }
    if (n.dist < 7) { e.pos.y += clamp(ground - e.pos.y, -9 * dt, 30 * dt); e.vel.y = 0 } else e.vel.y -= 20 * dt; e.yaw = yawOf(e.vel.x, e.vel.z)
    for (const g of this.goo) if (g.e.alive && e.pos.distanceToSquared(g.e.pos) < 1.4) { g.age = 1e3; race.burst('sparks', e, '#c79bff', 12); return false }
    for (const r of race.racers) { if (r.done || (r === f.by && f.age < 0.5)) continue; const v = r.vehicle; if (v.pos.distanceToSquared(e.pos) < (0.75 + v.half.x) ** 2 + 0.5) { race.strike(r, { by: f.by, kind: f.kind, toss: f.kind === 'homing' ? 4.5 : 2.5 }); race.burst('sparks', e, '#ffd7a0', 16); return false } }
    return f.age < 9 && e.pos.y > T.floor
  }

  // ---- looks ----
  frame(dt: number) {
    this.draw(dt); for (const f of this.flying) { if (f.kind === 'shot') f.spin.rotation.y += dt * 16; else if (f.kind === 'homing') f.spin.rotation.z = Math.sin(f.age * 14) * 0.16; else f.spin.scale.setScalar(1 + Math.max(0, Math.sin(f.age * f.age * 14)) * 0.12) }
    for (const r of this.race.racers) { let b = this.bubbles.get(r); const on = r.shield > 0; if (on && !b) { r.vehicle._chassis.add(b = this.bubble()); this.bubbles.set(r, b) } if (b) { const h = r.vehicle.half, k = on ? 1 + Math.sin(this.race.g.time * 5) * 0.02 : 0; b.visible = on && (r.shield > 1.5 || Math.sin(r.shield * 24) > 0); b.position.set(0, h.y * 0.95, 0); b.scale.set(h.x * 1.4 * k, h.y * 1.55 * k, h.z * 1.32 * k) } const p = r.vehicle.rig.paint; if (p) p.uShine.value = r.star > 0 ? smooth(0, 0.6, r.star) : 0 }
  }
  private draw(dt: number) { const m = this.mesh; if (!m) return; const t = this.race.g.clock.time; this.boxes.forEach((b, i) => { b.size += ((b.up ? 1 : 0) - b.size) * Math.min(1, dt * (b.up ? 7 : 22)); const k = Math.max(0.001, b.size); m.setMatrixAt(i, _m.compose(_v.copy(b.pos).setY(b.pos.y + Math.sin(t * 2.2 + i) * 0.09), _q.setFromAxisAngle(Y, t * 1.1 + i * 0.7), _s.setScalar(k))) }) }
}
const BUBBLE: [SphereGeometry?, Shader?] = []
const bubbleMaterial = () => new Shader({ ...LIGHT, name: 'bubble', code: /* wgsl */`
#include object
struct In { position: vec3f, normal: vec3f, slot: u32 }
struct Vary { p: vec3f, face: vec3f, eye: vec3f, near: f32 }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); let w = place(o, in.position); return Vary(g.viewProj * vec4f(w, 1), in.position, face(o, in.normal), g.eye - w, 0.15 + 0.85 * smoothstep(2.5, 7.5, distance(vec3f(o.a.w, o.b.w, o.c.w), g.eye))); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let f = pow(1.0 - max(0.0, dot(normalize(v.face), normalize(v.eye))), 2.2); let shine = smoothstep(0.96, 1.0, sin(v.p.y * 5.0 + v.p.x * 2.0 - g.time * 4.0)); return vec4f(mix(vec3f(0.12, 0.9, 0.8), vec3f(0.6, 1.0, 0.95), f) * (f * 1.5 + 0.07 + shine * 0.35) * v.near, 1);
}` })
/** Glass cubes that shimmer in every colour, with a sign on each side. They bend what is behind them, one hides another, and their shadow on the road says where they hang. */
const boxMaterial = () => { const m = new Shader({ name: 'itembox', transparent: true, code: /* wgsl */`
#include object, maths, behind
struct In { position: vec3f, normal: vec3f, slot: u32 }
struct Vary { p: vec3f, side: vec3f, face: vec3f, eye: vec3f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); let w = place(o, in.position); return Vary(g.viewProj * vec4f(w, 1), in.position, in.normal, face(o, in.normal), g.eye - w); }
#if !SHADOW
fn line(a: vec2f, b: vec2f, x: vec2f) -> f32 { let d = b - a; return length(x - a - d * saturate(dot(x - a, d) / dot(d, d))); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let a = abs(v.side); let p = v.p; let u = 1.6 * select(select(vec2f(p.x * sign(v.side.z), p.y), vec2f(p.x, -p.z * sign(v.side.y)), a.y > a.z), vec2f(-p.z * sign(v.side.x), p.y), a.x > a.y && a.x > a.z);
  // a question mark: an arc, a stem, a dot
  let w = u - vec2f(0, 0.22); let ring = select(abs(length(w) - 0.24), min(length(w - vec2f(-0.24, 0)), length(w - vec2f(0, -0.24))), w.x < 0.0 && w.y < 0.0); let d = min(ring, min(line(vec2f(0, -0.02), vec2f(0, -0.17), u), length(u - vec2f(0, -0.4)) - 0.02));
  let soft = max(0.01, fwidth(d) * 0.7); let ink = 1.0 - smoothstep(0.075 - soft, 0.075 + soft, d); let n = normalize(v.face); let f = pow(1.0 - max(0.0, dot(n, normalize(v.eye))), 1.6); let e = abs(u) / 0.92; let rim = smoothstep(0.82, 0.96, max(e.x, e.y));
  let tint = 0.55 + 0.45 * cos(2.0 * PI * (p.x * 0.5 + p.y * 0.7 + p.z * 0.4 + g.time * 0.35 + vec3f(0, 0.33, 0.67))); let c = tint * (0.45 + f * 0.9 + rim * 0.9) * (1.0 - 0.33 * (1.0 - smoothstep(0.08, 0.2, d)));
  let glass = behindColor(screenUv(v.clip) - vec2f(dot(n, g.toWorld[0].xyz) * g.proj[0][0], -dot(n, g.toWorld[1].xyz) * g.proj[1][1]) * 0.09 / max(1.0, -dot(v.eye, g.look))); return vec4f(mix(glass, mix(c, vec3f(2.1), ink), saturate(0.5 + f * 0.4 + rim * 0.4 + ink)), 1);
}
#endif` }); m.userData.casts = true; return m }
export type { Vehicle }
