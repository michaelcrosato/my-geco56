// The developer's page: every number of tune() as a slider, and tools to try a game out with. It stands beside the scene, which may go on meanwhile;
// the pause menu and F2 open it. Nothing done with it counts: no record is kept, and in a challenge or a session (fair) it is not there at all.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, LineBasicMaterial, LineSegments, Vector3 } from 'three'
import { check, fail, report, suggest, warn } from '../core/errors'
import { clamp } from '../core/math'
import { tuning, WHEN, type Dial, type TuneValue } from '../core/tune'
import type { Game, Plugin } from '../game'
import { PAD } from '../input/gamepad'
import type { Player } from '../input/input'
import type { Collider } from '@dimforge/rapier3d-compat'
import type { Entity } from '../core/entity'
import { Bot } from '../play/bot'
import type { Layer } from './nav'
import { rowsOf, stepOf, type Row, type RowOptions } from './rows'
import { nice, type EndOptions } from './shell'
import { div, esc } from './ui'
import { blanks, say, texts, type Blank } from './lines'

declare module '../game' {
  interface GameConfig {
    /** Rows of your own on the page Developer, beside its sliders and tools (docs: dev): { 'Skip this fight': (g) => … }. true: the page without any; false: no such page. */
    dev?: Record<string, ((g: Game) => unknown) | RowOptions> | boolean
  }
  interface Game {
    /** Tools to try the game with, for people (page Developer, F2), scripts and tests: g.dev.god = true, g.dev.set('run', 7). */
    dev: Dev
  }
}
/** Somewhere to go: a level, a mode, a scene, a challenge. */
export interface DevPlace { label: string; go(): void }
/** What the page says. menu.words can change all of it. */
const SAYS = texts({
  dev: 'Developer', numbers: 'Numbers', tools: 'Tools', changed: '{n} changed', putback: 'Put all of them back', nothing: 'Nothing is changed', copy: 'Copy what was changed', copied: 'It is on the clipboard: put it into the source.', bycopy: 'Copy it from here and put it into the source.',
  begun: 'Read when the scene began: begin again to see it', loaded: 'Read only while the game loads', unread: 'Nothing has read it yet', hosted: 'The host turns it', again2: 'Begin this scene again',
  own: 'This game', time: 'Time', runs: 'Let the game go on', runskeys: 'Play with W A S D, turn numbers with the arrows', runspad: 'Play with the sticks, turn numbers with the direction pad', runstouch: 'Play beside the page while it stays', pace: 'Speed', onestep: 'One step', stepat: 'Step {n}, {t} s',
  round: 'This round', god: 'No damage', onehit: 'One hit wins', plays: 'The computer plays', goto: 'Go to', level: 'Level', winnow: 'Win now', losenow: 'Lose now', dice: 'Same dice every time', seed: 'Seed {n}', wouldlose: 'Lost here, if it counted',
  sight: 'What one sees', flies: 'Fly with the camera', landed: 'Give the camera back', bare: 'Hide the display', shapes: 'Shapes of physics', cost: 'What a picture costs', offline: 'Not while playing with others', uncounted: 'Played with the developer\u2019s tools: no record is kept.',
  flykeys: 'W A S D fly · Q E down and up · Drag to look · Wheel for speed', flypad: 'Sticks fly and look · {zoom} down and up', flytouch: 'Left: fly · Right: look · Tap here to go back',
})
type Says = keyof typeof SAYS
/** What can be switched on. */
interface Tools { god: boolean; onehit: boolean; auto: boolean; speed: number; camera: boolean; bare: boolean; shapes: boolean; meter: boolean; seed?: number | string }
const NONE: Tools = { god: false, onehit: false, auto: false, speed: 1, camera: false, bare: false, shapes: false, meter: false }
/** What reaches into the rules: with one of these on nothing counts, and where others play along they do nothing. */ const REACH = ['god', 'onehit', 'auto', 'speed', 'seed'] as const
/** Numbers up to this many stand on one page; more get a page for each group. */ const ONE = 14
/** The address of the page asks for the tools. */ const ASKED = /[?&]dev\b/.test(globalThis.location?.search ?? '')

export class Dev {
  /** @internal Places that other parts of the engine know of, beside levels, modes and scenes. */ readonly places: (() => DevPlace[])[] = []
  private on: Tools = { ...NONE }; private own: Row[] = []; private marked = false; private same = false; private sure = false; private toldAt = -9; private seed0?: number | string
  private page?: { layer: Layer; close(): void }; private hold?: () => void; private runs = false; private at = 0; private reopen = false; private told = false
  constructor(readonly g: Game) {}

