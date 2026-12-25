// A battle that is played: whose hand does what, what is shown before it is done, the camera, taking back, saving, the end.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import type { Entity } from '../../core/entity'
import { check, fail, warn } from '../../core/errors'
import { clamp, damp, dampAngle } from '../../core/math'
import { esc } from '../../ui/ui'
import { screenRay } from '../../input/pointer'
import { cloneBattle, type Ability, type BattleData, type BattleEvent, type BattleRules, type BattleOrder, type BattleUnit } from './rules'
import { commander, danger, foeThinks } from './mind'
import { makeBattle, menuLevel, type BattleRulesOptions, type BattleStar } from './setup'
import { CELL, LEVEL, Stage } from './stage'
import { Figures, type Crew } from './figures'
import { BattleHud } from './hud'
import { tryOut, type Trial } from './trial'
import type { Palette } from './look'
import { num, percent, t as text } from '../../ui/lines'

export interface BattleOptions extends BattleRulesOptions {
  /** Shown at the start and in the aim. Default: the level's name. */
  name?: string
  /** What is said before it begins: lines, or [who, line]. */
  intro?: (string | [string, string])[]
  /** Hour and weather instead of the place's own: time: 'night', weather: 'rain'. */
  time?: any
  weather?: any
  /** What lies round the field: 'table' 'clouds' 'city' 'space' 'dark'. */
  edge?: Palette['edge']
  /** The third star. Default: won within a number of turns that suits the field. */
  star?: BattleStar
  /** Taking back, step by step within the turn. Default true. */
  undo?: boolean
  /** Goes on where it stopped when somebody comes back. Default true. */
  saves?: boolean
  /** Short close-ups for great moments. Default true. */
  closeups?: boolean
  /** The second player leads the foes, at the same machine or online. */
  versus?: boolean
  /** Another piece, or false for none. Default: one that suits the place. */
  music?: any
  /** Runs at the end instead of the panel. */
  onWin?: (r: BattleResult) => void
  onLose?: (r: BattleResult) => void
  /** Hears everything that happens: (event, battle). */
  onEvent?: (e: BattleEvent, b: Battle) => void
}
export interface BattleResult { won: boolean; /** 1 for winning, 1 if nobody fell, 1 for the extra aim. */ stars: number; turns: number; kills: number; falls: number; /** Names of heroes who fell. */ fallen: string[]; why: string }
type Say = { o?: BattleOrder; end?: 1; undo?: 1; speed?: number; skip?: 1 }

/** 85%, where it is not certain. */ const chance = (p: number) => p < 100 ? `${percent(p / 100)} ` : ''
const AIMS: Record<string, [string, (S: BattleData, r: BattleRules) => string]> = {
  beat: ['crossed_swords', () => text`Beat them *all*`], boss: ['crown', (S, r) => text`Bring down *${S.units.find((u) => r.def(u).boss)?.name ?? text`the leader` /* of the foes */}*`], reach: ['exit', () => text`Reach the *green squares*`], escort: ['people', (S, r) => text`Bring *${S.units.find((u) => r.def(u).guest)?.name ?? text`them` /* those who have to be brought to safety */}* to the green squares`], protect: ['shield', (S) => text.n(S.turns, { one: 'Keep the *beacon* whole for {count} turn', other: 'Keep the *beacon* whole for {count} turns' })], hold: ['flag', (S) => text`Hold the *yellow squares*: ${S.held} of ${S.turns}` /* turns */], last: ['hourglass', (S) => text.n(S.turns, { one: 'Hold out for *{count} turn*', other: 'Hold out for *{count} turns*' })], break: ['target', (S) => S.keep.length > 1 ? text`Break the *beacons*` : text`Break the *beacon*`],
}
const plain = (k: string) => k.replace(/\*/g, '')
const _d = new Vector3()

