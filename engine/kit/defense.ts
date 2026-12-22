// Strategy: routes that things follow, turrets that pick targets, choosing things on the board with any device, and a wheel of choices around them.
import { BufferAttribute, BufferGeometry, Mesh, Object3D, RingGeometry, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { clamp, damp, dampAngle, toVec, yawOf, type Place, type Tint } from '../core/math'
import type { MaterialLike } from '../render/materials'
import type { ShootOptions } from './combat'
import { iconSvg } from '../ui/icons'

export interface RoadOptions {
  /** Metres. Default 1.6. */ width?: number
  /** A colour or a library material. */ mat?: MaterialLike
  /** Colour of a border on both sides. */ edge?: MaterialLike
  /** Height above the ground. Default 0.02. */ lift?: number
}
export interface FollowOptions {
  /** Metres per second. Default 2. */ speed?: number
  /** Where along the route it starts, in metres. */ from?: number
  /** Steps this far to the side, for a loose crowd. */ side?: number
  /** Metres above the route, for fliers. */ height?: number
  /** Runs when it reaches the end. */ done?: (self: any) => void
}
export interface TurretOptions {
  /** Metres it reaches. */ range: number
  /** Shots per second. Default 1. */ rate?: number
  /** Default 10. */ damage?: number
  /** Tag of what it shoots at. Default 'enemy'. */ at?: string
  /** Which one: the furthest along its route, the nearest, the strongest, or the weakest. Default 'first'. */ pick?: 'first' | 'near' | 'strong' | 'weak'
  /** Shuts out targets, for example fliers: (e) => !e.is('flying'). */ can?: (target: any) => boolean
  /** How it fires: anything g.shoot understands. */ shot?: ShootOptions
  /** Named part that turns to the target. Otherwise the whole thing turns; false keeps it still. */ turns?: string | boolean
  /** Where shots leave, relative to the entity: [x, y, z]. Default: its top. */ muzzle?: [number, number, number]
  /** Replaces the shot by your own action. */ fire?: (target: any, self: any) => void
}
export interface Turret { o: Required<Pick<TurretOptions, 'range' | 'rate' | 'damage' | 'pick'>> & TurretOptions; target?: Entity; cool: number; /** Damage done so far. */ total: number; paused: boolean }
export interface PickerOptions {
  /** What can be chosen: a tag, a list, or a function that gives the list. */ from: string | Entity[] | (() => Entity[])
  /** Runs when one is chosen by click, tap, confirm button or key. */ pick: (e: any) => void
  /** Runs when a press lands on nothing. */ miss?: (at: Vector3) => void
  /** Runs when the highlighted one changes. */ hover?: (e: any | undefined) => void
  /** Ring colour. */ color?: Tint
  /** Ring radius in metres. Default from the thing's size. */ r?: number
  /** Action that chooses with a controller or keyboard. Default 'confirm'. */ action?: string
}
export interface WheelItem {
  id: string
  /** Short name under the icon. */ label?: string
  /** Icon name. */ icon?: string
  /** Shown as a price. */ cost?: number | string
  /** Explains the choice while it is highlighted. */ text?: string
  /** Greyed out: cannot be chosen. */ off?: boolean
  color?: string
}
/** A smooth line through places. Things can follow it and it can be drawn as a road. */
export class Route {
  readonly length: number; private pts: Vector3[] = []; private ds: number[] = []
  constructor(readonly g: Game, places: Place[], readonly closed = false) {
    if (!Array.isArray(places) || places.length < 2) fail('A route needs at least two places.', 'Example: g.route([[-10, 0], [0, 3], [10, 0]]).')
    const P = places.map((p) => toVec(p, new Vector3(), (x, z) => g.groundAt(x, z), 'g.route')), n = P.length, at = (i: number) => closed ? P[(i + n) % n] : P[clamp(i, 0, n - 1)], flat = places.map((p) => Array.isArray(p) && p.length === 2)
    const segs = closed ? n : n - 1; let d = 0
    for (let s = 0; s < segs; s++) { const a = at(s - 1), b = at(s), c = at(s + 1), e = at(s + 2), steps = Math.max(4, Math.ceil(b.distanceTo(c) * 4)); for (let i = s ? 1 : 0; i <= steps; i++) { const t = i / steps, t2 = t * t, t3 = t2 * t, f = (k: 'x' | 'y' | 'z') => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t3), v = new Vector3(f('x'), f('y'), f('z')); if (flat[s % n] && flat[(s + 1) % n]) v.y = g.groundAt(v.x, v.z); if (this.pts.length) d += v.distanceTo(this.pts[this.pts.length - 1]); this.pts.push(v); this.ds.push(d) } }
    this.length = d
  }
  /** The place d metres along, and the direction there. */
  at(d: number, out = { pos: new Vector3(), dir: new Vector3() }) {
    if (this.closed) d = ((d % this.length) + this.length) % this.length; else d = clamp(d, 0, this.length); let lo = 0, hi = this.ds.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; this.ds[m] <= d ? lo = m : hi = m }
    const a = this.pts[lo], b = this.pts[hi], t = (d - this.ds[lo]) / (this.ds[hi] - this.ds[lo] || 1); out.pos.lerpVectors(a, b, t); out.dir.copy(b).sub(a).normalize(); return out
  }
  /** How far along the closest point to a place is, and how far away the place is. */
  near(p: Place) { const v = toVec(p); let best = 0, bd = Infinity; for (let i = 0; i < this.pts.length; i++) { const q = this.pts[i], d = (q.x - v.x) ** 2 + (q.z - v.z) ** 2; if (d < bd) { bd = d; best = i } } return { d: this.ds[best], dist: Math.sqrt(bd) } }
  /** Lays a road along it, following the ground. */
  road(o: RoadOptions = {}) { check(o, 'RoadOptions', 'route.road'); const w = o.width ?? 1.6, lift = o.lift ?? 0.02; if (o.edge) this.strip(w * 1.22, o.edge, lift * 0.5); return this.strip(w, o.mat ?? '#c9a673', lift) }
  private strip(w: number, mat: MaterialLike, lift: number) {
    const m = this.g.materials.get(mat, 'route.road mat'), tile = m.userData.tile ?? 2, n = this.pts.length, pos: number[] = [], uv: number[] = [], idx: number[] = [], up = new Vector3(0, 1, 0), s = new Vector3(), across = 4
    for (let i = 0; i < n; i++) { const a = this.pts[Math.max(0, i - 1)], b = this.pts[Math.min(n - 1, i + 1)], p = this.pts[i]; s.copy(b).sub(a).setY(0).normalize().cross(up); for (let k = 0; k <= across; k++) { const o = (k / across - 0.5) * w * (1 + Math.sin(i * 1.7 + (k ? 2 : 0)) * 0.018), x = p.x + s.x * o, z = p.z + s.z * o; pos.push(x, Math.max(p.y - 0.4, Math.min(p.y + 0.4, this.g.terrainHeight?.(x, z) ?? p.y)) + lift, z); uv.push(k / across * w / tile, this.ds[i] / tile) } if (i) for (let k = 0; k < across; k++) { const q = (across + 1) * (i - 1) + k, r = q + across + 1; idx.push(q, q + 1, r, r, q + 1, r + 1) } }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); geo.setIndex(idx); geo.computeVertexNormals(); const nn = geo.attributes.normal; if (nn.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t } geo.setIndex(idx); geo.computeVertexNormals() }
    const mesh = new Mesh(geo, m); mesh.receiveShadow = true; mesh.name = 'road'; mesh.userData.noCollide = true; const mm = m as any; mm.polygonOffset = true; mm.polygonOffsetFactor = -1; mm.polygonOffsetUnits = -2; this.g.scene.add(mesh); return mesh
  }
}

