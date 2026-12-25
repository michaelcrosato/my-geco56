// The game shows itself. After ten quiet seconds on the title short clips play one after the other, until somebody touches something; whoever films the game
// asks for them by name: window.attract. A clip is a scene of the game itself, played by the computer, and nothing that happens in it is kept.
import type { Vector3 } from 'three'
import type { Entity } from '../core/entity'
import { fail, GecoError, report, suggest, warn } from '../core/errors'
import { visit } from '../core/save'
import { HZ, STEP } from '../core/time'
import type { Game, Plugin } from '../game'
import { Bot } from '../play/bot'
import { builds } from '../play/command'
import { Lens, VIEWS, type ClipShot, type ClipView } from '../play/shots'
import type { Player } from '../input/input'
import { splitTitle } from './letters'
import type { Layer } from './nav'
import type { Shell } from './shell'
import { div, esc } from './ui'

export type { ClipShot, ClipView }
export interface ClipOptions {
  /** Its name, for window.attract.play('first boss') and ./geco tour my-game --clips. */
  name: string
  /** How long it is shown. Default 12. */
  seconds?: number
  /** What to play, as a card of the menu says it: { level: 3 }, a mode, values for menu.options and menu.picks, players: 2 for two people at one machine. The scene gets it. */
  params?: Record<string, unknown>
  /** Scene to play. Default 'play'. */
  scene?: string
  /** Seconds at the beginning that nobody sees: they pass while it loads. */
  skip?: number
  /** What the player does: play: (g, bot) => bot.fight('boss'). Return the promise, or write async and await each step. It begins when the scene stands, skip included. When it is done, and without it, the computer plays by itself. With several people everybody gets a bot: (g, one, two) => … */
  play?: (g: Game, bot: Bot, ...others: Bot[]) => unknown
  /** Cameras, one after the other: ['play', 'side', 'front'], or with seconds and whom to film: ['play', ['front', 3, 'boss']]. Those without seconds share the rest. Default: the player's own view. */
  shots?: ClipShot[]
  /** One line about it at the bottom of the picture. *word* stands out. */
  caption?: string
  /** What g.save holds in it, besides the game's own starting values: { chapter: 3 }. Default: as for somebody who plays for the first time. */
  save?: Record<string, unknown>
  /** The same seed plays out the same way. Default: its name. */
  seed?: number | string
}
declare module '../game' {
  interface GameConfig {
    /** Clips shown on a title left alone: [{ name: 'boss', params: { level: 3 }, play: (g, bot) => bot.fight('boss') }]. Without a list: levels and modes. false: none. */
    attract?: ClipOptions[] | false
  }
  interface Game {
    /** Attract mode: clips that show the game on the title and for films. g.attract.now is the name of the one that is playing, or ''. */
    attract: Attract
  }
}
/** made: from the menu, not by the game. It begins where something happens. */
interface Clip extends ClipOptions { scene: string; made?: boolean }
interface Cut { at: number; view: ClipView; of?: string }
/** One showing of a clip. round: it belongs to the round on the title. t: seconds shown; end: when it is over; reads: who answers menus; kept: what was put aside for it. */
interface Showing { clip: Clip; round: boolean; done: () => void; t: number; end: number; bots: Bot[]; reads?: Bot; cuts: Cut[]; now?: Cut; lens?: Lens; kept?: { save: Record<string, any>; session: Record<string, any>; visit: Record<string, any>; run: Shell['run'] } }
/** Seconds without input on the title until the first clip. For how long a clip that was asked for by name stands after its end, so that its film does not end in the title. How long a menu that comes up in a clip can be read. */
const QUIET = 10, STAYS = 4, READS = 1.8
/** What the engine keeps about somebody's play. The other names with $ are settings of the device, which hold in a clip as well. */
const REACHED = /^\$(won|best|lost|last|options|picks|point|campaign|battle|town|own)/
/** Keys that do not say that somebody wants to play, and those that browsers need themselves. */
const DUMB = /^(Audio|Media|Browser|Launch|Power|Print|Caps|NumLock|Alt|Control|Meta|OS|F\d)/
const copy = (o: object): Record<string, any> => JSON.parse(JSON.stringify(o))