export class Battle {
  rules: BattleRules; readonly stage: Stage; readonly figures: Figures; readonly hud: BattleHud; /** Ends with the battle: const r = await battle.done. */ readonly done: Promise<BattleResult>; /** The people on the field: name → character. */
  over?: BattleResult; private finishDone!: (r: BattleResult) => void
  private sel?: BattleUnit; private ab = ''; private hover = -1; private armed = -1; private keys = false; private stick = 0; private sure = false; private showDanger = false; private past: BattleData[] = []; private queue: BattleEvent[][] = []; private playing = false; private sends = new Map<Player, (s: Say) => void>(); private waiting: Say[] = []; private stale = true; private plans: { S: BattleData; ev: BattleEvent[] } | null = null; private threat?: Float32Array; private watchCells = new Set<number>(); private hoverAb = ''; private menuOpen?: () => void; private started = false; private taught = 0; private said = -9; private id: string; private lastX = 0; private lastY = 0
  // the camera
  private yaw = 0; private yawTo = 0; private zoom = 1; private pan = new Vector3(); private spot = new Vector3(); private spotTo = new Vector3(); private near?: { a: Vector3; b: Vector3; until: number }; private nearK = 0; private dist = 30; private eye = new Vector3(); private pitch = 0.9; /** Set false to place the camera yourself. */ camera = true
  constructor(readonly g: Game, readonly o: BattleOptions) {
    const level = this.level = o.level ?? menuLevel(g); this.id = [g.sceneName, JSON.stringify(g.sceneParams ?? {}), o.name ?? '', o.seed ?? 1, level, (o.heroes ?? []).map((h) => (typeof h === 'string' ? h : h.name ?? h.like)).join()].join('|')
    const from = (g.session as any).$battleFrom, saved = o.saves !== false && !g.demo && !(g.net as any)?.session?.on && from !== g.sceneName && (g.save as any).$battle?.id === this.id ? (JSON.parse((g.save as any).$battle.S) as BattleData) : undefined; (g.session as any).$battleFrom = g.sceneName; g.onEnd(() => { if (g.sceneName === 'title') (g.session as any).$battleFrom = 'title' })
    this.rules = makeBattle({ ...o, level }, saved && !saved.over ? saved : undefined); const place = o.place ?? 'pass'; this.stage = new Stage(g, this.rules, { place, time: o.time, weather: o.weather, edge: o.edge })
    this.hud = new BattleHud(g, this.rules, { pick: (id) => this.pickUnit(id), ability: (id) => this.pickAbility(id), end: () => this.endTurn(), undo: () => this.say({ undo: 1 }), faster: () => this.faster(), danger: () => { this.showDanger = !this.showDanger; this.stale = true }, turn: () => this.turn(), hoverAbility: (id) => { this.hoverAb = id ?? ''; this.stale = true } })
    const crew: Crew = { pop: (id, t, k) => { const f = this.figures.of(id); if (f) this.hud.pop(_d.copy(f.e.pos).setY(f.e.pos.y + f.tall * 0.85), t, k) }, hp: (id, n) => this.hud.hp(id, n), look: (at) => { this.spotTo.copy(at) }, close: (a, b, s) => { if (o.closeups !== false && this.figures.speed < 3) this.near = { a: a.clone(), b: b.clone(), until: g.time + s } }, banner: (a, b, foe) => { if (this.figures.speed) this.hud.banner(a, b, foe) }, say: (id, k) => this.bark(id, k) }
    this.figures = new Figures(g, this.stage, this.rules, crew); this.figures.speed = (g.net as any)?.session?.on ? 1 : (g.save as any).$battleSpeed ?? 1; this.figures.sync(); this.done = new Promise((ok) => { this.finishDone = ok }); const first = this.rules.fighters()[0]; if (first) this.spot.copy(this.stage.at(first.i)); this.spotTo.copy(this.spot)
    if (o.music !== false) try { (g as any).music?.(o.music ?? this.stage.P.music) } catch { /* no music in this build */ } try { (g as any).ambience?.(this.stage.P.ambience) } catch { /* not packed */ }
    if (!g.demo && !(['pointer', 'confirm'] as const).every((a) => (g.config.controls as any)?.[a])) warn('g.battle() needs controls for pointing.', 'Write game({ controls: battleControls(), … }) with import { game, battleControls } from \'geco\'.')
    for (const a of ['confirm', 'cancel', 'next', 'undo', 'speed', 'endturn', 'skill', 'turnview', 'danger']) if (g.inputs.index.has(a)) g.inputs.button(a, { show: false })
    g.update((dt) => { this.figures.tick(dt); this.stage.tick(dt, this.eye, this.spot, this.watchCells); this.tick(dt) }); g.frame((dt) => this.frame(dt)); g.onEnd(() => { this.menuOpen?.(); this.sends.clear() }); for (const p of g.players) if (!p.bot) void this.listen(p)
    if (g.demo) { this.started = true; this.hud.el.style.display = 'none' } else void this.open(!!saved && !saved.over)
  }
  /** Everybody on one side who still stands. */
  team(side: 'hero' | 'foe' = 'hero') { return this.rules.team(side) }
  /** The character of a fighter, by its name, kind or number: battle.who('Bram'). */
  who(name: string | number): Entity | undefined { const u = this.rules.S.units.find((x) => x.id === name || x.name === name || x.k === name); return u && this.figures.of(u.id)?.e }
  private async open(again: boolean) {
    const g = this.g, o = this.o; if (again) g.hud.toast(text`Going on where you stopped`, { icon: 'check', kind: 'good' }); else {
      const boss = this.rules.S.units.find((u) => this.rules.def(u).boss), at = boss ?? this.rules.team('foe')[0]; if (at) this.spotTo.copy(this.stage.at(at.i)); this.hud.el.classList.add('ui-off'); const name = o.name ?? this.title(); if (name) this.hud.banner(name, plain(this.aim()[1])); await g.wait(name ? 1.1 : 0.4); if (boss && at) { this.near = { a: this.stage.at(at.i), b: this.stage.at(at.i), until: g.time + 1.3 }; this.figures.move(this.figures.of(boss.id)!, 'roar'); g.sfx('roar', { at: this.stage.at(at.i) }); this.hud.banner(boss.name, this.rules.def(boss).title === boss.name ? '' : this.rules.def(boss).title, true); await g.wait(1.4) }
      for (const l of o.intro ?? []) { const [who, text] = Array.isArray(l) ? l : ['', l], e = who ? this.who(who) : undefined; if (e) this.spotTo.copy(e.pos); await (g as any).say(e ?? who, text) } this.hud.el.classList.remove('ui-off')
    }
    this.started = true; this.save(); const f = this.mine()[0]; if (f) this.pickUnit(f.id, true); this.stale = true
  }
  private title() { const l = (this.g.config.menu as any)?.levels, n = this.g.sceneParams?.level; if (Array.isArray(l) && n) { const x = l[n - 1]; return typeof x === 'string' ? x : x?.label } return '' }
  aim(): [string, string] { const S = this.rules.S, [i, f] = AIMS[S.aim]; return [i, f(S, this.rules)] }