  // ---- numbers ----
  /** Turns a number of tune(), as its slider does: g.dev.set('run', 7), or several at once: g.dev.set({ run: 7, 'guard.sight': 14 }). */
  set(name: string | Record<string, TuneValue>, value?: TuneValue) {
    if (typeof name === 'object') { for (const [k, v] of Object.entries(name)) this.set(k, v); return }
    if (this.shut) fail(`g.dev.set('${name}') while a challenge or a session goes on.`, 'There all numbers are as in the source, the same for everybody.')
    if (value === undefined) fail(`g.dev.set('${name}') was given no value.`, "Example: g.dev.set('run', 7). g.dev.reset('run') puts it back.")
    if (this.online) { if (!tuning.dials.has(name)) tuning.set(name, value); if (!this.g.net.host) fail(`g.dev.set('${name}'): somebody else is the host.`, 'Online the numbers of the host count for everybody.'); this.g.net.send('$tune', { [name]: value }) }
    tuning.set(name, value)
  }
  /** Puts a number back to what the source says, or all of them. */
  reset(name?: string) { for (const d of name === undefined ? tuning.changed : [tuning.dials.get(name) ?? fail(`g.dev.reset('${name}'): there is no such number.`, suggest(name, tuning.dials.keys()))]) this.set(d.path, d.first) }
  /** Every number of tune() by name: { run: { now: 7, first: 5.2, least: 3, most: 9 } }. */
  get numbers() { return Object.fromEntries([...tuning.dials.values()].map((d) => [d.path, { now: tuning.value(d), first: d.first, ...(d.kind === 'slide' ? { least: d.least, most: d.most } : {}) }])) }
  /** What was changed, as text for the source. */
  get text() { return tuning.text() }
  /** @internal Numbers that nobody has read so far, by name. */
  get unread() { return [...tuning.dials.values()].filter((d) => !d.read).map((d) => d.path) }

  // ---- tools ----
  /** No damage: nobody hurts the people who play, and g.lose() does nothing. */
  get god() { return this.on.god && this.free } set god(v: boolean) { this.turn({ god: !!v }) }
  /** One hit wins: whoever is hurt by a player falls at once. */
  get onehit() { return this.on.onehit && this.free } set onehit(v: boolean) { this.turn({ onehit: !!v }) }
  /** The computer presses the first player's buttons. */
  get auto() { return this.on.auto && this.free } set auto(v: boolean) { this.turn({ auto: !!v }) }
  /** How fast time goes: 1 as usual, 0.1 slow motion, 4 four times as fast. */
  get speed() { return this.free ? this.on.speed : 1 } set speed(v: number) { if (!(v > 0 && v <= 20)) fail(`g.dev.speed = ${v} is not possible.`, 'Between 0.05 and 20: 1 is as usual, 0.1 slow motion.'); this.turn({ speed: v }) }
  /** Every new scene plays out with this seed. undefined: with another one each time. */
  get seed() { return this.on.seed } set seed(v: number | string | undefined) { this.turn({ seed: v }) }
  /** The camera stands free: W A S D and the mouse, two sticks or two fingers fly it. */
  get camera() { return this.on.camera && !this.shut } set camera(v: boolean) { this.turn({ camera: !!v }) }
  /** Hides all that is drawn over the picture. */
  get bare() { return this.on.bare && !this.shut } set bare(v: boolean) { this.turn({ bare: !!v }) }
  /** Draws the shapes that physics goes by: what stands still blue, what moves orange, what only notices green. */
  get shapes() { return this.on.shapes && !this.shut } set shapes(v: boolean) { this.turn({ shapes: !!v }) }
  /** Shows at the top of the screen what a picture costs. */
  get meter() { return this.on.meter && !this.shut } set meter(v: boolean) { this.turn({ meter: !!v }); const S = this.g.save; if (v) S.$meter = true; else delete S.$meter }
  /** Was anything of this round done with changed numbers or tools? Then no record is kept. A list of your own leaves it out as well: if (!g.dev.touched) … */
  get touched(): boolean { return this.marked || this.easier || !this.shut && Object.keys(tuning.differs).length > 0 }
  /** @internal */ get uncounted() { return this.word('uncounted') }
  private get easier() { return this.free && REACH.some((k) => this.on[k] !== NONE[k]) }
  /** May the page be opened? F2 does it in every game that does not say dev: false. */ private get able() { return !this.shut && (this.g.config.dev !== false || ASKED) }
  /** Is it in the pause menu as well? Where there are numbers to turn, where the game says so, and with ?dev in the address. */
  get offered() { return this.able && (ASKED || !!this.g.config.dev || tuning.dials.size > 0) }
  private shut = false
  private get online() { return !!this.g.net?.session?.on }
  /** Tools that reach into the rules: not where others play along. */ private get free() { return !this.shut && !this.online }
  /** @internal While something counts for others, a challenge or a session: all numbers as in the source, no tool works, and the page is not there. */
  fair(on = true) { this.shut = on; if (on) { this.close(); this.marked = false } tuning.lend(on ? {} : undefined); this.apply() }