export class Attract {
  /** The clip that is playing, by name, or ''. A game leaves out in it what only a player needs: if (!g.attract.now) await intro(). */ now = ''
  /** Seconds of it that were shown so far. */ get time() { return Math.max(0, this.showing?.t ?? 0) }
  /** How long it is. */ get seconds() { return this.showing?.end ?? 0 }
  /** @internal The first seconds of a clip pass, unseen and unheard. */ rushing = false
  private showing?: Showing; private next?: Showing; /** What the scene of the next one gets, once the change to it has begun. */ private params?: object; /** The change of scene is ours, not the game's. */ private moving = false
  private quiet = 0; private rest = 0; private at = 0; private turn = 0; private owed = 0; private asked = 0; private naps: { left: number; wake: () => void }[] = []; private el?: HTMLElement; private calm?: Layer; private over = false
  private made?: Clip[]; private readonly offers: (() => ClipOptions[])[] = []
  constructor(readonly g: Game) { this.listen(); if (new URLSearchParams(location.search).has('noui')) document.documentElement.classList.add('geco-noui') }

  // ---- the clips ----
  /** The names of all clips. */
  get clips(): string[] { return this.list.map((c) => c.name) }
  /** @internal What else the computer can play where the game gives no list of its own. Levels and modes of the menu are there already. */
  offer(make: () => ClipOptions[]) { this.offers.push(make); this.made = undefined }
  private get list(): Clip[] {
    if (this.made) return this.made; const { g } = this, own = g.config.attract; if (own) return this.made = own.map((c) => this.read(c, own)); if (own === false) return this.made = []
    const all: ClipOptions[] = [...g.ui.shell.rounds().map(({ scene, params, label }) => ({ name: Object.values(params).join(' '), scene, params, caption: label || undefined })), ...this.offers.flatMap((f) => f())]
    return this.made = (all.length ? all : [{ name: 'play' }]).map((c) => ({ scene: 'play', ...c, made: true }))
  }
  private read(c: ClipOptions, all: ClipOptions[]): Clip {
    const where = `game({ attract }): the clip '${c.name}'`, { seconds = 12, skip = 0, scene = 'play' } = c, table = this.g.sceneTable(); if (all.some((x) => x !== c && x.name === c.name)) fail(`game({ attract }): two clips are called '${c.name}'.`, 'Give every one its own name.')
    if (!table[scene]) fail(`${where} plays the scene '${scene}', which does not exist.`, suggest(scene, Object.keys(table))); if (!(seconds > 0 && seconds <= 120)) fail(`${where} is ${seconds} seconds long.`, '8 to 20 show one thing well.'); if (!(skip >= 0 && skip <= 120)) fail(`${where} has skip: ${skip}.`, 'Give the seconds that pass before anybody sees it, 0 to 120.')
    let sum = 0; for (const s of c.shots ?? []) { const [view, long] = typeof s === 'string' ? [s] : s; if (!VIEWS.includes(view)) fail(`${where} has no camera '${view}'.`, `${suggest(String(view), VIEWS)} For one of your own call g.camera.shot(from, to, lookFrom, lookTo, seconds) in play.`); if (long !== undefined && !(long > 0)) fail(`${where}: the camera '${view}' films for ${long} seconds.`, `Write ['${view}', 3].`); sum += long ?? 0 }
    if (sum > seconds + 0.01) warn(`${where} is ${seconds} s long, but its cameras film for ${+sum.toFixed(1)} s.`, `Write seconds: ${Math.ceil(sum)}.`); return { ...c, scene }
  }

  // ---- for the title and for films ----
  /** Plays one clip from its beginning, whatever is on the screen. The promise ends with the clip. */
  play(name: string): Promise<void> {
    const c = this.list.find((x) => x.name === name); return c ? this.show(c, false) : Promise.reject(new GecoError(`There is no clip '${name}'.`, this.list.length ? `Clips: ${this.clips.join(', ')}.` : "Add one: game({ attract: [{ name: 'first boss', params: { level: 3 }, play: (g, bot) => bot.fight('boss') }] })."))
  }
  /** Plays all clips, one after the other, until somebody touches something. The title does so by itself; a menu of your own calls it. */
  loop() { const { list } = this; if (list.length) void this.show(list[this.at++ % list.length], true) }
  /** Ends what is playing and goes to the title. */
  stop() { this.drop(); if (!this.showing) return; this.showing.done(); this.rest = 0; this.moving = true; this.g.ui.shell.go(this.home) }
  private get home() { return this.g.sceneTable().title ? 'title' : 'play' }
  /** Whatever was to come does not come. */
  private drop() { this.next?.done(); this.next = undefined; if (this.params) { this.params = undefined; this.moving = false; this.g.ui.shell.stay() } }
  private show(clip: Clip, round: boolean) { this.drop(); this.rest = 0; return new Promise<void>((done) => { this.next = { clip, round, done, t: 0, end: clip.seconds ?? 12, bots: [], cuts: [] } }) }