  // ---- orders: a hand on one screen, the rules on every screen
  private async listen(p: Player) { const g = this.g, scene = this; while (!this.over) { const s = await g.net.choose<Say>(p, (done) => { scene.sends.set(p, done); return () => { scene.sends.delete(p) } }); if (!s) { await g.wait(0.1); continue } if (this.over) return; this.hear(s, p) } }
  private say(s: Say, p = this.hand) { const f = this.sends.get(p); if (f) { this.sends.delete(p); f(s) } else if (this.waiting.length < 3) this.waiting.push(s) }
  private hear(s: Say, p?: Player) {
    if (s.speed !== undefined) { this.figures.speed = s.speed; this.stale = true; return } if (s.skip) { this.figures.skip(); return } if (p && this.o.versus && (this.rules.S.side === 'foe' ? 1 : 0) !== Math.min(1, p.index)) return
    if (s.undo) this.takeBack(); else if (s.end) this.finishTurn(); else if (s.o) this.order(s.o)
  }
  /** Gives an order by code: battle.order({ id, to, use, at }). Squares are counted row by row from the far left. False if the rules forbid it. */
  order(o: BattleOrder): boolean {
    const r = this.rules, was = cloneBattle(r.S); if (this.over || r.S.over) return false; this.hud.hold(); r.ev = []; const ev = r.act(o); if (!ev) { this.stale = true; return false } if (ev.length) this.past.push(was); this.after(ev); return true
  }
  /** Ends the turn: the foes act. */
  finishTurn() {
    const r = this.rules; if (this.over || r.S.over) return; this.hud.hold(); r.ev = []; this.past = []; this.sure = false; this.sel = undefined; this.ab = ''
    if (this.o.versus && this.g.players.filter((p) => !p.bot).length > 1) { if (r.S.side === 'hero') { r.pass(); for (const u of r.order()) if (r.live(u) && r.can(u) && !r.S.over) r.landing(u) } else r.close(); this.after(r.ev.slice()); return } this.after(r.finish(foeThinks))
  }
  private takeBack() { const s = this.past.pop(); if (!s || this.playing) { this.g.sfx?.('ui_error'); return } this.rules.S = s; this.renew(); this.figures.sync(this.rules); this.stage.sync(this.rules); this.hud.settle(); this.sel = this.sel && this.rules.unit(this.sel.id); this.ab = ''; this.sure = false; this.g.sfx('whoosh', { pitch: 0.7, volume: 0.5 }); this.save(); this.changed() }
  /** The rules keep what they have worked out about lines of sight; after going back it is worked out anew. */
  private renew() { this.rules = this.rules.fresh_(); this.hud.r = this.rules; this.figures.r = this.rules; this.stage.r = this.rules }
  private after(ev: BattleEvent[]) { this.save(); for (const e of ev) this.o.onEvent?.(e, this); this.changed(); this.queue.push(ev); if (!this.playing) void this.playback() }
  private async playback() {
    this.playing = true; this.stale = true; this.hint(null); while (this.queue.length) { const ev = this.queue.shift()!; await this.figures.play(ev) } this.figures.sync(this.rules); this.stage.sync(this.rules); this.hud.settle(); this.playing = false; this.stale = true
    if (this.rules.S.over && !this.over) { await this.end(); return } const S = this.rules.S, l = this.mine(); if (!l.some((u) => u === this.sel) || (this.sel && !this.sel.act && !this.ab)) { const n = l.find((u) => this.able(u)); if (this.sel && this.able(this.sel) && this.sel.act) { /* goes on with the same one */ } else if (n) this.pickUnit(n.id, true) } void S
  }
  private changed() { this.plans = null; this.threat = undefined; this.stale = true; this.armed = -1 }
  private save() { const g = this.g; if (this.o.saves === false || g.demo || (g.net as any)?.session?.on) return; if (this.rules.S.over) { if ((g.save as any).$battle?.id === this.id) delete (g.save as any).$battle } else (g.save as any).$battle = { id: this.id, S: JSON.stringify(this.rules.S) } }
  private async end() {
    const S = this.rules.S, g = this.g, won = S.over === 'won', fallen = S.units.filter((u) => u.down).map((u) => u.name), r: BattleResult = { won, stars: won ? 1 + (fallen.length ? 0 : 1) + (this.starred() ? 1 : 0) : 0, turns: S.turn, kills: S.kills, falls: S.falls, fallen, why: S.why }; this.over = r; this.hud.el.classList.add('ui-off'); this.hud.card(null); this.stage.clear(); this.save(); this.finishDone(r); if (g.challenge) { (won ? g.win : g.lose)(); return }
    if (won) { this.figures.cheer(); const f = this.rules.fighters()[0]; if (f) { this.spotTo.copy(this.stage.at(f.i)); this.near = { a: this.stage.at(f.i), b: this.stage.at(f.i), until: g.time + 9 } } this.hud.banner(text`Victory`); (g as any).music?.stinger?.('win'); if (f) g.fx('confetti', this.stage.at(f.i, 2)); await g.wait(2) } else { this.hud.banner(text`Defeat`, S.why, true); await g.wait(1.4) }
    if (won ? this.o.onWin : this.o.onLose) { (won ? this.o.onWin : this.o.onLose)!(r); return }
    if (won) g.win({ text: S.why, stars: r.stars, stats: { [text`Turns` /* how many a battle took */]: S.turn, [text`Foes beaten`]: S.kills, ...(S.falls ? { [text`Over the edge` /* foes that fell */]: S.falls } : {}) } } as any); else g.lose({ text: S.why, tip: { protect: text`Stand between them and the beacon.`, escort: text`Send somebody ahead to draw their eyes.`, hold: text`Who stands on a yellow square at the end of the turn counts.` }[S.aim as string] } as any)
  }
  /** What the third star asks for. */
  star(): [string, (S: BattleData) => boolean] {
    const s = this.o.star, S = this.rules.S; if (s?.falls) return [text`Throw ${s.falls} of them off an edge`, (x) => x.falls >= s.falls!]; if (s?.unhurt) return [text`Lose no heart` /* hearts are health */, (x) => !x.hurt]; if (s?.breaks) return [text.n(s.breaks, { one: 'Break {count} thing', other: 'Break {count} things' }), (x) => x.broke >= s.breaks!]
    const n = s?.turns ?? (S.aim === 'last' || S.aim === 'protect' ? 0 : Math.max(5, Math.round(3 + (S.units.filter((u) => u.side === 'foe').length + S.waves.reduce((a, w) => a + w.foes.length, 0)) * 0.55 + S.rows * 0.15 + (S.units.some((u) => this.rules.def(u).boss) ? 3 : 0)))); if (!n) return [text`Lose no more than 6 hearts`, (x) => x.hurt <= 6]; return [text.n(n, { one: 'Win within *{count} turn*', other: 'Win within *{count} turns*' }), (x) => x.turn <= n]
  }
  private starred() { const S = this.rules.S; return !S.leaks && this.star()[1](S) }

