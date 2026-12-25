// The last seconds once more: whoever moves is written down while the game is drawn, and shown again in slow motion from a better place. That needs every bone of
// everybody, forty times a second, and is kept for seconds only. What g.record wrote may last for minutes: it is shown as a film (film.ts).
// The rules go on underneath and never notice: nothing here writes to them, and how long it takes is counted in steps.
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, warn } from '../core/errors'
import { STEP } from '../core/time'
import { angleTo, clamp, damp, toVec, type Place } from '../core/math'
import type { Grown, Herd } from '../char/creature-draw'
import type { Figure } from './figure'
import { Film } from './film'
import { Recording } from './record'
import { styles } from '../ui/mirror'
import { shown, t } from '../ui/lines'

export interface ReplayOptions {
  /** How many of the last seconds. Default 2.5, of a recording all it has. */
  seconds?: number
  /** Speed at the moment that counts: 0.4 is less than half. Default 0.4. The rest runs up to twice as fast as that. A recording runs at 1 all the time, unless you say otherwise. */
  slow?: number
  /** Whom it is about: the scorer and the ball, the two who fought. The first counts most. Default: whatever moved fastest. Or what g.record wrote, one or several, or its text: that is shown as a film of the whole way, and behind the panel of g.win it goes on for ever. */
  of?: Entity | Entity[] | Recording | string | (Recording | string)[]
  /** Who goes the way of a recording that came as a text: an entity to copy, a kind of creature, a model. One for each of several. */
  like?: Figure | Figure[]
  /** Seconds ago when it happened: slowest there. Default a third before the end. */
  at?: number
  /** Leaves out this many of the very last seconds, when nothing more happened. Default 0. */
  cut?: number
  /** Where it is seen from: 'low' beside them near the ground, 'high' from above, 'front' in their way, or a place that looks at them. Default 'low', on the side with a free view. Of a recording 'film': cameras that change every few seconds. */
  camera?: 'low' | 'high' | 'front' | 'film' | Place
  /** The small mark in the corner, or false. Default 'Replay', for a recording false. */
  label?: string | false
  /** Any button ends it, once more than half of the people who play have pressed one. Default true, for a recording false. */
  skip?: boolean
}
export interface ReplayCall {
  /** Shows the last seconds once more, in slow motion: await g.replay({ of: [scorer, ball] }). Gives false if somebody skipped it. Call g.replay.keep() once when the scene begins; g.match does so by itself. */
  (o?: ReplayOptions): Promise<boolean>
  /** Writes down what moves from now on, and keeps that many seconds (default 5). Costs next to nothing. */
  keep(seconds?: number): void
  /** Ends what is being shown. */ stop(): void
  /** True while one is shown. */ readonly playing: boolean
}

const RATE = 40, ROOT = 11, NODE = 7, MOST = 56, NODES = 110
const _q = new Quaternion(), _p = new Vector3(), _d = new Vector3(), _a = new Vector3(), _m = new Matrix4()
interface Past { t: number; /** Or a recipe. */ name: any; at?: Vector3; o: any; sound: boolean }
interface Beast { _row: number; grown: Grown }