declare module '../core/entity' {
  interface Entity {
    /** Moves along a route by itself. entity.along is how far it has come. */ follow(route: Route, o?: FollowOptions): this
    /** Metres travelled along its route. */ along: number
    /** Multiplies its speed on a route: 0.5 is slowed, 0 is held. */ haste: number
    /** Shoots at what comes near. */ turret(o: TurretOptions): Turret
    /** @internal */ _route?: { r: Route; o: FollowOptions }; _turret?: Turret
  }
}
declare module '../game' {
  interface Game {
    /** A smooth line through places, for things to follow and roads to lie on. */ route(places: Place[], o?: { closed?: boolean }): Route
    /** Lets the player choose things in the world with mouse, touch, controller, keys or remote. Highlights the one under the pointer. */ picker(o: PickerOptions): Picker
    /** A wheel of choices around a thing or place, for building and upgrading. Gives the chosen id, or null. */ wheel(at: Entity | Place, items: WheelItem[], o?: { title?: string }): Promise<string | null>
  }
}
export interface Picker { /** The highlighted one. */ hovered?: Entity; /** Stops it. */ stop(): void; enabled: boolean }
const _at = { pos: new Vector3(), dir: new Vector3() }, _v = new Vector3()

export const defensePlugin: Plugin = {
  name: 'defense', order: 4,
  install(g) {
    g.route = (places, o = {}) => new Route(g, places, !!o.closed)
    Object.assign(Entity.prototype, { along: 0, haste: 1 })
    Entity.prototype.follow = function (this: Entity, r: Route, o: FollowOptions = {}) { check(o, 'FollowOptions', 'entity.follow'); if (!(r instanceof Route)) fail(`${this.label}.follow() needs a route.`, 'Make one: const way = g.route([[0, 0], [10, 4]]); enemy.follow(way, { speed: 2 }).'); this._route = { r, o }; this.along = o.from ?? 0; this.haste = 1; r.at(this.along, _at); this.pos.copy(_at.pos).setY(_at.pos.y + (o.height ?? 0)); this.yaw = yawOf(_at.dir.x, _at.dir.z); this._snap(); (this as any).steers = false; return this }
    Entity.prototype.turret = function (this: Entity, o: TurretOptions) { check(o, 'TurretOptions', 'entity.turret'); return this._turret = { o: { rate: 1, damage: 10, pick: 'first', ...o }, cool: 0.2, total: 0, paused: false } }

    g.picker = (o) => {
      check(o, 'PickerOptions', 'g.picker'); const ring = new Mesh(new RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2), g.mat({ color: o.color ?? '#ffffff', flat: true, opacity: 0.9 })); ring.visible = false; ring.renderOrder = 3; g.scene.add(ring)
      const list = () => (typeof o.from === 'string' ? g.all(o.from) : typeof o.from === 'function' ? o.from() : o.from).filter((e) => e.alive && e.visible), act = o.action ?? 'confirm', P: Picker = { stop() { off(); ring.removeFromParent() }, enabled: true }; let stick = 0, pads = false
      const set = (e?: Entity) => { if (e === P.hovered) return; P.hovered = e; o.hover?.(e); if (e) g.sfx?.('ui_move', { volume: 0.25 }) }
      const off = g.update((dt) => {
        if (P.hovered && !P.hovered.alive) set(); if (!P.enabled || wheelOpen) { return }
        const i = g.input, p = i.pointer, all = list(), at = (e: Entity) => g.render.toScreen(_v.copy(e.pos).setY(e.pos.y + 0.3))
        const from = (x: number, y: number, max: number) => { let best: Entity | undefined, bd = max; for (const e of all) { const s = at(e), d = Math.hypot(s.x - x * g.render.width, s.y - y * g.render.height); if (s.front && d < bd) { bd = d; best = e } } return best }
        if (p.active && !pads) { const reach = Math.max(34, g.render.width * 0.035); set(p.over && all.includes(p.over) ? p.over : from(p.x, p.y, reach)); if (p.tap || (p.released && Math.abs(p.dragX) + Math.abs(p.dragY) < 0.01)) { P.hovered ? (g.sfx?.('ui_ok'), o.pick(P.hovered)) : o.miss?.(p.ground) } }
        // Stick, arrows or remote: step to the next thing in that direction.
        const m = i.move, l = Math.hypot(m.x, m.y); stick -= dt; if (p.active && (Math.abs(p.dragX) + Math.abs(p.dragY) > 0.002 || p.pressed)) pads = false
        if (l > 0.5 && stick <= 0) { pads = true; stick = 0.24; const cur = P.hovered ? at(P.hovered) : { x: g.render.width / 2, y: g.render.height / 2 }; let best: Entity | undefined, bs = Infinity; const cx = cur.x, cy = cur.y; for (const e of all) { if (e === P.hovered) continue; const s = at(e), dx = s.x - cx, dy = cy - s.y, d = Math.hypot(dx, dy) || 1, dot = (dx * m.x + dy * m.y) / d / l; if (dot < 0.45) continue; const score = d * (2.2 - dot); if (score < bs) { bs = score; best = e } } if (best) set(best); else if (!P.hovered) set(from(0.5, 0.5, 1e9)) } else if (l < 0.3) stick = 0
        if (g.inputs.index.has(act) && i.pressed(act) && P.hovered) { g.sfx?.('ui_ok'); o.pick(P.hovered) }
      })
      g.frame((dt) => { const e = P.hovered; ring.visible = !!e && P.enabled; if (!e) return; const r = (o.r ?? (e as any).radius ?? e.data.radius ?? 0.9) * 1.1 * (1 + Math.sin(g.time * 6) * 0.03); ring.position.copy(e._ob.position); ring.position.y += 0.06; const s = damp(ring.scale.x || r, r, 18, dt); ring.scale.setScalar(s) }); return P
    }

    let wheelOpen = false
    g.wheel = (at, items, o = {}) => new Promise((resolve) => {
      if (!Array.isArray(items) || !items.length) fail('g.wheel() needs a list of choices.', "Example: await g.wheel(pad, [{ id: 'archer', icon: 'bow', cost: 50 }, …]).")
      for (const it of items) check(it, 'WheelItem', 'g.wheel item')
      document.querySelector('.g-wheel')?.dispatchEvent(new Event('close')); const el = document.createElement('div'); el.className = 'g-wheel'; el.dataset.layer = 'wheel'; const n = items.length, R = Math.max(74, 30 + n * 11); wheelOpen = true
      el.innerHTML = `<style>.g-wheel{position:absolute;inset:0;z-index:30;font-family:var(--g-font,system-ui);color:var(--g-ink,#fff)}.g-wheel>button{position:absolute;width:64px;height:64px;margin:-32px;border-radius:50%;border:3px solid var(--g-line,#fff8);background:var(--g-paper,#1c2430ee);color:inherit;display:grid;place-items:center;font:inherit;cursor:pointer;transition:transform .14s cubic-bezier(.3,1.6,.5,1),border-color .14s;box-shadow:0 6px 16px #0007;padding:0}.g-wheel>button svg{width:30px;height:30px}.g-wheel>button[data-on]{transform:scale(1.18);border-color:var(--g-accent,#ffd34d)}.g-wheel>button[data-off]{opacity:.45;filter:saturate(.3)}.g-wheel i{position:absolute;bottom:-9px;font:700 13px var(--g-font,system-ui);background:var(--g-accent,#ffd34d);color:var(--g-accent-ink,#221a00);border-radius:9px;padding:1px 7px}.g-wheel p{position:absolute;margin:0;transform:translate(-50%,0);max-width:270px;width:max-content;text-align:center;background:var(--g-paper,#1c2430ee);border-radius:12px;padding:8px 13px;font-size:14.5px;line-height:1.3;pointer-events:none;box-shadow:0 6px 16px #0006}.g-wheel p b{display:block;font-size:16px}</style>`
      const btn = items.map((it, k) => { const b = document.createElement('button'); b.innerHTML = `${it.icon ? iconSvg(g, it.icon, '30px') : `<b>${it.label?.[0] ?? '?'}</b>`}${it.cost !== undefined ? `<i>${it.cost}</i>` : ''}`; b.setAttribute('aria-label', it.label ?? it.id); if (it.color) b.style.color = it.color; if (it.off) b.dataset.off = '1'; b.onpointerenter = () => on(k); b.onclick = (e) => { e.stopPropagation(); on(k); go(k) }; el.append(b); return b }), tip = document.createElement('p'); el.append(tip); g.root.append(el)
      let cur = -1, dead = false; const u = 1 // scale comes from the interface unit
      const on = (k: number) => { if (k === cur) return; cur = k; btn.forEach((b, i) => i === k ? b.dataset.on = '1' : delete b.dataset.on); const it = items[k]; tip.innerHTML = it ? `<b>${it.label ?? it.id}</b>${it.text ?? ''}` : `<b>${o.title ?? ''}</b>`; tip.style.display = it || o.title ? '' : 'none'; if (it) g.sfx?.('ui_move', { volume: 0.3 }) }
      const close = (id: string | null) => { if (dead) return; dead = true; stop(); unf(); el.remove(); setTimeout(() => { wheelOpen = false }, 60); g.clock.woke = true; resolve(id) }, go = (k: number) => { if (items[k].off) { g.sfx?.('ui_error'); return } g.sfx?.('ui_ok'); close(items[k].id) }
      el.addEventListener('close', () => close(null)); el.onclick = () => { g.sfx?.('ui_back'); close(null) }; g.onEnd(() => close(null))
      const place = () => { const p = toVec(at as Place, _v, (x, z) => g.groundAt(x, z)), s = g.render.toScreen(p.setY(p.y + 0.5)), k = parseFloat(getComputedStyle(g.root).getPropertyValue('--g-u')) || u, r = R * k, x = clamp(s.x, r + 44 * k, g.render.width - r - 44 * k), y = clamp(s.y, r + 44 * k, g.render.height - r - 90 * k); btn.forEach((b, i) => { const a = i / n * Math.PI * 2 - Math.PI / 2 + (n === 2 ? Math.PI / 2 : 0); b.style.left = x + Math.cos(a) * r + 'px'; b.style.top = y + Math.sin(a) * r + 'px'; b.style.width = b.style.height = 64 * k + 'px'; b.style.margin = -32 * k + 'px' }); tip.style.left = x + 'px'; tip.style.top = y + r + 44 * k + 'px' }
      place(); on(-1); if (g.player.device !== 'touch' && g.player.device !== 'keyboard') on(0); const unf = g.frame(place); let wait = 2, held = true
      const stop = g.update(() => { if (wait-- > 0) return; const i = g.input, l = Math.hypot(i.move.x, i.move.y); if (l > 0.5) { const a = Math.atan2(-i.move.y, i.move.x); let best = 0, bd = 9; for (let k = 0; k < n; k++) { const b = k / n * Math.PI * 2 - Math.PI / 2 + (n === 2 ? Math.PI / 2 : 0), d = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); if (d < bd) { bd = d; best = k } } on(best) } const has = (x: string) => g.inputs.index.has(x); if (has('confirm')) { if (!i.down('confirm')) held = false; if (!held && i.pressed('confirm') && cur >= 0) go(cur) } if (has('cancel') && i.pressed('cancel')) { g.sfx?.('ui_back'); close(null) } })
    })
  },
  tick(g, dt) {
    for (const e of g.entities) {
      const f = e._route
      if (f && e.alive) {
        e.along += (f.o.speed ?? 2) * e.haste * dt; const end = !f.r.closed && e.along >= f.r.length, a = f.r.at(e.along, _at); const s = f.o.side ?? 0, x = a.pos.x - a.dir.z * s, z = a.pos.z + a.dir.x * s
        const v = (f.o.speed ?? 2) * e.haste; e.pos.set(x, a.pos.y + (f.o.height ?? 0), z); e.vel.set(a.dir.x * v, 0, a.dir.z * v); if (v > 0.01) e.yaw = dampAngle(e.yaw, yawOf(a.dir.x, a.dir.z), 9, dt); if (end) { e._route = undefined; e.vel.set(0, 0, 0); f.o.done?.(e) }
      }
      const t = e._turret; if (!t || !e.alive || t.paused) continue; t.cool -= dt
      const o = t.o, tag = o.at ?? 'enemy', ok = (x: Entity) => x.alive && (!o.can || o.can(x)) && Math.hypot(x.pos.x - e.pos.x, x.pos.z - e.pos.z) <= o.range
      if (!t.target || !ok(t.target) || o.pick === 'first') { let best: Entity | undefined, bs = -Infinity; for (const x of g.all(tag) as Entity[]) { if (!ok(x)) continue; const s = o.pick === 'near' ? -e.dist(x) : o.pick === 'strong' ? x.hp : o.pick === 'weak' ? -x.hp : x.along; if (s > bs) { bs = s; best = x } } t.target = best }
      const x = t.target; if (!x) continue; const yaw = yawOf(x.pos.x - e.pos.x, x.pos.z - e.pos.z)
      if (o.turns !== false) { if (typeof o.turns === 'string') { const p = (e as any).part(o.turns) as Object3D; p.rotation.y = dampAngle(p.rotation.y, yaw - e.yaw, 12, dt) } else e.yaw = dampAngle(e.yaw, yaw, 12, dt) }
      if (t.cool > 0) continue; t.cool = 1 / o.rate
      if (o.fire) o.fire(x, e); else { const m = o.muzzle ?? [0, ((e as any).height ?? e.data.height ?? 1.6), 0]; g.shoot({ from: e, pos: e.local(m[0], m[1], m[2]), at: x, damage: o.damage, tag, lead: true, speed: 16, homing: 6, push: 0, ...o.shot, hit: (target, p, s) => { if (target) t.total += o.damage; o.shot?.hit?.(target, p, s) } }) } e.emit('fire', x)
    }
  },
}