  // ---- whose hand
  private get hand(): Player { const g = this.g, side = this.o.versus && this.rules.S.side === 'foe' ? 1 : 0; const l = g.players.filter((p) => p.local && !p.bot); return (this.o.versus ? l.find((p) => Math.min(1, p.index) === side) : l.find((p) => p.input.pointer.active || Math.abs(p.input.move.x) + Math.abs(p.input.move.y) > 0.3)) ?? l[0] ?? g.player }
  private mine() { return this.rules.team(this.o.versus ? this.rules.S.side : 'hero') }
  private able(u: BattleUnit) { return this.rules.can(u) && ((u.act > 0 && this.rules.list(u).some((a) => !this.rules.blocked(u, a))) || (u.left > 0 && !u.st.root)) }
  private pickUnit(id: number, quiet = false) { const u = this.rules.unit(id); if (!u || !this.rules.live(u)) return; if (this.sel !== u && !quiet) this.g.sfx?.('ui_ok', { volume: 0.5 }); this.sel = u; this.ab = ''; this.armed = -1; this.sure = false; this.keys = quiet ? this.keys : false; this.spotTo.copy(this.stage.at(u.i)); this.pan.set(0, 0, 0); this.stale = true; if (this.keys) this.hover = u.i }
  private pickAbility(id: string) {
    const u = this.sel, r = this.rules; if (!u || this.playing) return; const ab = r.abilities[id], no = r.blocked(u, ab); if (no) { this.g.sfx?.('ui_error'); this.hud.hint(no); this.hinted = this.g.time + 1.6; this.hoverAb = id; this.stale = true; return }
    if (this.ab === id) { if (ab.at === 'self' || (ab.shape === 'around' && !ab.leap)) { this.say({ o: { id: u.id, use: id, at: u.i } }); this.ab = '' } else this.ab = ''; this.stale = true; return } this.ab = id; this.armed = -1; this.sure = false; this.stale = true; const l = r.aims(u, ab); if (this.keys && l.length) this.hover = l[0]; if (!l.length) this.hud.hint(text`Nobody within reach`), this.hinted = this.g.time + 1.8
  }
  private hinted = -9
  private hint(t: string | null) { if (this.g.time > this.hinted) this.hud.hint(t) }
  private endTurn() { if (this.playing || this.over) return; const left = this.mine().filter((u) => u.act > 0 && this.able(u)).length; if (left && !this.sure) { this.sure = true; this.stale = true; this.g.sfx?.('ui_move'); return } this.say({ end: 1 }) }
  private faster() { const v = this.figures.speed >= 4 ? 1 : this.figures.speed * 2; (this.g.save as any).$battleSpeed = v; this.say({ speed: v }); if (!(this.g.net as any)?.session?.on) this.figures.speed = v; this.stale = true }
  private turn() { this.yawTo += Math.PI / 2; this.stale = true }
  private next(d = 1) { const l = this.mine().filter((u) => this.able(u)); if (!l.length) return; const i = this.sel ? l.indexOf(this.sel) : -1; this.pickUnit(l[(i + d + l.length) % l.length].id); this.hover = this.sel!.i }
  /** What pressing a square would do. */
  private intent(i: number): BattleOrder | null {
    const u = this.sel, r = this.rules; if (!u || i < 0 || !r.can(u) || u.side !== r.S.side) return null
    if (this.ab) { const ab = r.abilities[this.ab]; if (r.blocked(u, ab)) return null; const at = this.aimFor(u, ab, i); return at < 0 ? null : { id: u.id, use: ab.id, at } }
    const v = r.on(i), ab = r.basic(u); if ((v && v.side !== u.side) || (!v && r.S.obj[i] && r.S.keep.includes(i) && r.S.aim === 'break')) { if (!ab || r.blocked(u, ab)) return null; if (r.aimable(u, ab, i)) return { id: u.id, use: ab.id, at: i }; const c = this.standFor(u, ab, i); return c < 0 ? null : { id: u.id, to: c, use: ab.id, at: i } }
    return !v && this.canGo(u).includes(i) ? { id: u.id, to: i } : null
  }
  private ways?: { u: BattleUnit; cells: number[]; key: string }
  private canGo(u: BattleUnit) { const key = `${u.id}/${u.i}/${u.left}/${this.rules.S.turn}/${this.past.length}/${this.queue.length}`; if (this.ways?.key !== key) this.ways = { u, key, cells: this.rules.reach(u).cells }; return this.ways.cells }
  private aimFor(u: BattleUnit, ab: Ability, i: number): number { const r = this.rules, l = r.aims(u, ab); if (l.includes(i)) return i; if (ab.shape === 'one' || ab.shape === 'chain') return -1; let best = -1, bs = 9; for (const a of l) if (r.area(u, ab, a).includes(i)) { const d = r.dist(a, i); if (d < bs) { bs = d; best = a } } return best >= 0 ? best : ab.at === 'self' && i === u.i ? u.i : -1 }
  /** The best square to strike from: sure to hit, sheltered, near. */
  private standFor(u: BattleUnit, ab: Ability, at: number): number { const r = this.rules, v = r.on(at), D = (this.threat ??= danger(r, u.side)); let best = -1, top = -1e9; for (const c of this.canGo(u)) if (r.aimable(u, ab, at, c)) { const q = v ? r.odds(u, v, ab, c) : { p: 100, n: 1 }, s = q.p * q.n * 0.03 - D[c] * 0.25 - r.dist(u.i, c) * 0.08 - (r.S.fire[c] ? 9 : 0) - (r.marked(c) ? 6 : 0); if (s > top) { top = s; best = c } } return best }