/** One thing that moves, written into a ring of samples. */
class Track {
  readonly nodes: Object3D[] = []; readonly size: number; readonly data: Float32Array; readonly from: number; /** Its last sample. */ to: number; beast?: Grown; row?: Float32Array<ArrayBuffer>[]; mats?: Float32Array; ghost = -1; readonly tall: number
  constructor(readonly e: Entity, readonly n: number, at: number) {
    const own = (o: Object3D) => { for (const c of o.children) { if (this.nodes.length >= NODES) return; if (!(c as any).isLight && !(c as any).isSprite) this.nodes.push(c); own(c) } }; if (e.maxHp > 0 || (e as any).actor || (e as any).player || e.children.length || typeof (e as any).drive === 'function') own(e._ob)
    this.size = ROOT + this.nodes.length * NODE; this.data = new Float32Array(this.size * n); this.from = this.to = at; this.tall = (e as any).height ?? 1
    const b = e as any as Beast; if (b._row >= 0 && b.grown) { this.beast = b.grown; b.grown.users++; this.row = []; this.mats = new Float32Array(16 * n) }
  }
  write(i: number, herd: Herd) {
    const { e, data, n } = this, o = e._ob; let k = (i % n) * this.size; if (e.parent) { o.updateWorldMatrix(true, false); o.matrixWorld.decompose(_p, _q, _a) } else { _p.copy(o.position); _q.copy(o.quaternion); _a.copy(o.scale) }
    _p.toArray(data, k); _q.toArray(data, k + 3); _a.toArray(data, k + 7); data[k + 10] = o.visible ? 1 : 0; k += ROOT
    for (const x of this.nodes) { x.position.toArray(data, k); x.quaternion.toArray(data, k + 3); k += NODE }
    const row = (e as any as Beast)._row; if (this.beast && row >= 0) { const l = this.row!; l[i % n] = herd.take(row, this.beast, l[i % n]); herd.mesh.getMatrixAt(row, _m); _m.toArray(this.mats!, (i % n) * 16) }
    this.to = i
  }
  /** Where it was: sample i, and k of the way to the next. */
  place(i: number, k: number, out: Vector3) { i = clamp(i, this.from, this.to); const a = (i % this.n) * this.size, b = (Math.min(i + 1, this.to) % this.n) * this.size, d = this.data; return out.set(d[a] + (d[b] - d[a]) * k, d[a + 1] + (d[b + 1] - d[a + 1]) * k, d[a + 2] + (d[b + 2] - d[a + 2]) * k) }
  free() { if (this.beast) this.beast.users--; this.beast = undefined }
}
const turn = (d: Float32Array, a: number, b: number, k: number, q: Quaternion) => { const s = d[a] * d[b] + d[a + 1] * d[b + 1] + d[a + 2] * d[b + 2] + d[a + 3] * d[b + 3] < 0 ? -k : k; q.set(d[a] * (1 - k) + d[b] * s, d[a + 1] * (1 - k) + d[b + 1] * s, d[a + 2] * (1 - k) + d[b + 2] * s, d[a + 3] * (1 - k) + d[b + 3] * s).normalize() }

type Of = Entity | Entity[] | undefined
interface Show { o: ReplayOptions; from: number; to: number; at: number; mark: number; slow: number; began: number; who: Track[]; done: (seen: boolean) => void; yaw: number; dist: number; rise: number; seat?: Vector3; drift: number; aim: Vector3; fresh: boolean; next: number; fov: number; last: number; /** Who wants to go on. */ enough: Set<number>; /** How near and how high the camera is now. */ near: number; up: number }
/** What was taken from the living while the past is drawn. */
interface Loan { o: Object3D; p?: Vector3; q?: Quaternion; s?: Vector3; v: boolean; out?: boolean }