  private turn(o: Partial<Tools>) {
    if (this.shut) return; if (this.online) for (const k of REACH) delete o[k]; const was = this.easier; Object.assign(this.on, o); if (this.g.sceneName && !this.g.demo && (was || this.easier)) this.marked = true; this.apply()
  }
  /** Brings about what is switched on. */
  private apply() {
    const { g, on } = this, C = g.config; g.haste = this.speed; g.root.classList.toggle('ui-bared', this.bare); const { seed } = on
    if (seed !== undefined && this.free) { if (this.seed0 === undefined) this.seed0 = C.seed ?? ''; C.seed = seed } else if (this.seed0 !== undefined) { if (this.seed0 === '') delete C.seed; else C.seed = this.seed0; this.seed0 = undefined }
    if (this.auto !== !!this.bot) { if (this.auto) this.play(); else this.rest() } if (!this.camera) this.land(true); else if (!this.flying && !this.page) this.takeoff(); this.lines(); this.gauge()
  }

  /** Lets steps of the game pass while it stands still, and shows where they led. */
  async step(n = 1) { const { g } = this; this.mark(); for (let i = 0; i < n; i++) await g._tick(); g._frame(1 / 60, 1) }
  private mark() { if (this.free) this.marked = true }
  /** Ends the round as won or lost, also where nobody can lose. */
  end(won: boolean, o?: EndOptions) { this.mark(); this.close(); this.sure = true; try { if (won) this.g.win(o); else this.g.lose(o) } finally { this.sure = false } }

  // ---- the computer plays ----
  private bot?: Bot; private turns = 0
  private play() {
    const { g } = this; if (g.demo || !g.sceneName || g.attract?.now) return; const bot = this.bot = new Bot(g, g.player), me = ++this.turns, over = () => me !== this.turns
    void (async () => { while (!over()) { try { await bot.explore({ seconds: 600, until: over }) } catch (e) { report(e, 'g.dev.auto') } await g.wait(1) } })()
  }
  private rest() { this.turns++; const b = this.bot; this.bot = undefined; if (b && b.player.entity) this.g.autopilot(b.player).free(); b?.player.input.free() }