  private tick(dt: number) {
    const g = this.g; if (g.demo || this.over || !this.started) return; const p = this.hand, i = p.input, P = i.pointer; if (this.waiting.length && this.sends.has(p)) this.say(this.waiting.shift()!, p)
    const has = (a: string) => g.inputs.index.has(a) && i.pressed(a); if (has('speed')) this.faster(); if (has('turnview')) this.turn(); if (has('danger')) { this.showDanger = !this.showDanger; this.stale = true }
    if (P.zoom) this.zoom = clamp(this.zoom * Math.exp(-P.zoom * 0.12), 0.45, 1.5); if (P.turn) this.yawTo += P.turn; if (P.down && (Math.abs(P.dragX) > 0 || Math.abs(P.dragY) > 0)) { const k = 2 * this.dist * Math.tan(0.31), a = g.render.width / g.render.height, x = P.dragX * k * a, z = P.dragY * k / Math.sin(this.pitch), c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.pan.x += x * c + z * s; this.pan.z += -x * s + z * c; this.pan.clampLength(0, 16) }
    if (this.playing) { if (P.tap || has('confirm') || has('cancel')) this.say({ skip: 1 }, p); return }
    if (this.o.versus && g.players.some((x) => !x.local) && Math.min(1, p.index) !== (this.rules.S.side === 'foe' ? 1 : 0)) return
    if (has('next')) this.next(); if (has('undo')) this.say({ undo: 1 }, p); if (has('endturn')) this.endTurn(); if (has('skill') && this.sel) { const l = this.rules.list(this.sel).filter((a) => !this.rules.blocked(this.sel!, a)), n = l.findIndex((a) => a.id === this.ab); const a = l[n + 1]; if (a) this.pickAbility(a.id); else { this.ab = ''; this.stale = true } } for (let n = 1; n < 7; n++) if (has(`use${n}`) && this.sel) { const a = this.rules.list(this.sel)[n - 1]; if (a) this.pickAbility(a.id) }
    if (has('cancel')) { if (this.ab) this.ab = ''; else if (this.sure) this.sure = false; else if (this.sel) this.sel = undefined; this.armed = -1; this.stale = true }
    // the square under the pointer; sticks and arrows step from square to square
    const moved = Math.abs(P.x - this.lastX) + Math.abs(P.y - this.lastY) > 0.002; this.lastX = P.x; this.lastY = P.y; if (P.active && (P.tap || (moved && !P.down))) { this.keys = false; const h = this.under(P.x, P.y, p); if (h !== this.hover && !(i.pointer.tap && g.ui.touch)) { this.hover = h; this.stale = true } if (P.tap) this.press(h, g.ui.nav.hand === 'touch') }
    const m = i.move, l = Math.hypot(m.x, m.y); this.stick -= dt; if (l > 0.5 && this.stick <= 0) { this.keys = true; this.step(m.x, m.y); this.stick = this.stick < -0.2 ? 0.28 : 0.13 } else if (l < 0.3) this.stick = 0
    if (has('confirm') && (this.keys || !P.active || !g.ui.touch)) this.press(this.hover, false)
  }
  private step(x: number, y: number) { const r = this.rules, c = Math.cos(this.yaw), s = Math.sin(this.yaw), wx = -x * c + y * s, wz = x * s + y * c, at = this.hover >= 0 ? this.hover : this.sel?.i ?? r.S.starts[0]; let best = -1, top = 0.35; for (let j = 0; j < r.S.h.length; j++) if (r.dist(at, j) < 1.5 && j !== at) { const dx = this.stage.x(j) - this.stage.x(at), dz = this.stage.z(j) - this.stage.z(at), k = (dx * wx + dz * wz) / Math.hypot(dx, dz) / Math.hypot(x, y); if (k > top) { top = k; best = j } } if (best >= 0) { this.hover = best; this.spotTo.copy(this.stage.at(best)); this.stale = true; this.g.sfx?.('ui_move', { volume: 0.2 }) } }
  /** Somebody under the pointer, or the square there. */
  private under(x: number, y: number, p: Player): number {
    const g = this.g, w = g.render.width, h = g.render.height, px = x * w, py = y * h; let best = -1, bd = 1; for (const f of this.figures.all.values()) { if (f.gone || f.u.down) continue; const a = g.render.toScreen(_d.copy(f.e.pos)), top = g.render.toScreen(_d.copy(f.e.pos).setY(f.e.pos.y + f.tall)), H = Math.max(18, a.y - top.y), d = Math.max(Math.abs(px - a.x) / (H * 0.36), Math.abs(py - (a.y + top.y) / 2) / (H * 0.56)); if (d < bd) { bd = d; best = f.u.i } }
    if (best >= 0) return best; const ray = screenRay(p.camera, x, y); return this.stage.pick(ray.origin, ray.direction)
  }
  private press(i: number, finger: boolean) {
    const r = this.rules, u = this.sel, g = this.g; if (i < 0) { this.armed = -1; if (finger) { this.hover = -1; this.stale = true } return } const v = r.on(i)
    if (!this.ab && v && v.side === r.S.side && v !== u) { this.pickUnit(v.id); this.hover = i; return } if (u && v === u && !this.ab && this.keys && g.ui.nav.hand === 'gamepad') { this.openBar(); return }
    const o = this.intent(i); if (finger && this.armed !== i) { this.hover = i; this.armed = i; this.stale = true; g.sfx?.('ui_move', { volume: 0.4 }); return }
    if (!o) { if (this.ab) { const no = u && r.aims(u, r.abilities[this.ab]).length ? text`Out of reach` : text`Nobody within reach`; g.sfx?.('ui_error'); this.hud.hint(no); this.hinted = g.time + 1.2; this.ab = ''; this.stale = true } else if (v && v.side !== r.S.side && u) { const b = r.basic(u); this.hud.hint((b && r.blocked(u, b)) || text`Too far away this turn`); this.hinted = g.time + 1.4; g.sfx?.('ui_error') } return }
    g.sfx?.('ui_ok', { volume: 0.6 }); this.armed = -1; this.sure = false; if (o.use && !r.abilities[o.use].free) this.ab = ''; else if (o.use) this.ab = ''; this.say({ o })
  }
  /** With a controller: the buttons at the foot become a menu. */
  private openBar() { const ui = this.g.ui, l = this.hud.buttons(); if (!l.length || this.menuOpen) return; for (const b of l) { b.dataset.f = ''; b.addEventListener('pick', () => { close(); b.click() }, { once: true }) } const layer = ui.nav.open({ el: this.hud.el, at: null, light: true, back: () => close() } as any, l[0]), close = () => { if (!this.menuOpen) return; this.menuOpen = undefined; ui.nav.close(layer); for (const b of l) { delete b.dataset.f; b.classList.remove('ui-on') } this.stale = true }; this.menuOpen = close }