export class Recorder {
  private tracks = new Map<Entity, Track>(); private times: Float64Array = new Float64Array(0); private n = 0; private i = -1; private seen = new Map<Entity, number>(); private past: Past[] = []; private show?: Show; private loans: Loan[] = []; private el?: HTMLElement; private asked = false; private quiet = false; private since = 0
  constructor(readonly g: Game) {
    const down = (e: Event) => { const k = e as KeyboardEvent; if (this.show && !g.paused && !k.repeat && !['Escape', 'KeyP'].includes(k.code) && !k.ctrlKey && !k.metaKey) this.asked = true }; for (const n of ['keydown', 'pointerdown']) window.addEventListener(n, down, true)
  }
  private film?: { is: Film; done: (seen: boolean) => void }
  get playing() { return !!this.show || !!this.film }
  get keeps() { return this.n > 0 }
  keep(seconds = 5) { if (!(seconds > 0 && seconds <= 20)) fail(`g.replay.keep(${seconds}) is not possible.`, 'Give seconds from 1 to 20: g.replay.keep(5).'); const n = Math.ceil(seconds * RATE); if (n <= this.n) return; this.forget(); this.n = n; this.since = this.g.time; this.times = new Float64Array(n) }
  private forget() { for (const t of this.tracks.values()) t.free(); this.tracks.clear(); this.seen.clear(); this.past.length = 0; this.i = -1 }
  /** The scene is over: whoever waited for the end of a replay goes with it, like all that waits. */
  clear() { if (this.show) this.show.done = () => {}; if (this.film) this.film.done = () => {}; this.stop(false); this.forget(); this.n = 0 }
  /** An effect or a sound that was asked for. Gives false for those of the living while the past is shown. */
  note(name: any, at: any, o: any, sound: boolean): boolean {
    if (this.quiet) return true; if (this.show) return sound && (at === undefined || /^(ui_|countdown|go$)/.test(name)); if (!this.n || typeof name !== 'string' && !(sound && name) || o?.loop || name[0] === '_') return true
    let p: Vector3 | undefined; if (at !== undefined && at !== null) { try { p = at instanceof Entity ? (sound ? at.pos.clone() : at.pos.clone()) : toVec(at, new Vector3(), (x, z) => this.g.groundAt(x, z)) } catch { return true } } else if (!sound) return true
    if (sound && !p) return true; const now = this.g.time; this.past.push({ t: now, name, at: p, o: { ...o, at: undefined, on: undefined, to: undefined }, sound }); while (this.past.length && (this.past[0].t < now - this.n / RATE || this.past.length > 160)) this.past.shift(); return true
  }
  // ---- writing ----
  record(alpha: number) {
    if (!this.n || this.show || this.film) return; const { g } = this, now = g.time + alpha * STEP; if (this.i >= 0 && now - this.times[this.i % this.n] < 1 / RATE - 1e-6) return
    const i = ++this.i, herd = (g as any).herd; this.times[i % this.n] = now
    for (const e of g.entities) {
      let t = this.tracks.get(e); if (!t) { if (this.tracks.size >= MOST) continue; const at = e._ob.position, s = e._ob.scale, sum = at.x * 3.1 + at.y * 5.3 + at.z * 7.7 + s.x * 11 + s.y * 13 + e._ob.quaternion.y * 17, was = this.seen.get(e), a = e as any; if (!(a.actor || a.player || e.body?.kind === 'dynamic')) { this.seen.set(e, sum); if (was === undefined || Math.abs(was - sum) < 1e-4) continue } this.tracks.set(e, t = new Track(e, this.n, i)) }
      t.write(i, herd)
    }
    if (i % 60 === 0) { for (const [e, t] of this.tracks) if (t.to < i - this.n) { t.free(); this.tracks.delete(e) } if (this.seen.size > 3000) this.seen.clear() }
  }
  // ---- showing ----
  /** What g.record wrote, as a film. */
  private roll(o: ReplayOptions): Promise<boolean> {
    const { g } = this; this.stop(false); const is = new Film(g, [o.of].flat().map((r) => r instanceof Recording ? r : new Recording(typeof r === 'string' ? r || ' ' : fail('g.replay({ of }): entities and recordings do not go together.', 'Give either those who are here, for the last seconds, or what g.record wrote.'))), o); g.root.classList.add('geco-replay'); style(); if (o.label) this.mark(o); return new Promise((done) => { this.asked = false; this.film = { is, done } })
  }
  start(o: ReplayOptions): Promise<boolean> {
    if ([o.of].flat().some((r) => r instanceof Recording || typeof r === 'string')) return this.roll(o); if (o.camera === 'film') fail("g.replay: camera 'film' is for a recording.", 'Write it down first: const run = g.record(hero), then g.replay({ of: run }).')
    const { g } = this; if (!this.n) { warn('g.replay() has nothing to show: nothing was written down.', 'Call g.replay.keep() once when the scene begins. From now on it is kept.'); this.keep(Math.max(5, o.seconds ?? 0)); return Promise.resolve(false) }
    if (this.show) this.stop(false); if (g.time - this.since < 0.5) return Promise.resolve(false)
    // The rules know only their own clock: how long this takes must not depend on which frames were drawn.
    const kept = Math.max(0.1, g.time - this.n / RATE + 0.2), when = o.at === undefined ? undefined : g.time - o.at; let end = g.time - Math.max(0, o.cut ?? 0); const seconds = Math.min(o.seconds ?? 2.5, this.n / RATE - 0.2, Math.max(0.3, end - 0.1)), slow = clamp(o.slow ?? 0.4, 0.05, 1)
    // What happened longer ago than it lasts: it ends earlier, a little after that moment.
    if (when !== undefined && when < end - seconds) { if (when < kept) warn('g.replay({ at }): that moment is no longer written down.', `Keep more of it: g.replay.keep(${Math.min(20, Math.ceil(o.at! + 2))}).`); end = Math.max(kept + 0.3, when + seconds / 3) } const from = Math.max(kept, end - seconds), mark = clamp(when ?? end - seconds / 3, from, end)
    return new Promise((done) => { this.asked = false; this.show = { o, from, to: end, at: from, mark, slow, began: g.time, who: [], done, yaw: 0, dist: 6, rise: 0.25, drift: 0, aim: new Vector3(), fresh: true, next: 0, fov: 36, last: from, enough: new Set(), near: 0, up: 0 }; this.stage() })
  }
  /** How fast the past goes by. */
  private pace(s: Show) { const d = s.at - s.mark, k = d < 0 ? clamp(1 + d / 0.45) : clamp(1.25 - d / 0.7); return s.slow * (1 + (Math.min(2, 1 / s.slow) - 1) * (1 - k * k * (3 - 2 * k))) }
  /** One step of the rules. */
  tick() {
    this.giveBack(); if (this.film && (!this.film.is.tick() || this.film.is.o.skip && this.asked)) this.stop(!this.asked); const s = this.show; if (!s) return; const { g } = this; s.last = s.at; s.at += STEP * this.pace(s); const age = g.time - s.began
    if (s.at >= s.to) { this.stop(true); return } // Whoever is still hammering their button from the fight has not asked for anything yet.
    if (s.o.skip === false || age < 0.7) { this.asked = false; return }
    const people = g.players.filter((p) => !p.bot), rest = ~(1 << (g.inputs.index.get('pause') ?? 31)); for (const p of people) if (p.input._now & ~p.input._was & rest || p.input.pointer.pressed) s.enough.add(p.index)
    if (this.asked && people.length < 2 && (g.net?.status ?? 'off') === 'off') s.enough.add(people[0]?.index ?? 0); const n = s.enough.size; if (n > people.length / 2) { this.stop(false); return }
    const u = n ? this.el?.querySelector('u') : undefined; if (u) u.textContent = `${this.skip} ${n}/${Math.floor(people.length / 2) + 1}`
  }
  stop(seen: boolean) {
    if (this.film) { const { is, done } = this.film; this.film = undefined; is.stop(); this.el?.remove(); this.el = undefined; this.g.root.classList.remove('geco-replay'); this.g.clock.woke = true; done(seen) }
    const s = this.show; if (!s) return; this.giveBack(); this.show = undefined; const { g } = this, herd = (g as any).herd; for (const t of this.tracks.values()) { if (t.ghost >= 0) herd.leave(t.ghost, t.beast!); t.ghost = -1 }
    this.el?.remove(); this.el = undefined; g.render.whole = false; g.root.classList.remove('geco-replay'); g.fx?.system.clear(); for (const r of g.render.rigs) r.cut(); this.forget(); g.clock.woke = true /* whoever waited goes on within this step, on every machine */; s.done(seen)
  }
  private index(t: number): [number, number] { const { n } = this; let i = this.i; while (i > Math.max(0, this.i - n + 2) && this.times[i % n] > t) i--; const a = this.times[i % n], b = this.times[Math.min(i + 1, this.i) % n]; return [i, b > a ? clamp((t - a) / (b - a)) : 0] }
  private where(t: Track, at: number, out: Vector3) { const [i, k] = this.index(at); return t.place(i, k, out) }
  private get skip() { return `${(this.g as any).ui?.shell.word('skip') ?? ''} ${t.rtl ? '‹' : '›'}` }
  /** Chooses whom to look at, and from where. Looks only. */
  private stage() {
    const s = this.show!, { g } = this, all = [...this.tracks.values()], asked = s.o.of === undefined ? [] : [s.o.of as Of].flat() as Entity[]; s.who = asked.map((e) => this.tracks.get(e)).filter((t): t is Track => !!t)
    const run = (t: Track, a = s.from, b = s.to) => this.where(t, a, _a).distanceTo(this.where(t, b, _d)); if (!s.who.length) s.who = all.sort((a, b) => run(b) - run(a)).slice(0, 2); const A = s.who[0]; if (!A) return; g.render.whole = true; g.fx?.system.clear(); g.root.classList.add('geco-replay')
    if (s.o.label !== false) this.mark(s.o)
    g.sfx?.('whoosh', { volume: 0.5, pitch: 0.7 }); (g as any).audio?.duck((s.to - s.from) / s.slow, 0.45)
    const rig = g.render.rigs[0].three, tall = Math.max(...s.who.map((t) => t.tall)), aspect = g.render.width / Math.max(1, g.render.height); s.fov = aspect < 1 ? 52 : 36; const half = Math.tan(s.fov * Math.PI / 360) * Math.min(1, aspect); rig.getWorldDirection(_d); const now = Math.atan2(_d.x, _d.z)
    let wide = 0; for (const t of [s.mark - 0.15, s.mark, s.mark + 0.15]) for (const x of s.who) wide = Math.max(wide, this.where(x, t, _a).distanceTo(this.where(A, t, _p))); s.dist = clamp((Math.min(wide, tall * 3) * 0.45 + tall * 0.78) / half, tall * 2.2, 26)
    this.where(A, s.mark - 0.1, _a); this.where(A, Math.min(s.to, s.mark + 0.6), _d).sub(_a).setY(0); const way = _d.length() > 0.4 ? Math.atan2(_d.x, _d.z) : now + 0.9, cam = s.o.camera ?? 'low'; s.rise = cam === 'high' ? 0.95 : cam === 'front' ? 0.2 : 0.3
    if (typeof cam !== 'string') { s.seat = toVec(cam as Place, new Vector3(), (x, z) => g.groundAt(x, z), 'g.replay → camera'); return } if (!['low', 'high', 'front'].includes(cam)) fail(`g.replay: camera is "${cam}".`, "Use 'low', 'high', 'front' or a place.")
    // Beside them, a little from behind, so that whoever flies goes across the picture and away. The side with a free view wins, then the one nearest to the view of before.
    let best = 1e9; for (const turn of cam === 'front' ? [Math.PI, Math.PI - 0.5, Math.PI + 0.5] : [1.25, -1.25, 0.85, -0.85, 1.8, -1.8]) {
      const yaw = way + turn; let bad = Math.abs(angleTo(now, yaw)) * 0.12; for (const t of [s.mark - 0.3, s.mark, s.mark + 0.5]) { this.where(A, t, _a).y += tall * 0.6; _d.set(-Math.sin(yaw) * Math.cos(s.rise), Math.sin(s.rise), -Math.cos(yaw) * Math.cos(s.rise)); const h = g.physics.ray(_a, _d, { max: s.dist, tag: '\u0000none' }); if (h) bad += 1 - h.dist / s.dist
        for (const o of all) if (!s.who.includes(o) && o.e.maxHp > 0) { this.where(o, t, _p).sub(_a).setY(0); const l = _p.x * _d.x + _p.z * _d.z; if (l > 0.5 && l < s.dist && Math.hypot(_p.x - _d.x * l, _p.z - _d.z * l) < o.tall * 0.6) bad += 0.35 }
        // The one who struck does not stand before the one who was struck.
        for (const o of s.who.slice(1)) { this.where(o, t, _p).sub(_a).setY(0); const l = _p.x * _d.x + _p.z * _d.z; if (l > 0.1 && Math.hypot(_p.x - _d.x * l, _p.z - _d.z * l) < tall * 0.35) bad += 0.45 } }
      if (bad < best) { best = bad; s.yaw = yaw; s.drift = Math.sign(turn) * -0.32 }
    }
  }
  private mark(o: ReplayOptions) { style(); const el = this.el = document.createElement('div'); el.className = 'geco-rp'; el.innerHTML = `<b><i></i></b>${o.skip === false ? '' : '<u></u>'}`; el.firstElementChild!.append(o.label ? shown(String(o.label)) : t`Replay` /* over a picture: the last moments once more, slowly */); const u = el.querySelector('u'); if (u) u.textContent = this.skip; this.g.root.appendChild(el) }
  /** Draws the past over the present. */
  frame(alpha: number, dt: number) {
    if (this.film) { this.giveBack(); const { is } = this.film; is.frame(this.g.paused ? 0 : dt); for (const { who } of is.runs) if (who?.alive) this.hide(who, (this.g as any).herd) }
    const s = this.show; if (!s) return; this.giveBack(); const { g } = this, herd = (g as any).herd, t = s.last + (s.at - s.last) * alpha, [i, k] = this.index(t), now = new Set<Entity>()
    for (const [e, T] of this.tracks) {
      const there = i >= T.from && i <= T.to, d = T.data; now.add(e); const live = !!e._ob.parent; if (!there || !d[(i % this.n) * T.size + 10]) { if (live) this.hide(e, herd); continue }
      const a = (i % this.n) * T.size, b = (Math.min(i + 1, T.to) % this.n) * T.size, o = e._ob, L: Loan = { o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), v: o.visible, out: !live }; this.loans.push(L); if (!live) g.scene.add(o); o.visible = true
      if (!e.parent || !live) { T.place(i, k, o.position); turn(d, a + 3, b + 3, k, o.quaternion); o.scale.set(d[a + 7] + (d[b + 7] - d[a + 7]) * k, d[a + 8] + (d[b + 8] - d[a + 8]) * k, d[a + 9] + (d[b + 9] - d[a + 9]) * k) }
      let p = ROOT; for (const x of T.nodes) { this.loans.push({ o: x, p: x.position.clone(), q: x.quaternion.clone(), v: x.visible }); x.position.set(d[a + p] + (d[b + p] - d[a + p]) * k, d[a + p + 1] + (d[b + p + 1] - d[a + p + 1]) * k, d[a + p + 2] + (d[b + p + 2] - d[a + p + 2]) * k); turn(d, a + p + 3, b + p + 3, k, x.quaternion); p += NODE }
      const c = e as any; if (c.levels?.[c.lv]) { this.loans.push({ o: c.levels[c.lv], v: c.levels[c.lv].visible }); c.levels[c.lv].visible = true } if (c.slot && live) { o.updateMatrix(); g.batches.move(c.slot, o.matrix) }
      if (T.beast) { if (c._row >= 0) herd.mesh.setVisibleAt(c._row, false); const A = T.row![i % this.n], B = T.row![Math.min(i + 1, T.to) % this.n] ?? A; if (!A) continue; if (T.ghost < 0) herd.mesh.each[T.ghost = herd.join(T.beast)].paint = g.materials.paint(o); herd.blend(T.ghost, T.beast, A, B, k)
        const M = _m.elements, ma = (i % this.n) * 16, mb = (Math.min(i + 1, T.to) % this.n) * 16; for (let j = 0; j < 16; j++) M[j] = T.mats![ma + j] + (T.mats![mb + j] - T.mats![ma + j]) * k; herd.level(T.ghost, T.beast, 0); herd.place(T.ghost, _m, true); herd.mesh.visible = true }
    }
    for (const e of g.entities) if (!now.has(e) && (e.age < g.time - s.from || (e as any).actor)) this.hide(e, herd)
    // What burst and banged then does so again, lower and softer.
    this.quiet = true; while (s.next < this.past.length && this.past[s.next].t <= t) { const x = this.past[s.next++]; if (x.t < s.from) continue; if (x.sound) g.sfx(x.name, { ...x.o, at: x.at, volume: (x.o.volume ?? 1) * 0.85, pitch: (x.o.pitch ?? 1) * 0.68 }); else g.fx(x.name, x.at!, { ...x.o, sfx: false }) } this.quiet = false
  }
  private hide(e: Entity, herd: any) { const o = e._ob, c = e as any; if (o.visible) { this.loans.push({ o, v: true }); o.visible = false } if (c._row >= 0) herd.mesh.setVisibleAt(c._row, false); if (c.slot) this.g.batches.move(c.slot, _m.makeScale(0, 0, 0)) }
  /** Everybody gets their own place back. */
  giveBack() { for (let j = this.loans.length - 1; j >= 0; j--) { const l = this.loans[j]; if (l.p) l.o.position.copy(l.p); if (l.q) l.o.quaternion.copy(l.q); if (l.s) l.o.scale.copy(l.s); l.o.visible = l.v; if (l.out) l.o.removeFromParent() } this.loans.length = 0 }
  /** Metres free of walls from a place in a direction. A post or a trunk may pass before the camera; a wall may not. */
  private room(from: Vector3, way: Vector3, max: number) {
    const P = this.g.physics, o = { max: max + 0.3, tag: '\u0000none' }, free = P.sweep(from, way, 0.25, o)?.dist ?? 1e9; if (free > max) return free; const back = _a.copy(from).addScaledVector(way, max); if (P.overlap(back, 0.3).some((e) => e.body?.kind === 'static')) return free - 0.05
    const x = way.z, z = -way.x; for (const k of [-0.7, 0.7]) if (P.ray([from.x + x * k, from.y, from.z + z * k], way, o)) return free - 0.05; return max
  }
  /** After the cameras have moved: all of them see it from the same place. */
  look(dt: number, alpha: number) {
    const s = this.show; if (!s?.who.length) return; const { g } = this, t = s.last + (s.at - s.last) * alpha, u = clamp((t - s.from) / (s.to - s.from)), A = s.who[0], tall = A.tall, at = this.where(A, t, _p); at.y += tall * 0.55; const low = this.where(A, s.from, _a).y
    for (const x of s.who.slice(1, 3)) { this.where(x, t, _d).y += x.tall * 0.55; const d = _d.distanceTo(at); if (d < tall * 4.5) at.lerp(_d, 0.34 * clamp(1.6 - d / (tall * 2.8))) } if (at.y < low - tall * 0.6) at.y = low - tall * 0.6 + (at.y - low + tall * 0.6) * 0.55
    if (s.fresh) { s.aim.copy(at); s.fresh = false } else { const k = 1 - Math.exp(-9 * dt); s.aim.lerp(at, k) }
    const yaw = s.yaw + s.drift * (u - 0.4), dist = s.dist * (1.1 - 0.16 * Math.min(1, u * 1.6) + 0.3 * Math.max(0, u - 0.62)), way = (up: number) => _d.set(-Math.sin(yaw) * Math.cos(up), Math.sin(up), -Math.cos(yaw) * Math.cos(up))
    // It keeps out of walls: nearer first, and over them where nearer would be too near.
    if (!s.seat) { let near = 0, up = s.rise; for (const r of [s.rise, 0.8, 1.2]) { if (near && r <= s.rise) continue; const free = Math.min(dist, this.room(s.aim, way(r), dist)); if (free > near + 0.3) { near = free; up = r } if (near > dist * 0.62) break } near = Math.max(near, tall * 0.8)
      s.up = s.near ? damp(s.up, up, 5, dt) : up; const free = this.room(s.aim, way(s.up), dist); near = Math.max(tall * 0.8, Math.min(dist, free)); s.near = s.near ? damp(s.near, near, near < s.near ? 30 : 4, dt) : near }
    for (const r of g.render.rigs) {
      const c = r.three; if (s.seat) c.position.copy(s.seat); else { c.position.copy(way(s.up)).multiplyScalar(s.near).add(s.aim); const floor = Math.max(low + tall * 0.35, (g.terrainHeight?.(c.position.x, c.position.z) ?? -1e9) + 0.4); if (c.position.y < floor) c.position.y = floor }
      c.fov = s.seat ? clamp(Math.atan(tall * 2.4 / Math.max(1, c.position.distanceTo(s.aim))) * 114, 12, 50) : s.fov; c.near = 0.1; c.lookAt(s.aim); c.updateProjectionMatrix(); c.updateMatrixWorld(); r.focus = c.position.distanceTo(s.aim)
    }
  }
}
const CSS = `.geco-replay .ui-hud,.geco-replay .geco-touch,.geco-replay .ui-world,.geco-replay .ui-mt-tags{opacity:0!important;transition:none;pointer-events:none!important}.geco-replay .ui-hud *,.geco-replay .geco-touch *{pointer-events:none!important}.geco-rp{direction:ltr;--k:max(calc(1px*var(--g-u,1)),.86px);position:absolute;inset:0;z-index:18;pointer-events:none;animation:geco-rp .32s ease-out;color:#fff;font:800 calc(24*var(--k))/1 var(--g-title,system-ui)}.geco-rp::before,.geco-rp::after{content:'';position:absolute;left:0;right:0;height:7%;background:#05060a}.geco-rp::before{top:0}.geco-rp::after{bottom:0}.geco-rp b{position:absolute;left:calc(26*var(--k) + var(--g-left,0px));top:calc(7% + 16*var(--k));display:flex;align-items:center;gap:calc(9*var(--k));padding:calc(8*var(--k)) calc(15*var(--k));border-radius:99px;background:#0b0d14b8;font-weight:800}.geco-rp i{width:.6em;height:.6em;border-radius:50%;background:#ff3b30;animation:geco-rpd 1s infinite}.geco-rp u{position:absolute;right:calc(26*var(--k) + var(--g-right,0px));bottom:calc(7% + 16*var(--k));padding:calc(7*var(--k)) calc(13*var(--k));border-radius:99px;background:#0b0d14b8;text-decoration:none;font:700 calc(17*var(--k))/1 var(--g-font,system-ui)}@keyframes geco-rp{from{background:#fff}to{background:#fff0}}@keyframes geco-rpd{50%{opacity:.25}}`
const style = () => styles('geco-replay', CSS)