  // ---- somebody is there ----
  /** A key, a button, a finger, or (slight) the mouse on its way over the picture, which does not end a film. True when it ended a clip: then it shall do nothing else. */
  private stir(slight = false) { this.quiet = 0; const s = this.next ?? this.showing; if (!s || slight && !s.round) return false; this.stop(); return true }
  private listen() {
    const on = (types: string, fn: (e: any) => void) => { for (const t of types.split(' ')) addEventListener(t, fn, { capture: true, passive: false }) }, eat = (e: Event) => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault() }
    // What ended a clip is kept from everybody else until it is let go: the key, the finger, and the click that browsers make of it a moment later.
    const keys = new Set<string>(), fingers = new Set<number>(); let late = -1e9, x = NaN, y = NaN, way = 0, moved = 0
    on('keydown', (e: KeyboardEvent & { geco?: boolean }) => { if (e.geco || DUMB.test(e.code) || e.metaKey || e.ctrlKey) return; if (keys.has(e.code)) eat(e); else if (this.stir()) { keys.add(e.code); eat(e) } }); on('keyup', (e: KeyboardEvent) => { if (keys.delete(e.code)) eat(e) })
    on('pointerdown', (e: PointerEvent) => { if (this.stir()) { fingers.add(e.pointerId); eat(e) } }); on('pointerup pointercancel', (e: PointerEvent) => { if (fingers.delete(e.pointerId)) { late = performance.now(); eat(e) } })
    on('mousedown mouseup touchstart touchend click dblclick contextmenu', (e: Event) => { if (e.isTrusted && (fingers.size || performance.now() - late < 400)) eat(e) }); on('wheel', (e: Event) => { if (this.stir()) eat(e) })
    on('pointermove', (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; const t = performance.now(); if (t - moved > 400) way = 0; moved = t; way += Number.isNaN(x) ? 0 : Math.hypot(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; if (way > 12) { way = 0; this.stir(true) } })
  }

  // ---- from scene to scene ----
  /** @internal The scene before is gone. What a clip had put aside comes back, and for the next one everything is made ready, before the new scene begins. */
  sceneEnd() {
    const { g } = this, S = g.ui.shell, s = this.showing, n = this.params && this.next
    if (s && this.moving) { this.showing = undefined; this.now = ''; this.rushing = false; this.naps = []; g._ahead = undefined; g.render.whole = false; this.el?.remove(); this.el = undefined; g.root.classList.remove('ui-clip', 'ui-lens'); const k = s.kept!, v = visit(g); g.save = k.save; g.session = k.session; for (const x in v) delete v[x]; Object.assign(v, k.visit); S.run = k.run; S.uncast(); s.done(); this.over = true }
    this.moving = false; if (!n) return; this.next = undefined; this.showing = n; this.now = n.clip.name; n.kept = { save: g.save, session: g.session, visit: { ...visit(g) }, run: S.run }; const mine = copy(g.save), loud = mine.$sound ?? 1
    // A save as of somebody new, with the settings of this device; on the title it plays more quietly.
    g.save = { ...Object.fromEntries(Object.entries(mine).filter(([k]) => k[0] === '$' && !REACHED.test(k))), ...copy(g.config.save ?? {}), ...copy(n.clip.save ?? {}), ...(n.round ? { $sound: loud === true ? 0.6 : loud * 0.6 } : {}) }; g.session = {}
    S.cast(!!n.clip.play); Object.assign(this.params!, S.chosen(n.clip.scene, { seed: n.clip.seed ?? (n.clip.made && n.round ? `${n.clip.name} ${++this.turn}` : n.clip.name), ...n.clip.params }))
  }
  /** @internal */ sceneStart() {
    const { g } = this, s = this.showing; g.inputs.devices.stir ??= () => { this.stir() }; if (!s) return; s.lens = new Lens(g); if (!this.params) { if (g.sceneName === 'title') { this.moving = true; this.sceneEnd() } return } // the game itself went on into another scene: so does the clip, but not into the title
    if (g.sceneParams !== this.params) { this.moving = true; this.params = undefined; this.sceneEnd(); return } // the game went somewhere else in the same moment
    this.params = undefined; this.at = this.list.indexOf(s.clip) + 1; g.root.classList.add('ui-clip'); g._ahead = () => this.ahead(s)
    const all = (s.clip.shots ?? ['play']).map((x): [ClipView, number?, string?] => typeof x === 'string' ? [x] : x), open = all.filter((x) => x[1] === undefined).length, share = Math.max(0, s.end - all.reduce((n, x) => n + (x[1] ?? 0), 0)) / Math.max(1, open); let at = 0; s.cuts = all.map(([view, long = share, of]) => { const c = { at, view, of }; at += long; return c })
  }
  /** @internal */ sceneReady() {
    const { g } = this, s = this.showing; if (!this.told) this.tell(); if (s?.now && s.now.view !== 'play') this.cut(s, s.now)
    if (this.over && !s) { this.over = false; this.calm = g.sceneName === 'title' ? g.ui.nav.top : undefined; if (this.calm) this.calm.calm = 0.5 } // whoever hammers a button to end a clip does not begin a round by accident
  }
  private told = false
  /** For whoever films the page: window.attract is there as soon as the first scene stands. A mistake in the list is told then too, not only when somebody waits for ten seconds. */
  private tell() {
    this.told = true; const self = this, w = window as { attract?: unknown }, own = this.g.config.attract; if (own === false || !own && w.attract) { this.made = []; return } // none, or the game shows itself in a way of its own
    w.attract = { get clips() { return self.clips }, play: (name: string) => self.play(name) }; void this.list
  }