  // ---- what is shown before anything is done
  /** What the foes will do if the turn ended now. */
  forecast(): BattleEvent[] { if (!this.plans) { const c = this.rules.copy(true); c.finish(foeThinks); this.plans = { S: c.S, ev: c.ev } } return this.plans.ev }
  private refresh() {
    this.stale = false; const r = this.rules, S = r.S, st = this.stage, hud = this.hud, u = this.sel, busy = this.playing || !this.started, foes = S.side === 'foe', P = st.P; hud.fore.clear(); this.watchCells = new Set(S.units.filter((x) => r.live(x)).map((x) => x.i)); if (this.hover >= 0) this.watchCells.add(this.hover)
    const mine = S.units.filter((x) => x.side === (this.o.versus ? S.side : 'hero') && !x.dead && !x.gone && (!x.owner || r.live(x))), able = mine.filter((x) => r.live(x) && x.act > 0 && this.able(x)).length, star = this.star(), wind = S.wind >= 0 ? `<span class="ui-bt-wind" style="transform:rotate(${(S.wind / r.dirs * 360 + (this.yawTo * 180) / Math.PI).toFixed(0)}deg)">${hud.icon('arrow_up')}</span> ${esc(text`Wind` /* behind an arrow */)}` : ''
    hud.set({ squad: mine, sel: u, abs: u && r.live(u) ? r.list(u).map((ab) => ({ ab, no: r.blocked(u, ab), cd: u.cd[ab.id] ?? 0 })) : [], on: this.ab, left: able, undo: this.past.length > 0 && this.o.undo !== false, speed: this.figures.speed, busy, danger: this.showDanger, sure: this.sure, aim: this.aim(), notes: [`${hud.icon('hourglass')}${esc(S.aim === 'last' || S.aim === 'protect' ? text`Turn ${S.turn} of ${S.turns}` : text`Turn ${S.turn}`)}${wind ? ` · ${wind}` : ''}`], stars: [[!S.fallen, text`Nobody falls` /* an extra aim of a battle */], [star[1](S) && !S.leaks, star[0]]] })
    // the foes' plans
    hud.plans.clear(); st.clear('foepath', 'foehit', 'reach', 'area', 'path', 'aims', 'land', 'cursor', 'kindle', 'danger', 'foereach')
    if (S.aim === 'reach' || S.aim === 'escort') st.region('exit', S.exits, { color: '#3fdc84', fill: 0.36, pulse: true, lift: 1 }); if (S.aim === 'hold') st.region('hold', S.holds, { color: '#ffc93a', fill: 0.35, lift: 1 }); if (!busy) st.region('warn', S.marks.flatMap((m) => m.cells), { color: '#ff3a2a', fill: 0.34, stripes: true, pulse: true, lift: 3 }); if (busy) { hud.card(null); return }
    if (!foes) { const ev = this.forecast(), order = r.order().filter((x) => r.live(x)); order.forEach((f, n) => { const at = ev.findIndex((e) => e.t === 'use' && e.id === f.id && !e.answer), mk = ev.find((e) => e.t === 'mark' && e.id === f.id), w = ev.find((e) => e.t === 'walk' && e.id === f.id); let sum = 0; if (at >= 0) for (let k = at + 1; k < ev.length && ev[k].t !== 'use' && ev[k].t !== 'turn' && ev[k].t !== 'walk'; k++) if (ev[k].t === 'hit' && r.unit(ev[k].id!)?.side === 'hero') sum += ev[k].n; const ab = at >= 0 ? r.abilities[ev[at].ab] : mk ? r.abilities[mk.ab] : undefined; hud.plans.set(f.id, { icon: ab?.icon ?? (!r.can(f) ? 'sleep' : w ? 'boot' : 'hourglass'), n: sum, calm: !ab, order: n + 1 }) }) }
    st.region('kindle', r.kindling(), { color: '#ff9a2e', fill: 0.28, stripes: true, lift: 2, line: 0.4 }); if (this.showDanger) { const D = (this.threat ??= danger(r, 'hero')), l: number[] = []; D.forEach((n, i) => { if (n > 0 && !S.obj[i] && !r.gap(i)) l.push(i) }); st.region('danger', l, { color: P.mark.foe, fill: 0.3, stripes: true, lift: 1 }) }
    const h = this.hover, over = h >= 0 ? r.on(h) : undefined, ab = u && this.ab ? r.abilities[this.ab] : undefined; let card: string | null = null
    if (u && r.live(u)) { if (ab) { const reach: number[] = []; for (let i = 0; i < S.h.length; i++) if (i !== u.i && r.within(u.i, i, ab.max) && !(ab.min > 1 && r.within(u.i, i, ab.min - 1)) && !r.gap(i) && (ab.over || ab.max < 2 || r.sight(u.i, i))) reach.push(i); const aims = r.aims(u, ab), wide = ab.shape === 'line' || ab.shape === 'cone'; st.region('reach', wide ? aims.flatMap((a) => r.area(u, ab, a)) : ab.at === 'self' ? r.area(u, ab, u.i) : reach, { color: '#ffb52e', fill: 0.16, line: 0.7, lift: 2 }); if (!wide && ab.at !== 'free' && ab.at !== 'self' && ab.shape !== 'blast') st.region('aims', aims, { color: ab.heal || ab.shield || ab.at === 'friend' ? '#4fe08a' : P.mark.foe, fill: 0.36, lift: 3, inset: 0.12 }); card = hud.abilityCard(ab, r.blocked(u, ab)) } else if (r.can(u) && u.left > 0) st.region('reach', this.canGo(u), { color: P.mark.move, fill: 0.26, line: 0.95, lift: 2 }); if (!ab && u.act > 0) { const b = r.basic(u), stand = [u.i, ...this.canGo(u)]; if (b && !r.blocked(u, b)) st.region('aims', r.team(u.side === 'hero' ? 'foe' : 'hero').filter((v) => stand.some((c) => r.aimable(u, b, v.i, c))).map((v) => v.i), { color: P.mark.foe, fill: 0.45, lift: 3, inset: 0.12 }) } }
    if (this.hoverAb && u && r.abilities[this.hoverAb]) card = hud.abilityCard(r.abilities[this.hoverAb], r.blocked(u, r.abilities[this.hoverAb]))
    else if (h >= 0) {
      const o = this.intent(h); st.region('cursor', [h], { color: '#ffffff', fill: 0.06, lift: 7, inset: 0.05 }); if (o && u) card = this.foresee(u, o, h) ?? card; else if (over) { card = hud.unitCard(over); if (over.side === 'foe' && !foes) this.showPlan(over) } else if (!ab) card = hud.cellCard(h) ?? (u ? null : null)
      if (over && over.side !== S.side && o) this.showPlan(over, true)
    } else if (ab && u && ab.at === 'self') this.foresee(u, { id: u.id, use: ab.id, at: u.i }, u.i)
    if (this.sure) card = null; hud.card(card); const touch = this.g.ui.nav.hand === 'touch'; this.hint(this.armed >= 0 && touch && this.intent(this.armed) ? text`*Tap again* to do it` : ab && ab.at === 'self' ? text`Press *${ab.label}* again to use it` : ab && !card ? text`Choose a target` : this.teach())
  }
  private teach(): string | null { const S = this.rules.S, t = this.g.ui.nav.hand === 'touch', k = (this.g.save as any).$battleTaught ?? 0; if (k > 2 || S.side === 'foe') return null; const u = S.units.some((x) => x.side === 'hero' && x.left < this.rules.speed(x)), acted = S.units.some((x) => x.side === 'hero' && !x.act); if (k === 0 && u) (this.g.save as any).$battleTaught = 1; else if (k === 1 && acted) (this.g.save as any).$battleTaught = 2; else if (k === 2 && S.turn > 1) (this.g.save as any).$battleTaught = 3; return k === 0 ? (t ? text`Tap a *blue square* to look, tap it *again* to walk there` : text`Everybody may *walk* and *act* once a turn. Choose a blue square`) : k === 1 ? (t ? text`Tap a *foe* to see your chance, *again* to strike` : text`Point at a *foe* to see your chance, then strike`) : text`The red signs say *what each foe will do*, and in which order` }
  /** Draws what a foe is about to do. */
  private showPlan(f: BattleUnit, faint = false) { const ev = this.forecast(), st = this.stage, w = ev.find((e) => e.t === 'walk' && e.id === f.id), us = ev.find((e) => (e.t === 'use' || e.t === 'mark') && e.id === f.id && !e.answer); if (faint) return; if (w) st.region('foepath', w.path, { color: '#ff8a7a', fill: 0.85, line: 0, inset: 0.56, lift: 5 }); if (us) st.region('foehit', us.cells, { color: '#ff4636', fill: 0.34, stripes: true, lift: 4 }); const R = this.rules.flood(f, f.i, this.rules.speed(f)), l: number[] = []; for (let i = 0; i < R.cost.length; i++) if (R.cost[i] < 1e8) l.push(i); st.region('foereach', l, { color: '#ff7a6a', fill: 0.08, line: 0.55, lift: 1 }) }
  /** Tries an order on a copy and shows what comes of it. */
  private foresee(u: BattleUnit, o: BattleOrder, h: number): string | null {
    const r = this.rules, st = this.stage, hud = this.hud, S = r.S, c = r.copy(true), ab = o.use ? r.abilities[o.use] : undefined, l: string[] = []; if (o.to !== undefined) { const f = r.flood(u, u.i, u.left), w = r.way(f.prev, o.to); st.region('path', w.slice(1), { color: '#ffffff', fill: 0.92, line: 0, inset: 0.6, lift: 6 }); st.region('land', [o.to], { color: '#ffffff', fill: 0.22, lift: 5 }) }
    if (ab) { const from = o.to ?? u.i; st.region('area', r.area(u, ab, o.at ?? u.i, from), { color: ab.heal || ab.shield ? '#4fe08a' : '#ff7a2e', fill: 0.36, lift: 4 }) } const ev = c.act(o); if (!ev) return null; let mine = 0, p0 = 100; const sum = new Map<number, { p: number; n: number }>(); let back = false
    for (const e of ev) { if (e.t === 'use') back = !!e.answer || !!e.watch; if (e.t === 'hit') { if (e.id === u.id) { mine += e.n; p0 = Math.min(p0, e.p ?? 100); if (back || e.kind === 'fire') l.push(`<li style="--c:#d63c2c">${hud.icon(e.kind === 'fire' ? 'fire' : 'crossed_swords')}<span>${this.g.ui.rich(e.kind === 'fire' ? text`Fire` : ev.some((x) => x.t === 'use' && x.watch && x.id === e.by) ? text`*${r.unit(e.by)?.name ?? ''}* watches` /* a foe who lies in wait and will shoot */ : text`*${r.unit(e.by)?.name ?? ''}* strikes back`)}: ${chance(e.p)}−${num(e.n)}</span></li>`) } else { const s = sum.get(e.id!) ?? { p: 100, n: 0 }; s.n += e.n + (e.block ?? 0); s.p = Math.min(s.p, e.p ?? 100); sum.set(e.id!, s) } } if (e.t === 'heal' && e.n) hud.fore.set(e.id!, { p: 100, n: e.n, good: true }); if (e.t === 'shield') hud.fore.set(e.id!, { p: 100, n: 0, good: true, text: text`Shield ${e.n}` }); if (e.t === 'thing' && e.gone && !e.sunk) l.push(`<li>${hud.icon('hammer')}<span>${esc(({ tree: text`The tree comes down`, barrel: text`The barrel goes off`, snow: text`The snow comes down`, pillar: text`The pillar comes down` } as any)[e.k] ?? text`Breaks it` /* a blow, and a thing on the battlefield */)}</span></li>`); if (e.t === 'push' && !l.some((x) => x.includes('data-push'))) l.push(''); if (e.t === 'fall') l.push(`<li data-push style="--c:#d63c2c">${hud.icon('skull')}<span>${this.g.ui.rich(e.drop ? text`*${r.unit(e.id!)?.name ?? ''}* falls down` : e.water ? text`*${r.unit(e.id!)?.name ?? ''}* goes into the deep` /* into deep water */ : text`*${r.unit(e.id!)?.name ?? ''}* goes over the edge`)}</span></li>`) }
    for (const [id, s] of sum) { const v = c.unit(id); hud.fore.set(id, { p: s.p, n: s.n, dies: !!(v.dead || v.down) }) } for (const v of c.S.units) { const w = S.units.find((x) => x.id === v.id); if (w && w.i !== v.i && v.id !== u.id && c.live(v)) st.region('land', [v.i, ...(o.to !== undefined ? [o.to] : [])], { color: '#ffffff', fill: 0.22, lift: 5 }); if (w && !sum.has(v.id) && v.dead && !w.dead) hud.fore.set(v.id, { p: 100, n: 0, dies: true, text: '☠' }) } if (mine) hud.fore.set(u.id, { p: p0, n: mine, dies: !!c.unit(u.id).down })
    if (!ab) { const wait = c.S.over ? [] : (c.ev = [], c.finish(foeThinks), c.ev), hits: string[] = []; for (const [n, e] of wait.entries()) if (e.t === 'hit' && e.id === u.id && e.by) { const real = r.unit(e.by); let k = n; while (k >= 0 && !(wait[k].t === 'use' && wait[k].id === e.by)) k--; hits.push(`<li style="--c:#d63c2c">${hud.icon(r.def(real).icon ?? 'sword')}<span><b>${esc(real.name)}</b> ${chance(e.p)}−${num(e.n)}</span></li>`) } const cov = S.obj.length && r.beside(o.to!).reduce((m, j) => Math.max(m, S.obj[j] ? r.thing(j)!.cover : 0), 0); return `<h4>${hud.icon('boot')}<span>${esc(text`Go there`)}</span></h4><p class="ui-fine">${esc([cov ? cov > 1 ? text`Full cover.` : text`Half cover.` : '', S.tile[o.to!] === 'g' ? text`Tall grass.` : '', hits.length ? text`Then next turn:` /* below it stands who strikes */ : text`Nobody will strike you here next turn.`].filter(Boolean).join(' '))}</p><ul>${hits.join('')}${l.join('')}</ul>` }
    const v = r.on(h), q = v && v !== u && ab.damage ? r.odds(u, v, ab, o.to ?? u.i) : null; return `<h4>${hud.icon(ab.icon!)}<span>${esc(ab.label)}</span><small>${v ? esc(v.name) : ''}</small></h4>${q ? `<div class="ui-bt-odds">${q.p < 100 ? `<span>${percent(q.p / 100)}</span>` : ''}<i>−${num(q.n)}</i>${sum.get(v!.id) && (c.unit(v!.id).dead || c.unit(v!.id).down) ? `<small>${esc(text`beats it` /* a blow that fells this foe */)}</small>` : ''}</div><div class="ui-bt-why">${q.parts.map(([t, n]) => `<span class="${n < 0 ? 'ui-m' : 'ui-p'}">${esc(t)} ${n > 0 ? '+' : ''}${Math.abs(n) >= 5 ? percent(n / 100) : num(n)}</span>`).join('')}</div>` : hud.abilityCard(ab).replace(/<h4>.*?<\/h4>/, '')}<ul>${l.filter(Boolean).join('')}</ul>${v && v.side !== u.side ? `<p class="ui-fine geco-more">${this.g.ui.rich(r.def(v).says ?? '')}</p>` : ''}`
  }
  private bark(id: number, k: 'go' | 'hurt' | 'win') { const g = this.g, u = this.rules.unit(id), l = u && this.rules.def(u).barks?.[k]; if (!l?.length || g.time - this.said < 7) return; this.said = g.time; const t = l[(this.rules.S.turn + id) % l.length], e = this.figures.of(id); if (e) { this.hud.pop(_d.copy(e.e.pos).setY(e.e.pos.y + e.tall + 0.4), t, 'note'); void (g as any).speak?.(e.e, t) } }