declare module '../game' {
  interface Game {
    /** The last seconds once more in slow motion, from a better place: goals, photo finishes, last blows. */
    replay: ReplayCall
  }
}
const recorders = new WeakMap<Game, Recorder>()
export const replayPlugin: Plugin = {
  name: 'replay', order: 19,
  install(g) {
    const R = new Recorder(g); recorders.set(g, R); g.replay = Object.assign((o: ReplayOptions = {}) => R.start(check(o, 'ReplayOptions', 'g.replay')), { keep: (s?: number) => R.keep(s), stop: () => R.stop(false), playing: false }) as ReplayCall; Object.defineProperty(g.replay, 'playing', { get: () => R.playing })
    const fx = g.fx, sfx = g.sfx; if (fx) g.fx = Object.assign((n: string, at: any, o?: any) => R.note(n, at, o, false) ? fx(n, at, o) : fx(n, [0, -9e3, 0], { sfx: false, light: false, shake: false } as any), fx) as Game['fx']
    if (sfx) g.sfx = ((n: any, o?: any) => R.note(n, o?.at, o, true) ? sfx(n, o) : sfx(false)) as Game['sfx']
    // After the cameras, before the picture; and after the picture everything is given back.
    g.plugins.push({ name: 'replay view', order: 57, frame(_g, dt, alpha) { R.look(dt, alpha) } }, { name: 'replay end', order: 998, draw() { R.giveBack() } })
  },
  tick(g) { recorders.get(g)?.tick() },
  frame(g, dt, alpha) { const R = recorders.get(g)!; R.record(alpha); R.frame(alpha, dt) },
  sceneEnd(g) { recorders.get(g)?.clear() },
}