  /** The scene stands: the player's hands get to work, and the first seconds pass before anybody sees it. A clip that nobody wrote begins where somebody moves. */
  private async ahead(s: Showing) {
    const { g } = this, { made, skip = 0 } = s.clip; for (const p of g.players) if (p.local && !p.bot) this.bot(s, p); s.reads = s.bots[0] ?? new Bot(g, g.player)
    const told = s.clip.play && this.follow(s), first = s.bots[0]?.player ?? g.player; for (const b of s.bots) void this.hands(s, b, b.player === first || b.player.input.isForced || b.player.entity && g.autopilot(b.player).busy ? told : undefined)
    let from: Vector3 | undefined; const still = () => { const e = first.entity as Entity & { steers?: boolean } | undefined; if (!e) return !this.sure(); from ??= e.pos.clone(); return !s.bots.some((b) => b.foe) && (e.steers === false || e.pos.distanceTo(from) < 2) }
    this.rushing = true; let t = performance.now(); for (let i = 0; i < (made ? 20 : skip) * HZ && this.showing === s && !this.moving && !this.next; i++) {
      if (made && !still() && i > 1.5 * HZ || made && i > 12 * HZ && !g.filming && !g.ui.busy) break; if (g.ui.busy && i % 15 === 14) s.reads.answer(); if (g.paused) this.beat(); else await g._tick(); if (i % 3 === 2) g._frame(3 * STEP, 1, false)
      if (performance.now() - t > 60) { await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) }); t = performance.now() } // somebody may want to end it meanwhile
    } this.rushing = false; if (this.showing !== s || this.moving || this.next) return
    if (made && still() && !this.sure() && !g.filming && !g.ui.busy) { this.made = []; s.done(); this.moving = true; g.go(this.home, {}, 0); return } // nothing here that the computer can play by itself: the title does not try again
    this.sign(s); this.film(s)
  }
  /** Is there anything here that the computer plays for certain? Of a hero alone one only knows once it has got somewhere. */
  private sure() { const { g } = this; return g.players.some((p) => p.think || p.entity?.data.racer) || !!g.rhythm?.now || builds(g) }
  private bot(s: Showing, p: Player) { const b = new Bot(this.g, p, (n) => this.pass(n)); s.bots.push(b); return b }
  /** What the clip itself says. */
  private async follow(s: Showing) { try { await s.clip.play!(this.g, s.bots[0], ...s.bots.slice(1)) } catch (e) { if (this.showing === s) report(e, `attract clip '${s.clip.name}'`) } }
  /** Plays for one player by itself until the clip is over, once what the clip says is done. */
  private async hands(s: Showing, bot: Bot, told?: Promise<void>) { await told; while (this.showing === s) { try { await bot.explore({ seconds: 600 }) } catch (e) { report(e, `attract clip '${s.clip.name}'`) } await bot.wait(1) } }

  // ---- while it runs ----
  /** The bots wait by the steps of the game, from scene to scene, and also while a menu holds the game. */
  private pass(seconds: number) { return new Promise<void>((wake) => { this.naps.push({ left: Math.max(1, Math.round(seconds * HZ)), wake }) }) }
  private beat() { const due = this.naps.filter((n) => --n.left <= 0); if (!due.length) return; this.naps = this.naps.filter((n) => n.left > 0); for (const n of due) n.wake(); this.g.clock.woke = true }
  /** @internal */ tick(dt: number) {
    const { g } = this, s = this.showing; if (!s) return; this.beat()
    // A computer player whom the game gave a character, but no mind, gets hands as well.
    if (g.clock.tick === HZ) for (const p of g.players) if (p.local && p.bot && p.entity && !p.think && !p.entity.data.racer) { p.bot = false; void this.hands(s, this.bot(s, p)) }
    // Nobody is hurt for good: blows show, but they do not kill, and it heals.
    for (const b of s.bots) { const e = b.player.entity; if (e?.alive && e.maxHp > 0) { e.lasts = true; if (e.hp < e.maxHp * 0.6) e.hp += Math.min(e.maxHp * 0.6 - e.hp, e.maxHp * 0.2 * dt) } }
    if (!this.rushing) this.pay(s, dt)
  }
  /** Time that somebody saw. */
  private pay(s: Showing, dt: number) {
    if (this.rest > 0) { if ((this.rest -= dt) <= 0) this.stop(); return } if (this.g.over) s.end = Math.min(s.end, s.t + 2.6); if ((s.t += dt) < s.end) return
    s.t = -1e9; s.done(); if (!s.round) this.rest = STAYS; else if (this.at < this.list.length) this.loop(); else this.stop() // after the last one the title stands for a while, and then the first comes again
  }
  /** @internal */ frame(dt: number) {
    const { g } = this, S = g.ui.shell, s = this.showing, { top } = g.ui.nav; if (this.calm && (this.calm.calm! -= dt) <= 0) this.calm = undefined
    if (this.next && !this.params && g.sceneName && !g._leaving && !this.rushing) { this.moving = true; S.go(this.next.clip.scene, this.params = {}) }
    if (s && !this.rushing) {
      if (g.paused) for (this.owed += dt; this.owed >= STEP; this.owed -= STEP) { this.beat(); this.pay(s, STEP) } this.film(s)
      if (!g.ui.busy) this.asked = 0; else if ((this.asked += dt) > READS) { this.asked = 0; s.reads?.answer() }
    }
    // On the title, with nothing open over it. The tools hold time still: there nothing begins by itself.
    if (g.sceneName !== 'title' || S.acting || g._leaving || this.next || top && !top.el.classList.contains('ui-home') || Object.keys(g.tool).length && !g.tool.attract) this.quiet = 0; else if ((this.quiet += dt) > QUIET) { this.quiet = 0; this.loop() }
  }
  /** Goes over to the camera whose turn it is. */
  private film(s: Showing) { let c: Cut | undefined; while (s.cuts.length && s.t >= s.cuts[0].at) c = s.cuts.shift(); if (c) this.cut(s, s.now = c) }
  private cut(s: Showing, { view, of }: Cut) {
    const { g } = this, me = g.player.entity; let who = me?.alive ? me : g.players.find((p) => p.entity?.alive)?.entity
    if (of) { const x: Entity | undefined = me ? g.nearest(me.pos, of) : g.find(of); if (x) who = x; else warn(`game({ attract }): the clip '${s.clip.name}' should film '${of}', but nothing has that tag at that moment.`, 'Name something that is there then, or leave it out: the camera films the player.') }
    s.lens!.cut(view, who, () => s.bots.find((b) => b.player.entity === who)?.foe); g.root.classList.toggle('ui-lens', view !== 'play'); for (const h of g.ui.huds) h.dirty = true
  }
  /** The lines at the bottom: what there is to see, and on the title how to get in. */
  private sign(s: Showing) {
    const { g } = this, { ui } = g, cap = s.clip.caption, kind = g.inputs.devices.kind(g.player); if (!cap && !s.round) return
    const el = this.el = div('ui-attract', `${cap ? `<p class="ui-attract-text" data-solid="passing">${ui.rich(cap)}</p>` : ''}${s.round ? `<p class="ui-attract-key" data-solid="passing"><b>${esc(splitTitle(g.config.title)[0])}</b><span>${esc(ui.shell.word(kind === 'touch' ? 'anywhere' : kind === 'gamepad' ? 'anybutton' : 'anykey'))}</span></p>` : ''}`); el.dataset.layer = ''; ui.el.insertBefore(el, ui.el.querySelector(':scope>.ui-wipe')); ui.look()
  }
}

export const attractPlugin: Plugin = {
  name: 'attract', order: 85,
  install(g) { g.attract = new Attract(g) },
  sceneStart(g) { g.attract.sceneStart() }, sceneReady(g) { g.attract.sceneReady() }, sceneEnd(g) { g.attract.sceneEnd() },
  tick(g, dt) { g.attract.tick(dt) }, frame(g, dt) { g.attract.frame(dt) },
}