  // ---- pictures
  private frame(dt: number) {
    const g = this.g; if (this.stale && !g.demo) this.refresh(); if (this.camera) this.film(dt); this.stage.frame()
    if (!g.demo) { const a = g.render.toScreen(this.stage.at(0)), b = g.render.toScreen(this.stage.at(1)); this.hud.scale = Math.hypot(a.x - b.x, a.y - b.y) / 62 / g.ui.u; this.hud.frame((id) => { const f = this.figures.of(id); return f && !f.gone && !f.u.down ? { pos: f.e.pos, up: f.tall + 0.18 } : null }); if (this.g.time > this.hinted && this.hinted > 0) { this.hinted = -9; this.stale = true } }
  }
  private film(dt: number) {
    const g = this.g, w = g.render.width, h = g.render.height, asp = w / h, S = this.rules.S, st = this.stage, touch = g.ui.touch, fov = 36, T = Math.tan((fov * Math.PI) / 360); this.pitch = asp < 1 ? 1.02 : 0.88; this.yaw = dampAngle(this.yaw, this.yawTo, 7, dt); const side = Math.abs(Math.sin(this.yawTo)) > 0.7, bw = (side ? S.rows : S.cols) * CELL, bd = (side ? S.cols : S.rows) * CELL
    const v = g.demo ? 1 : asp < 1 ? 0.62 : touch ? 0.93 : 1, u = asp < 1 ? 0.98 : g.demo ? 1 : 0.86, fit = Math.max((bd * Math.sin(this.pitch) + 2.4) / v / (2 * T), (bw + 0.8) / u / (2 * T * asp)) + bd * 0.5 * Math.cos(this.pitch) * 0.55, least = touch ? (asp < 1 ? 46 : 42) : 40 * g.ui.u, close = (CELL * h) / (least * 2 * T), want = Math.min(fit, close) * this.zoom, tight = want < fit * 0.97
    this.dist = damp(this.dist, want, 5, dt); const mid = new Vector3(0, 0.6, 0), low = g.demo ? 0 : asp < 1 ? -1.8 : touch ? -0.2 : 1.9, wide = g.ui.phone && asp > 1 && !g.demo ? this.dist * 0.035 : 0, target = tight ? this.spotTo.clone().clamp(_d.set(-bw / 2 + 2, -9, -bd / 2 + 2).clone(), new Vector3(bw / 2 - 2, 9, bd / 2 - 2)) : mid.lerp(this.spotTo, 0.1); target.add(this.pan); target.x -= Math.cos(this.yaw) * wide; target.z += Math.sin(this.yaw) * wide; target.x -= Math.sin(this.yaw) * low * (this.dist / 26); target.z -= Math.cos(this.yaw) * low * (this.dist / 26); this.spot.lerp(target, 1 - Math.exp(-5 * dt))
    const near = this.near && g.time < this.near.until ? this.near : undefined; if (!near) this.near = undefined; this.nearK = damp(this.nearK, near ? 1 : 0, near ? 7 : 5, dt); if (near) this.nearAt.lerpVectors(near.a, near.b, 0.5).setY((near.a.y + near.b.y) / 2 + 0.9); const k = this.nearK * (this.o.closeups === false ? 0 : 1), at = this.spot.clone().lerp(this.nearAt, k), d = this.dist * (1 - k) + Math.min(this.dist, (touch ? 10.5 : 9.5) + (this.rules.S.units.some((u) => u.i >= 0 && this.rules.def(u).boss && this.rules.live(u)) ? 2.5 : 0)) * k, p = this.pitch * (1 - k) + 0.52 * k, y = this.yaw + k * 0.42 + (g.demo ? Math.sin(g.time * 0.12) * 0.35 : 0)
    this.eye.set(at.x - Math.sin(y) * Math.cos(p) * d, at.y + Math.sin(p) * d, at.z - Math.cos(y) * Math.cos(p) * d); void LEVEL; void st; g.camera.look(this.eye, at, fov)
  }
  private nearAt = new Vector3(); /** How hard it is. */ level!: 'easy' | 'normal' | 'hard'