  // ---- a camera of one's own ----
  private eye = { p: new Vector3(), yaw: 0, pitch: 0, speed: 8 }; private flying?: { layer: Layer; el: HTMLElement; done(): void }; private fingers = new Map<number, { x: number; y: number; x0: number; y0: number; left: boolean }>()
  private takeoff() {
    const { g } = this, { ui } = g, rig = g.render.rigs[0], { eye } = this; if (this.flying || !rig) return
    if (!rig.director) { const d = rig.three.getWorldDirection(new Vector3()); eye.p.copy(rig.three.position); eye.yaw = Math.atan2(d.x, d.z); eye.pitch = -Math.asin(clamp(d.y, -1, 1)); const { fov } = rig.three; rig.director = (cam, aim) => { cam.position.copy(eye.p); aim.set(Math.sin(eye.yaw) * Math.cos(eye.pitch), -Math.sin(eye.pitch), Math.cos(eye.yaw) * Math.cos(eye.pitch)).add(eye.p); return fov }; g.render.whole = true }
    const { hand } = ui.nav, say = esc(this.word(hand === 'gamepad' ? 'flypad' : hand === 'touch' ? 'flytouch' : 'flykeys')).replace('{zoom}', () => ui.glyph('zoom')), touch = hand === 'touch'
    const el = div('ui-screen ui-live ui-fly', `<div class="ui-flyhint"${touch ? ' data-f="back"' : ''}>${say}</div>`); el.dataset.layer = ''; ui.put(el, true); this.fingers.clear()
    const drag = (e: PointerEvent, f: { x: number; y: number }) => { const k = e.pointerType === 'mouse' ? 0.004 : 0.006; eye.yaw -= (e.clientX - f.x) * k; eye.pitch = clamp(eye.pitch + (e.clientY - f.y) * k, -1.5, 1.5) }
    el.addEventListener('pointerdown', (e) => { if ((e.target as Element).closest('[data-f]')) return; el.setPointerCapture?.(e.pointerId); this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, left: e.pointerType !== 'mouse' && e.clientX < ui.w / 2 }) })
    el.addEventListener('pointermove', (e) => { const f = this.fingers.get(e.pointerId); if (!f) return; if (!f.left) drag(e, f); f.x = e.clientX; f.y = e.clientY }); for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, (e) => { this.fingers.delete((e as PointerEvent).pointerId) })
    el.addEventListener('wheel', (e) => { eye.speed = clamp(eye.speed * Math.exp(-e.deltaY / 500), 0.5, 200) }, { passive: true })
    const layer: Layer = { el, at: null, own: true, back: () => { const { runs } = this; this.land(); this.show(runs) }, press: (m) => m !== 'back' && m !== 'start' && !(m === 'ok' && touch) }; el.querySelector('[data-f]')?.addEventListener('pick', () => layer.back!())
    ui.nav.open(layer); this.flying = { layer, el, done: () => { ui.nav.close(layer); el.remove() } }
  }
  /** Whoever flew it does no longer. all: the game has it back; otherwise it stays where it is. */
  private land(all = false) { this.flying?.done(); this.flying = undefined; const { render } = this.g, rig = render?.rigs[0]; if (all && rig?.director && !this.g.attract?.now) { rig.director = undefined; render.whole = false; rig.cut() } }
  private fly(dt: number) {
    const { eye, g } = this, { devices } = g.inputs, K = devices.keys.on, down = (...c: string[]) => +c.some((x) => K.is(x)); if (g.paused) K.step() // nobody else does while the game stands still
    let x = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), z = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown'), y = down('KeyE', 'Space') - down('KeyQ', 'KeyC'), turn = 0, tilt = 0, fast = down('ShiftLeft', 'ShiftRight') ? 4 : 1
    for (const p of devices.pads.connected) { x += p.left.x; z += p.left.y; turn += p.right.x; tilt -= p.right.y; y += p.v[PAD.rt] - p.v[PAD.lt]; if (p.v[PAD.l3] > 0.5 || p.v[PAD.rb] > 0.5) fast = 4 }
    for (const f of this.fingers.values()) if (f.left) { x += clamp((f.x - f.x0) / 60, -1, 1); z -= clamp((f.y - f.y0) / 60, -1, 1) }
    eye.yaw -= turn * 2.6 * dt; eye.pitch = clamp(eye.pitch + tilt * 1.8 * dt, -1.5, 1.5); const s = Math.sin(eye.yaw), c = Math.cos(eye.yaw), k = eye.speed * fast * dt, cp = Math.cos(eye.pitch)
    eye.p.x += (-c * x + s * cp * z) * k; eye.p.z += (s * x + c * cp * z) * k; eye.p.y += (y - Math.sin(eye.pitch) * z) * k
  }

  // ---- shapes of physics ----
  private wires?: LineSegments; private sizes = new WeakMap<Collider, number>()
  /** Metres it reaches from a corner to the middle; nothing for landscapes, which would be nothing but lines. */
  private size(c: Collider) { let r = this.sizes.get(c); if (r === undefined) { const s = c.shape as unknown as { halfExtents?: { x: number; y: number; z: number }; radius?: number; halfHeight?: number; indices?: ArrayLike<number>; heights?: unknown; vertices?: Float32Array }, h = s.halfExtents; r = h ? Math.hypot(h.x, h.y, h.z) : s.radius !== undefined ? s.radius + (s.halfHeight ?? 0) : s.heights || (s.indices?.length ?? 0) > 9000 ? -1 : (s.vertices ? Math.sqrt(s.vertices.reduce((m, _, i, v) => i % 3 ? m : Math.max(m, v[i] ** 2 + v[i + 1] ** 2 + v[i + 2] ** 2), 0)) : 2); this.sizes.set(c, r) } return r }
  private lines() {
    const { g } = this, MOST = 60000, FAR = 45; if (!this.shapes || !g.physics?.world || !g.sceneName) { this.wires?.removeFromParent(); return }
    const W = this.wires ??= (() => { const geo = new BufferGeometry(); for (const n of ['position', 'color']) { const a = new BufferAttribute(new Float32Array(MOST * 3), 3); a.setUsage(DynamicDrawUsage); geo.setAttribute(n, a) } const w = new LineSegments(geo, new LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.9, toneMapped: false, fog: false })); w.frustumCulled = false; w.renderOrder = 999; w.name = 'shapes'; return w })()
    if (W.parent !== g.scene) g.scene.add(W); const eye = g.render.rigs[0].three.position, [P, C] = ['position', 'color'].map((n) => W.geometry.attributes[n] as BufferAttribute); let n = 0
    // Once for each kind: the library says which lines there are, but not whose they are.
    const kindOf = (c: Collider) => c.isSensor() ? 2 : c.parent()?.isDynamic() || c.parent()?.isKinematic() || g.physics.owners.get(c.handle)?.actor ? 1 : 0, at = (c: Collider) => { const r = this.size(c), t = c.translation(); return r >= 0 && Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z) - r < FAR }
    for (const [kind, r, gr, b] of [[0, 0.25, 0.65, 1], [1, 1, 0.6, 0.1], [2, 0.3, 1, 0.45]]) {
      const v = g.physics.world.debugRender(undefined, (c) => kindOf(c) === kind && at(c)).vertices, m = Math.min(v.length / 3, MOST - n); (P.array as Float32Array).set(v.subarray(0, m * 3), n * 3)
      for (let i = n; i < n + m; i++) C.setXYZ(i, r, gr, b); n += m
    }
    W.geometry.setDrawRange(0, n); for (const a of [P, C]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 3); a.needsUpdate = true }
  }

  // ---- what a picture costs ----
  private strip?: { el: HTMLElement; text: HTMLElement; graph: HTMLCanvasElement; high: number }; private times = new Float32Array(120); private n = 0; private shown = 0; private wait = 0; private work = 0; private pressed = 0; private lag = 0
  private count() { const now = performance.now(); if (this.shown) this.times[this.n++ % 120] = now - this.shown; this.shown = now; this.work += (this.g.work - this.work) * 0.1; const p = this.pressed; if (p) { this.pressed = 0; requestAnimationFrame((t) => { const d = Math.max(0, t - p); this.lag = this.lag ? this.lag + (d - this.lag) * 0.3 : d }) } }
  /** In words, the most important first. bad: that needs looking at. */
  private costs(): { say: string; bad?: boolean }[] {
    const i = this.g.render.info, l = [...this.times.subarray(0, Math.min(120, this.n))], mean = l.reduce((a, b) => a + b, 0) / (l.length || 1), worst = Math.max(0, ...l), ms = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} ms`
    return [{ say: `${mean ? Math.round(1000 / mean) : 0} fps`, bad: mean > 21 }, { say: `worst ${ms(worst)}`, bad: worst > 40 }, { say: `script ${ms(this.work)}`, bad: this.work > 9 }, ...(i.ms ? [{ say: `card ${ms(i.ms)}`, bad: i.ms > 14 }] : []), { say: `${i.calls} calls`, bad: i.calls > 400 }, { say: `${i.triangles < 1e6 ? `${Math.round(i.triangles / 1000)}k` : `${(i.triangles / 1e6).toFixed(1)}M`} triangles`, bad: i.triangles > 2.5e6 }, { say: `${Math.round(i.mb)} MB` }, ...(this.lag ? [{ say: `button ${ms(this.lag)}`, bad: this.lag > 60 }] : []), ...(i.late.length ? [{ say: `${i.late.length} shader${i.late.length > 1 ? 's' : ''} made late`, bad: true }] : []), { say: this.g.render.quality.name }]
  }
  /** Puts the strip up or takes it away; what else is at the top makes room for it. */
  private gauge() {
    const { ui } = this.g; if (!ui) return; if (!this.meter) { if (this.strip) { this.strip.el.remove(); this.strip = undefined; ui.inset = 0; ui.measure() } return }
    if (this.strip) return; const el = div('ui-meter', '<canvas width="120" height="24"></canvas><div></div>'); el.dataset.layer = 'meter'; ui.el.append(el); this.strip = { el, graph: el.firstElementChild as HTMLCanvasElement, text: el.lastElementChild as HTMLElement, high: 0 }; this.wait = 0
  }
  private write() {
    const s = this.strip!, { ui } = this.g, c = s.graph.getContext('2d')!, html = this.costs().slice(0, ui.tall ? 6 : 20).map((x) => `<span${x.bad ? ' class="ui-bad"' : ''}>${esc(x.say)}</span>`).join(''); s.text.innerHTML = html
    c.clearRect(0, 0, 120, 24); for (let i = 0; i < 120; i++) { const t = this.times[(this.n + i) % 120], h = Math.min(24, t * 0.6); c.fillStyle = t > 34 ? '#ff6a5a' : t > 18 ? '#ffd45a' : '#7dffa0'; c.fillRect(i, 24 - h, 1, h) }
    const high = s.el.offsetHeight; if (high !== s.high) { s.high = high; ui.inset = high; ui.measure() }
  }

  // ---- the page ----
  private word(k: Says, o?: Record<string, Blank>) { const own = this.g.ui.shell.o.words?.[k === 'dev' ? k : `dev_${k}`]; return own ? blanks(own, o) : say(SAYS[k], o) }
  private say(k: Says, o: Record<string, Blank>) { return this.word(k, o) }
  /** What is on and what was changed, for the button in the pause menu: somebody may have forgotten it. */
  private get state() { const n = tuning.own ? tuning.changed.length : 0; return [n && this.say('changed', { n }), ...(['god', 'onehit'] as const).map((k) => this[k] && this.word(k)), this.auto && this.word('plays'), this.speed !== 1 && `${this.speed}×`].filter(Boolean).join(' · ') || undefined }
  /** Opens the page beside the scene, as the button in the pause menu and F2 do: for a menu of your own. */
  open() { this.show(false) }
  private show(runs: boolean) {
    const { g } = this, { ui } = g, S = ui.shell; if (this.page || this.shut || g.demo || !g.sceneName || S.leaving || g.attract?.now) return; if (S.pausing) S.resume(); this.land()
    const pages = this.pages(), s = S.list({ title: () => this.word('dev'), pages, page: Math.min(this.at, pages.length - 1), turned: (n) => { this.at = n }, at: 'right', live: true, free: true, veil: 0, cls: 'ui-dev', back: () => this.left() }), { layer } = s, { press } = layer
    // Beside the running game only the direction pad is left for it: to the right presses what has nothing to change.
    layer.press = (m, from, p, again) => { const at = layer.at as (HTMLElement & { _adjust?: unknown }) | null; if (m === 'start') { this.close(); return true } if (m === 'right' && this.runs && !again && at && !at._adjust && !at.classList.contains('ui-tab')) { at.dispatchEvent(new CustomEvent('pick')); return true } return press!(m, from, p, again) }
    this.page = { layer, close: () => { s.close(); this.left() } }; this.runs = false; this.stand(!this.online); this.run(runs || this.online)
  }
  /** Takes the page away, and the game goes on. */
  close() { this.page?.close() }
  private left() { this.page = undefined; this.stand(false) }
  private stand(still: boolean) { if (still === !!this.hold) return; if (still) this.hold = this.g.ui.hold(); else { this.hold!(); this.hold = undefined } }
  /** Lets the game go on beside the page, or stops it again. */
  private run(on: boolean) { const { g, page } = this; if (!page || on === this.runs) return; this.runs = on; if (!this.online) this.stand(!on); if (on) g.paused = false; g.ui.nav.share(page.layer, on) }

  private pages(): [string, () => Row[]][] {
    const all = [...tuning.dials.values()], heads = [...new Set(all.map((d) => d.group))], of = (h: string) => all.filter((d) => d.group === h), title = (h: string) => h.split(' · ').map(nice).join(' · ')
    const page = (name: string, list: Dial[], headed: boolean): [string, () => Row[]] => [name, () => [...list.map((d, i): Row => ({ ...this.dial(d), group: headed && d.group !== (list[i - 1]?.group ?? '') ? title(d.group) : undefined })), ...this.ends()]]
    const numbers = !all.length ? [] : all.length > ONE && heads.length > 1 ? heads.map((h) => page(h ? title(h) : this.word('numbers'), of(h), false)) : [page(this.word('numbers'), heads.flatMap(of), heads.length > 1)]
    return [...numbers, [this.word('tools'), () => this.tools()]]
  }
  /** A number, a switch or a choice as a row. */
  private dial(d: Dial): Row {
    const row: Row = { id: d.path, label: nice(d.name), reset: true, get: () => tuning.value(d), set: (v) => this.set(d.path, v), note: () => this.noteOf(d), locked: () => this.online && !this.g.net.host && this.word('hosted') }
    return d.kind === 'toggle' ? { ...row, toggle: d.first as boolean } : d.kind === 'pick' ? { ...row, pick: d.all!.map((x) => ({ id: x, label: x })), value: d.first as string } : { ...row, slide: [d.first as number, d.least, d.most, d.step ?? stepOf(d.first as number, d.least, d.most, 50)] }
  }
  /** Why turning it may show nothing. */
  private noteOf(d: Dial) { if (tuning.value(d) === d.first || d.read & WHEN.play) return; return this.word(d.read & WHEN.build ? 'begun' : d.read & WHEN.load ? 'loaded' : 'unread') }
  private ends(): Row[] {
    const none = () => !tuning.changed.length && this.word('nothing'), hosted = this.online && !this.g.net.host
    return [{ group: '', id: '$again', label: this.word('again2'), icon: 'restart', locked: () => this.online && this.word('offline'), run: () => this.again() }, { id: '$back', label: this.word('putback'), icon: 'back', locked: () => hosted ? this.word('hosted') : none(), run: () => this.reset() }, { id: '$copy', label: this.word('copy'), icon: 'copy', locked: none, run: () => this.copy() }]
  }
  private again() { const { g } = this; this.reopen = true; this.close(); g.ui.shell.go(g.sceneName, g.sceneParams) }
  private tools(): Row[] {
    const { g } = this, { hand } = g.ui.nav, far = () => this.online && this.word('offline'), flip = (label: Says, k: 'god' | 'onehit' | 'auto', icon: string): Row => ({ id: k, label: this.word(label), icon, toggle: false, locked: far, get: () => this[k], set: (v) => { this[k] = v } }), show = (label: Says, k: 'bare' | 'shapes' | 'meter', icon: string): Row => ({ id: k, label: this.word(label), icon, toggle: false, get: () => this[k], set: (v) => { this[k] = v } })
    const spots = this.spots(), head = (l: Row[], k: Says) => l.map((r, i) => i ? r : { ...r, group: this.word(k) })
    return [
      ...head(this.own, 'own'),
      ...head([{ id: '$runs', label: this.word('runs'), icon: 'play', note: () => this.word(hand === 'gamepad' ? 'runspad' : hand === 'touch' ? 'runstouch' : 'runskeys'), toggle: false, locked: () => this.online && this.word('offline'), get: () => this.runs, set: (v) => this.run(v) }, { id: 'speed', label: this.word('pace'), icon: 'timer', slide: [1, 0.1, 4, 0.05], reset: true, locked: far, format: (n) => `${n}×`, get: () => this.speed, set: (v) => { this.speed = v } },
        { id: '$step', label: this.word('onestep'), icon: 'next', note: () => this.say('stepat', { n: g.clock.tick, t: g.time.toFixed(2) }), locked: far, run: () => { this.run(false); void this.step() } }], 'time'),
      ...head([flip('god', 'god', 'heart'), flip('onehit', 'onehit', 'star'), flip('plays', 'auto', 'robot'), ...(spots.length > 1 ? [{ id: '$goto', label: this.word('goto'), icon: 'flag', locked: far, run: () => g.ui.shell.choices(this.word('goto'), spots.map((s, i) => ({ id: i, label: s.label })), undefined, (i) => { this.close(); spots[i].go() }) }] : []),
        ...(g.over ? [] : [{ id: '$win', label: this.word('winnow'), icon: 'check', locked: far, run: () => this.end(true) }, { id: '$lose', label: this.word('losenow'), icon: 'close', locked: far, run: () => this.end(false) }]), { id: '$dice', label: this.word('dice'), icon: 'dice_five', toggle: false, locked: far, note: () => this.say('seed', { n: g.seed }), get: () => this.seed !== undefined, set: (v) => { this.seed = v ? g.seed : undefined } }], 'round'),
      ...head([{ id: '$fly', label: this.word('flies'), icon: 'video', run: () => { const { runs } = this; this.close(); this.runs = runs; this.stand(!runs && !this.online); this.camera = true } }, ...(this.camera ? [{ id: '$land', label: this.word('landed'), icon: 'back', run: () => { this.camera = false } }] : []), show('bare', 'bare', 'eye_slash'), show('shapes', 'shapes', 'bounding_box'), { ...show('cost', 'meter', 'gauge'), note: () => this.costs().slice(0, 6).map((x) => x.say).join(' · ') }], 'sight'),
    ]
  }
  /** Every mode, level and scene that can be begun, open or not. */
  private spots(): DevPlace[] {
    const { g } = this, S = g.ui.shell, { modes, levels } = S.o, name = (l: { id: string | number; label?: string }) => l.label || (/^\d+$/.test(String(l.id)) ? `${this.word('level')} ${l.id}` : nice(String(l.id)))
    const all = (modes.length ? modes : [undefined]).flatMap((m) => { const list = S.levelsOf(m); return (list.length ? list : [undefined]).flatMap((l) => l || m ? [{ m, l }] : []) }), scenes = Object.keys(g.config.scenes ?? {}).filter((k) => k !== 'title' && !all.some(({ m, l }) => (l?.scene ?? m?.scene) === k)); if (!all.length && scenes.length && !scenes.includes('play')) scenes.unshift('play')
    return [...this.places.flatMap((f) => f()), ...all.map(({ m, l }) => { const scene = l?.scene ?? m?.scene ?? 'play'; return { label: [m && name(m), l && name(l)].filter(Boolean).join(' · '), go: () => S.go(scene, S.chosen(scene, { ...(m && { mode: m.id }), ...(l && { level: l.id }) })) } }), ...scenes.map((k) => ({ label: nice(k), go: () => S.go(k) }))]
  }
  private copy() {
    const { ui } = this.g, text = `// ${this.g.config.title}: numbers that were turned\n${this.text}\n`, s = ui.shell.sheet(this.word('numbers'), `<p>${esc(this.word('bycopy'))}</p><textarea class="ui-copy" readonly spellcheck="false" rows="${Math.min(14, text.split('\n').length + 1)}">${esc(text)}</textarea>`), area = s.body.querySelector('textarea')!
    area.focus(); area.select(); navigator.clipboard?.writeText(text).then(() => { s.body.querySelector('p')!.textContent = this.word('copied') }, () => { /* not allowed here: it stands there to be copied by hand */ })
  }

  // ---- hooks ----
  /** @internal */ install() {
    const { g } = this, { ui, net, save, tool } = g, dev = g.config.dev, S = ui.shell, self = this
    // Its words can be changed like all others, as dev, dev_god and so on. Whoever has none of them need not read them in the list of all words.
    if (Object.keys(S.o.words ?? {}).some((k) => /^dev/.test(k))) for (const k of Object.keys(SAYS)) S.vocabulary.add(k === 'dev' ? k : `dev_${k}`)
    if (dev && typeof dev === 'object') this.own = rowsOf(g, Object.entries(dev).map(([label, x]) => { if (typeof x === 'function') return { label, icon: 'star', run: x }; const o = check(x, 'RowOptions', `game({ dev }) → ${label}`); return { ...o, label: o.label ?? label } }), 'game({ dev })').map((r) => ({ ...r, ...(r.run && { run: (x) => { this.mark(); return r.run!(x) } }), ...(r.set && { set: (v, x) => { this.mark(); return r.set!(v, x) } }) }))
    tuning.keep(save.$tune); tuning.heard = (d) => { const all = tuning.changed; if (all.length) g.save.$tune = Object.fromEntries(all.map((x) => [x.path, [x.now, x.first]])); else delete g.save.$tune; if (this.g.sceneName && !this.g.demo) this.mark(); if (!this.online) g.emit('tune', d.path, d.now) }
    for (const [k, v] of Object.entries(tool.tune ?? {})) tuning.set(k, v as TuneValue, '--tune', true); if (save.$meter && !tool.hold) this.on.meter = true
    S.halts.push({ id: 'dev', get label() { return self.word('dev') }, icon: 'options', order: 35, hidden: () => !this.offered, note: () => this.state, run: () => { ui.later(0, () => this.open()) } })
    net?.share('tune', () => tuning.differs, (v) => tuning.lend(v)); net?.watch((what) => { if (what === 'stop') { tuning.lend(this.shut ? {} : undefined); this.apply() } if (what === 'start') { this.close(); this.apply() } })
    const { lose } = g; g.lose = (o) => { if (!this.god || this.sure || g.demo) { lose(o); return } if (g.time - this.toldAt > 4) { this.toldAt = g.time; g.hud.toast(this.word('wouldlose'), { kind: 'warn' }) } }
    addEventListener('keydown', (e) => { if (e.code === 'F2' && !e.repeat && this.able) { e.preventDefault(); if (this.page) this.close(); else this.open() } if (!e.repeat && this.meter) this.pressed ||= e.timeStamp }, { capture: true }); document.addEventListener('visibilitychange', () => { this.shown = 0 }); addEventListener('pointerdown', (e) => { if (this.meter) this.pressed ||= e.timeStamp }, { capture: true, passive: true })
  }
  /** @internal */ sceneStart() {
    const { g } = this; tuning.scene++; tuning.when = WHEN.build; for (const d of tuning.dials.values()) d.read &= WHEN.load
    if (!this.same) this.marked = false; this.same = false; this.toldAt = -9; this.apply(); const mine = (e?: Entity) => !!e && g.players.some((p: Player) => !p.bot && p.entity === e)
    g.on('incoming', (e: Entity, i: { amount: number; from?: Entity }) => { if (this.god && mine(e)) i.amount = 0; else if (this.onehit && !mine(e) && mine(i.from) && i.amount > 0) i.amount = Math.max(i.amount, e.hp) })
    g.on('$tune', (_p: Player, all: Record<string, TuneValue>) => { tuning.lend({ ...tuning.differs, ...all }); for (const [k, v] of Object.entries(all)) g.emit('tune', k, v) })
  }
  /** @internal */ sceneReady() {
    const { g } = this; tuning.when = WHEN.play; if (this.auto) { this.rest(); this.play() }
    if (!this.told) { this.told = true; for (const k of tuning.unknown) report(new Error(`--tune ${k}: the game has no number called "${k}".\n  Fix: ${tuning.dials.size ? suggest(k, tuning.dials.keys()) || `There are: ${[...tuning.dials.keys()].join(', ')}.` : 'Write one: const T = tune({ run: 5.2 }), and read T.run where it is needed.'}`)) }
    if (this.reopen) { this.reopen = false; g.ui.later(0.4, () => this.open()) }
  }
  /** @internal */ sceneEnd() { const { g } = this, S = g.ui.shell; this.same = !(g.over || g.demo || S.leaving); this.page = undefined; this.hold = undefined; this.on.camera = false; this.land(true); this.wires?.removeFromParent() }
  /** @internal */ tick() {
    const { g } = this; if (this.god) for (const p of g.players) if (p.entity && !p.bot) p.entity.safe = Math.max(p.entity.safe, 0.05)
    // Numbers that are read once, while the files load, cannot be turned: say so where an agent hears it.
    if (g.tool.hold && g.clock.tick === 300) { const l = [...tuning.dials.values()].filter((d) => d.read === WHEN.load).map((d) => d.path); if (l.length) warn(`tune(): ${l.join(', ')} ${l.length > 1 ? 'are' : 'is'} read only while the files load, so turning ${l.length > 1 ? 'them' : 'it'} changes nothing.`, `Read T.${l[0]} where it is needed, inside play or a function, not into a constant.`) }
  }
  /** @internal */ frame(dt: number) {
    const { g } = this; if (this.flying) this.fly(Math.min(dt, 0.1)); if (this.shapes && !(this.n % 2)) this.lines(); this.count(); if (this.strip && (this.wait -= dt) <= 0) { this.wait = 0.25; this.write() }
    if (this.page && (g._leaving || g.over && !this.wasOver)) this.close(); this.wasOver = g.over
  }
  private wasOver = false
}
export const devPlugin: Plugin = {
  name: 'dev', order: 79,
  install(g) { g.dev = new Dev(g); g.dev.install() },
  sceneStart(g) { g.dev.sceneStart() }, sceneReady(g) { g.dev.sceneReady() }, sceneEnd(g) { g.dev.sceneEnd() },
  tick(g) { g.dev.tick() }, frame(g, dt) { g.dev.frame(dt) },
}