  // ---- for the computer
  /** Tries this battle out many times without pictures, as a careful or a careless commander: who wins, how, how long. */
  trial(careless = false): Trial[] { return [tryOut(this.o.name || this.title() || 'The battle', { ...this.o, level: this.level }, careless, this.star()[1])] }
  /** @internal The computer gives the heroes one order, or ends their turn, as somebody can watch it. False while the last one is still being shown. */
  lead(): boolean { if (!this.started || this.playing || this.over) return false; const o = commander(this.rules); if (!o || !this.order(o)) this.finishTurn(); return true }
  /** Plays the heroes by itself until the battle is over or so many turns have passed; careless: as somebody would who does not look. Used by ./geco play --auto. */
  auto(careless = false, turns = 40): BattleResult | null { const r = this.rules; this.figures.speed = 0; for (let n = 0; n < turns && !r.S.over; n++) { for (let k = 0; k < 60; k++) { const o = commander(r, careless); if (!o || r.act(o) === false) break } r.ev = []; if (!r.S.over) r.finish(foeThinks); r.ev = [] } this.changed(); if (r.S.over && !this.over) { this.queue.push([]); void this.playback() } else { this.figures.sync(); this.stage.sync() } const S = r.S; return S.over ? { won: S.over === 'won', stars: S.over === 'won' ? 1 + (S.fallen ? 0 : 1) + (this.starred() ? 1 : 0) : 0, turns: S.turn, kills: S.kills, falls: S.falls, fallen: S.units.filter((u) => u.down).map((u) => u.name), why: S.why } : null }
}
export function openBattle(g: Game, o: BattleOptions): Battle { check(o, 'BattleOptions', 'g.battle'); for (const w of o.waves ?? []) check(w, 'BattleWave', 'g.battle waves'); if (o.star) check(o.star, 'BattleStar', 'g.battle star'); if (o.versus && g.players.length < 2) fail('g.battle({ versus: true }) needs two players.', 'Write players: { min: 2, max: 2 } in game().'); return new Battle(g, o) }
