// Waves that march along roads: who comes next, calling them early, foes that show what they are, bosses with an entrance, a keep to defend, a clear end.
import { InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Shape, ShapeGeometry, Vector3 } from 'three'
import type { Game } from '../game'
import { growAhead, type CreatureKind, type CreatureLookOptions } from '../char/creature'
import { KINDS } from '../char/creature-kinds'
import { Entity } from '../core/entity'
import { check, fail, guard, suggest } from '../core/errors'
import { clamp, damp, fxRng, toColor, yawOf } from '../core/math'
import { visit } from '../core/save'
import { choosing } from './choose'
import { iconSvg } from '../ui/icons'
import { castle, lean } from '../world/hamlet'
import { Marks, signSvg } from './foes'
import { Fray, STREAKS, voice } from './fray'
import { Route } from './defense'
import { giant, ride, storm, train, type GiantOptions, type RideOptions, type StormOptions, type TrainOptions, type Wonder } from './wonders'
import { styles } from '../ui/mirror'
import { num, shown, t } from '../ui/lines'
import { esc } from '../ui/ui'

export type FoeName = 'grunt' | 'runner' | 'swarm' | 'brute' | 'shell' | 'bat' | 'healer' | 'ghost' | 'slime' | 'warlord' | 'drake'
export interface FoeOptions {
  /** One of the ready foes: grunt runner swarm brute shell bat healer ghost slime, bosses warlord drake. Default: the key, if it is one of these names. */ like?: FoeName
  /** Its look: a kind of creature, a description of one, or a library character. */ model?: CreatureKind | CreatureLookOptions | string
  /** Or makes it yourself: (at) => g.character(…). Give it hp. */ make?: (at: [number, number, number]) => Entity
  label?: string
  /** One line about it, for the first time it comes. */ text?: string
  hp?: number
  /** Metres per second. */ speed?: number
  /** Money for beating it. */ pay?: number
  /** Lives it costs when it gets through. Default 1. */ harm?: number
  /** Share of the damage it shrugs off, 0 to 0.9. Magic, fire and lightning go through. */ armour?: number
  /** Flies this many metres high: cannons cannot hit it. */ fly?: number
  /** Metres tall. */ tall?: number
  /** Colour of the ring at its feet, and of its body unless it has a model of its own. */ color?: string
  /** What cannot be done to it: ['slow', 'freeze']. */ immune?: ('burn' | 'poison' | 'slow' | 'freeze' | 'stun')[]
  /** Breaks into others when beaten: ['swarm', 3]. */ splits?: [string, number]
  /** Heals those around it: [metres, health per second]. */ heals?: [number, number]
  /** Comes with an entrance and a bar of its own. */ boss?: boolean
  /** Your own values, copied to foe.data. */ data?: Record<string, any>
}
export interface SiegeWaveOptions {
  /** Who comes, in this order: '8 grunt, 4 runner'. */ foes: string
  /** Seconds between one and the next. Default 0.8. */ every?: number
  /** Which road, counted from 0. Default: they share all of them. */ road?: number
  /** Shown when it begins. */ title?: string
  text?: string
  /** Times as much health. Default 1. */ hp?: number
}
export interface SiegePowerOptions { label: string; icon: string; /** Seconds until it is ready again. Default 40. */ every?: number; /** What it does. siege.foes are the foes. */ run: (siege: Siege) => void }
export interface SiegeOptions {
  /** The roads they take. Default those of g.board. */ roads?: Route | Route[]
  /** Who may come, by name: { grunt: {}, wasp: { like: 'bat', hp: 50 } }. Default: all the ready ones, and a list of waves may name those also when they are not here. */ foes?: Record<string, FoeOptions>
  /** The waves: '8 grunt, 4 runner', or { foes: '1 warlord', title: 'Gorm' }. A number makes that many by itself, each harder, with a boss at the end. Default 10. */ waves?: number | (string | SiegeWaveOptions)[]
  /** Default 20. Kept in g.state.lives. */ lives?: number
  /** Seconds of calm after a wave. Default 16. */ calm?: number
  /** Money for every second the next wave is called early. Default 1. */ early?: number
  /** 'easy', 'normal' or 'hard'. Default: what g.option('difficulty') says. */ level?: 'easy' | 'normal' | 'hard'
  /** The thing they are after. Default a little castle at the end of the road; false for none; or an entity of yours. */ keep?: boolean | Entity
  /** Dark gates where they come from. Default true. */ gate?: boolean
  /** Something the player can do from the castle now and then, by its button, by tapping the castle or with the key B: { label: 'Ring the bell', icon: 'bell', every: 40, run: () => … }. */ power?: SiegePowerOptions
  /** Coins for every life a wave cost, so that a bad moment is not the end. Default 12 on easy, 8 on normal, 0 on hard. */ relief?: number
  /** The view leans in for a boss, for the last foe, and on phones towards the fight, until the player moves it. Default true on a g.board. */ lean?: boolean
  /** The light runs from morning to sunset with the waves. Default true on a g.board. */ day?: boolean
  /** What rows of beaten foes are called, at 3, 5, 8 and 12 in quick succession; each pays as many coins. false: no names, also not for elements that work together. Default ['Triple', 'Rampage', 'Avalanche', 'Unstoppable']. */ streaks?: string[] | false
  onWave?: (n: number) => void
  onClear?: (n: number) => void
  /** A foe got through. */ onLeak?: (foe: Entity) => void
  /** Instead of g.win() with stars for the lives that are left. */ onWin?: () => void
  /** Instead of g.lose(). */ onLose?: () => void
}
interface Foe { label: string; text: string; model?: FoeOptions['model']; make?: FoeOptions['make']; hp: number; speed: number; pay: number; harm: number; armour: number; fly: number; tall: number; color: string; immune?: FoeOptions['immune']; splits?: [string, number]; heals?: [number, number]; boss: boolean; signs: string[]; own: boolean; tint: boolean; data?: any }
const P = (label: string, text: string, model: FoeOptions['model'], color: string, hp: number, speed: number, pay: number, tall: number, more: FoeOptions = {}): FoeOptions => ({ label, text, model, color, hp, speed, pay, tall, ...more })
export const FOES: Record<FoeName, FoeOptions> = {
  grunt: P(t`Grunt`, t`Marches straight on.`, { kind: 'imp', horns: 'devil', ears: 'fox', pattern: 'mask', belly: 'patch', teeth: 'fangs', mouth: 'jagged', lids: -0.4, tail: 'curl', extra: ['brows', 'claws'], colors: { main: '#e8483a', belly: '#ffcf9a', second: '#6e1a22', horns: '#fff0d0' } }, '#ff5a4a', 42, 1.25, 6, 0.95), runner: P(t`Runner`, t`Very fast. Slow it down.`, { kind: 'wolf', pattern: 'back', ears: 'fox', tail: 'bushy', tuft: 'mohawk', teeth: 'sharp', lids: -0.5, colors: { main: '#e8a838', belly: '#fff2cf', second: '#6b3a1a' } }, '#ffd23f', 32, 2.35, 6, 0.82),
  swarm: P(t`Swarm`, t`Weak, but many. Blasts work.`, { kind: 'spider', pattern: 'stripes', eyes: 'big', eyeCount: 4, extra: ['fangs'], colors: { main: '#b04fe0', belly: '#f0c8ff', second: '#3c1656' } }, '#e07bff', 15, 1.75, 2, 0.58), brute: P(t`Brute`, t`Slow and very tough.`, { kind: 'golem', pattern: 'moss', spikes: 'plates', hat: 'helmet', eyes: 'glow', lids: -0.5, colors: { main: '#a88a6c', belly: '#ff9a3a', second: '#54402f', eyes: '#ffb83a' } }, '#ff8f3a', 230, 0.82, 16, 1.4, { harm: 2 }),
  shell: P(t`Shellback`, t`Its armour stops arrows. Use magic.`, { kind: 'turtle', spikes: 'plates', hat: 'viking', lids: -0.3, colors: { main: '#7fd48a', belly: '#fff0b8', second: '#2a6a72' } }, '#5fd0a8', 85, 1, 11, 0.95, { armour: 0.65 }), bat: P(t`Bat`, t`Flies: cannons cannot hit it.`, { kind: 'bat', ears: 'long', belly: 'face', eyes: 'big', teeth: 'fangs', mouth: 'smile', colors: { main: '#4a78d8', belly: '#d8ecff', second: '#22315e' } }, '#6fb8ff', 40, 1.75, 8, 0.72, { fly: 1.35 }),
  healer: P(t`Healer`, t`Heals the others. Stop it first.`, { kind: 'mushroom', pattern: 'spots', cheeks: 1, mouth: 'smile', colors: { main: '#f2ffe6', belly: '#fff4d8', second: '#2fae4a' } }, '#7fe07a', 80, 1.1, 13, 0.95, { heals: [2.4, 6] }), ghost: P(t`Ghost`, t`Cold and fire do nothing to it.`, { kind: 'ghost', colors: { main: '#b79cff', second: '#6a48c8' } }, '#c9b8ff', 75, 1.5, 11, 1, { immune: ['slow', 'freeze', 'burn', 'stun'] }),
  slime: P(t`Slime`, t`Bursts into three small ones.`, { kind: 'slime', mouth: 'smile', pattern: 'dots', antennae: 'ball', colors: { main: '#8fd838', belly: '#e8ffb0', second: '#3f7a1c' } }, '#a8e04a', 95, 1.05, 8, 0.95, { splits: ['swarm', 3] }), warlord: P(t`Goblin King`, t`The road shakes under him.`, { kind: 'monster', hat: 'crown', pattern: 'spots', belly: 'patch', horns: 'ram', teeth: 'fangs', lids: -0.6, extra: ['brows', 'claws'], colors: { main: '#5f9a4a', belly: '#e8d89a', second: '#2a4a30', horns: '#f4e6c0' } }, '#ff3b5c', 1500, 0.62, 120, 2.1, { harm: 10, armour: 0.25, boss: true }),
  drake: P(t`Dragon`, t`Over walls and cannons it comes.`, { kind: 'dragon', horns: 'dragon', spikes: 'back', belly: 'patch', pattern: 'back', teeth: 'sharp', lids: -0.5, colors: { main: '#d8402a', belly: '#ffd07a', second: '#5a1420', horns: '#fff0d0' } }, '#ff6a2a', 1300, 0.75, 120, 1.9, { harm: 10, fly: 1.5, boss: true }),
}
/** So many looks of one kind walk among each other. */
const LOOKS = 2
const LEVELS = { easy: { hp: 0.68, speed: 0.92, lives: 1.5, pay: 1.15, relief: 12 }, normal: { hp: 1, speed: 1, lives: 1, pay: 1, relief: 8 }, hard: { hp: 1.15, speed: 1.03, lives: 0.7, pay: 0.97, relief: 0 } }
interface Wave { foes: [string, number][]; every: number; road?: number; title?: string; text?: string; hp: number }
const _at = { pos: new Vector3(), dir: new Vector3() }

/** The attack on one level. */
export class Siege {
  /** The wave that came last, counted from 1. */ n = 0
  /** Foes that are alive. */ foes: Entity[] = []
  /** Seconds until the next wave comes by itself. */ next = Infinity
  readonly kinds: Record<string, Foe> = {}; readonly waves: Wave[]; readonly roads: Route[]; readonly level: 'easy' | 'normal' | 'hard'; keep?: Entity
  /** @internal which level of the menu this is, from 0: waves that invent themselves grow with it */ step = 0
  /** Foes beaten, and foes that got through. */ beaten = 0; leaked = 0
  /** Seconds until the power is ready. */ rest = 0
  /** Damage and lives by kind, for the balance: { met, beaten, leaked }. */ readonly tally: Record<string, { met: number; beaten: number; leaked: number }> = {}
  /** Rows of foes and elements: fray.best, fray.joined. */ readonly fray: Fray
  private cost = 0; private view?: { at: [number, number, number]; r: number; look: Vector3; share: number; distance?: number }; private near = 1; private free = -9; private was = [0, 0, 0]; private guest = -9
  private file = 1; private line: Entity[] = []; private todo: { kind: string; at: number; road: number; hp: number }[] = []; private marks: Marks; private from: number[]; private to: number[]; private open = 0; private met = new Set<string>(); /** Lives at the start. */ readonly most: number; private k: typeof LEVELS.easy; private shake = 0; private arrows?: InstancedMesh; private card?: HTMLElement; private shown = ''; private pace = 0; private clock = 0; private ended = false; private gates: Entity[] = []; private clear = true; private lights?: { set: (n: number) => void }
  constructor(readonly g: Game, readonly o: SiegeOptions) {
    const board = g.boards?.[0], r = o.roads ?? board?.routes; this.roads = r ? (Array.isArray(r) ? r : [r]) : []; if (!this.roads.length || !this.roads.every((x) => x instanceof Route)) fail('g.siege() has no road.', 'Make a board with one first: g.board({ paths: [[[-13, -3], [0, 2], [13, 0]]] }), or give roads: g.route([[-13, -3], [13, 0]]).')
    const own = o.foes ?? Object.fromEntries((Object.keys(FOES)).map((k) => [k, {}])); for (const [id, f] of Object.entries(own)) this.kinds[id] = this.read(id, check(f, 'FoeOptions', `g.siege foes.${id}`) as FoeOptions)
    for (const [id, f] of Object.entries(this.kinds)) if (f.splits) this.foe(f.splits[0], `g.siege foes.${id}.splits`)
    { const id = (g as any).sceneParams?.level, l = (g.ui as any)?.shell?.o?.levels; this.step = Array.isArray(l) ? Math.max(0, l.findIndex((x: any) => x.id === id)) : 0 } this.level = o.level ?? levelOf(asked(g)); this.k = LEVELS[this.level]; this.waves = typeof o.waves === 'object' ? o.waves.map((w, i) => this.wave(w, i)) : this.invent(o.waves ?? 10); if (!this.waves.length) fail('g.siege({ waves: [] }): nobody comes.', "Say who: waves: ['8 grunt', '6 grunt, 4 runner', '1 warlord'], or a number: that many make themselves.")
    this.most = g.state.lives = Math.max(1, Math.round((o.lives ?? 20) * this.k.lives)); this.marks = new Marks(g); this.fray = new Fray(g, o.streaks ?? STREAKS, (n, at) => this.pay(n, at)); const inside = (x: Route, d: number) => { x.at(d, _at); return !board || board.toEdge(_at.pos.x, _at.pos.z) > 0.95 }
    this.from = this.roads.map((x) => { let d = 0; while (d < x.length / 3 && !inside(x, d)) d += 0.1; return d }); this.to = this.roads.map((x) => { let d = x.length; while (d > x.length * 0.6 && !inside(x, d)) d -= 0.1; return d - 0.2 })
    if (o.gate !== false) this.roads.forEach((x, i) => this.gates.push(this.gate(x, this.from[i]))); if (o.keep instanceof Entity) this.keep = o.keep; else if (o.keep !== false) this.keep = this.castle(this.roads[0], this.to[0], board?.craft)
    if (o.day ?? !!board) { if (board) board.clock = true; const N = this.waves.length; this.lights = { set: (n) => { const k = clamp((n - 1) / Math.max(1, N - 1)); if (board) board.hour(k, 9); else g.sky.set({ time: 9.5 + 8.4 * k }, 9) } } }
    if (!g.demo) this.display(); g.sieges.push(this); if (!g.demo && board && board.o.camera !== false && o.lean !== false) { g.camera.hint(this.view = { at: [0, 0, 0], r: 1e4, look: new Vector3(), share: 0 }); const aim = () => { this.hand = this.clock }, on = ['pointermove', 'pointerdown']; for (const n of on) addEventListener(n, aim); g.onEnd(() => { for (const n of on) removeEventListener(n, aim) }) } g.on('siege_speed', () => { if (!this.ended) g.speed = g.speed > 1 ? 1 : 2 }); g.on('siege_call', () => { this.call() }); g.on('siege_power', () => { this.power() }); if (o.power) { check(o.power, 'SiegePowerOptions', 'g.siege power'); if (this.keep) { this.keep.addTag('gate'); this.keep.data.$run = () => this.power(); this.keep.data.$can = () => this.rest <= 0 && !this.ended } } for (let r = this.ahead!.next(); !r.done && r.value !== 'wave'; r = this.ahead!.next()); /* the first wave is there when the scene is */ g.update((dt) => this.tick(dt)); g.frame((dt) => this.frame(dt)); for (const b of g.builders) b.idle ??= () => this.n === 0; if (g.demo) this.next = 1
  }
  // ---- reading ----
  private read(id: string, f: FoeOptions): Foe {
    if (f.like && !(f.like in FOES)) fail(`g.siege foes.${id}: there is no ready foe "${f.like}".`, suggest(f.like, Object.keys(FOES)) || `There are: ${Object.keys(FOES).join(', ')}.`); const base: FoeOptions = f.like ? FOES[f.like] : id in FOES ? FOES[id as FoeName] : {}, x = { ...base, ...f }; if (!x.model && !x.make) fail(`g.siege foes.${id} has no look.`, `Give it a creature, a character or like: ${id}: { model: 'crab', hp: 40, speed: 1.2 }.`)
    if (x.armour !== undefined && !(x.armour >= 0 && x.armour <= 0.95)) fail(`g.siege foes.${id}.armour is ${x.armour}.`, 'It is the share of damage it shrugs off: 0 to 0.9.')
    return { label: x.label ?? id[0].toUpperCase() + id.slice(1).replace(/_/g, ' '), text: x.text ?? '', model: !f.model && f.color && typeof x.model === 'object' ? { ...x.model, colors: undefined } : x.model, make: x.make, hp: x.hp ?? 40, speed: x.speed ?? 1.2, pay: x.pay ?? 6, harm: x.harm ?? 1, armour: x.armour ?? 0, fly: x.fly ?? 0, tall: f.tall ?? (x.tall ?? 0.9) * (x.boss ? 1.25 : clamp(2.1 - (x.tall ?? 0.9) * 0.45, 1.38, 1.8)) /* seen from above they must stand out between towers and trees: small ones most */, color: x.color ?? '#ff5a4a', immune: x.immune, splits: x.splits, heals: x.heals, boss: !!x.boss, own: !!f.model, tint: !f.model && !!f.color, data: x.data, signs: [x.boss && 'boss', x.fly && 'flying', (x.armour ?? 0) >= 0.4 && 'armour', (x.speed ?? 1.2) >= 1.9 && 'fast', x.heals && 'healer', x.immune?.length && 'stubborn', x.splits && 'splits'].filter(Boolean) as string[] }
  }
  /** Somebody by name: those who come ready are there without being listed. */
  private foe(id: string, where: string): Foe {
    if (!this.kinds[id]) { if (!Object.hasOwn(FOES, id)) { const all = [...new Set([...Object.keys(this.kinds), ...Object.keys(FOES)])]; fail(`${where}: there is no foe called "${id}".`, suggest(id, all) || `There are: ${all.join(', ')}.`) } const f = this.kinds[id] = this.read(id, {}); if (f.splits) this.foe(f.splits[0], where) } return this.kinds[id]
  }
  private wave(w: string | SiegeWaveOptions, i: number): Wave {
    const o: SiegeWaveOptions = typeof w === 'string' ? { foes: w } : check(w, 'SiegeWaveOptions', `g.siege waves[${i}]`) as any, foes: [string, number][] = []; if (typeof o.foes !== 'string') fail(`g.siege waves[${i}] does not say who comes.`, "Write: '8 grunt, 4 runner', or { foes: '8 grunt, 4 runner' }.")
    for (const part of o.foes.split(',')) { const m = /^\s*(\d+)?\s*[x×]?\s*([\w-]+)\s*$/.exec(part); if (!m) fail(`g.siege waves[${i}]: cannot read "${part.trim()}".`, "Write a number and a name, with commas between: '8 grunt, 4 runner'."); this.foe(m[2], `g.siege waves[${i}]`); foes.push([m[2], m[1] ? +m[1] : 1]) }
    if (o.road !== undefined && !this.roads[o.road]) fail(`g.siege waves[${i}].road is ${o.road}, but there ${this.roads.length === 1 ? 'is one road' : `are ${this.roads.length} roads`}.`, 'Roads count from 0.'); return { foes, every: o.every ?? 0.8, road: o.road, title: o.title, text: o.text, hp: o.hp ?? 1 }
  }
  /** Waves by themselves: every one or two waves somebody new, each a little stronger, a boss at the end. */
  private invent(n: number): Wave[] {
    if (!(n >= 1 && n <= 200)) fail(`g.siege waves: ${n} is no usable number.`, 'Give 1 to 200, or a list.'); const all = Object.entries(this.kinds), worth = (f: Foe) => f.hp / (1 - f.armour) * f.speed ** 0.7 * (f.fly ? 1.25 : 1), plain = all.filter(([, f]) => !f.boss).sort((a, b) => worth(a[1]) - worth(b[1])), first = plain.findIndex(([, f]) => !f.fly && !f.armour && f.speed < 1.9 && f.hp >= 25), order = first > 0 ? [plain[first], ...plain.filter((_, i) => i !== first)] : plain, bosses = all.filter(([, f]) => f.boss), out: Wave[] = []; if (!plain.length) fail('g.siege() has only bosses.', 'Add somebody smaller to foes: { grunt: {} }.')
    for (let i = 0; i < n; i++) { let sum = 240 * (1 + i * 0.34) * 1.05 ** i; const known = Math.min(order.length, 1 + Math.ceil(i * Math.max(0.6, order.length / Math.max(4, n - 2)))), fresh = order[known - 1], old = order[(i * 2) % Math.max(1, known - 1)], foes: [string, number][] = [], hp = 1 + i * 0.055, boss = bosses.length && (i === n - 1 || (n > 12 && i % 10 === 9)) ? bosses[Math.floor(i / 10) % bosses.length] : undefined; if (boss) sum *= 0.55; for (const [f, part] of [[fresh, 0.55], [old, 0.45]] as const) { const c = clamp(Math.round(sum * (fresh === old ? 0.5 : part) / worth(f[1]) / hp), 1, 26), was = foes.find((x) => x[0] === f[0]); if (was) was[1] += c; else foes.push([f[0], c]) } if (boss) foes.push([boss[0], 1]); out.push({ foes, every: 0.8, hp: boss ? (0.35 + n * 0.06 + Math.sqrt(this.step) * 0.4) * (1 + i * 0.055) / (1 + (n - 1) * 0.055) : hp * (this.step ? 1.4 : 1) * (1 + i / Math.max(5, n - 1) * (this.step ? Math.min(1.6, 0.15 + this.step * 0.25) : 0.7)) * (this.roads.length > 1 ? 0.88 : 1) /* two roads split the towers */ }) } return out
  }
  // ---- playing ----
  /** Money that calling the next wave now would bring. */ get bonus() { return this.n > 0 && this.next < 1e6 ? Math.max(0, Math.ceil(this.next * (this.o.early ?? 1))) : 0 }
  /** May the next wave be called? */ get ready() { return !this.ended && !this.todo.length && this.n < this.waves.length }
  /** Calls the next wave at once. The seconds that are left are paid. */
  call(): boolean { if (!this.ready || this.g.over) return false; const b = this.bonus; if (b) { this.pay(b, this.gates[0]?.pos); this.g.hud.toast(t`Early: +${b}` /* so many coins for a wave that was called before its time */, { icon: 'coin', kind: 'good', seconds: 1.4 }) } this.begin(); return true }
  /** A storm that moves the road to another place, foes and all: siege.storm(), siege.storm({ waves: [3, 6], look: 'sand' }). Towers that stood well may stand badly now. */
  storm(o?: StormOptions): Wonder { return storm(this, o) }
  /** Something huge reaches in from above: siege.giant() grabs your best tower until it is tapped away, siege.giant({ side: 'friend' }).now() smashes the thickest crowd. */
  giant(o?: GiantOptions): Wonder { return giant(this, o) }
  /** A train on rails across the board that runs over every foe on the line: siege.train(), siege.train({ look: 'herd', every: 40 }). */
  train(o?: TrainOptions): Wonder { return train(this, o) }
  /** Lets players take over a tower and aim it for a while, from right behind it: siege.ride() adds the choice to the ring of every tower. */
  ride(o?: RideOptions) { return ride(this, o) }
  private gazes = -9; private gazed = new Vector3()
  /** @internal turns the view to a place for some seconds */ gaze(at: Vector3, seconds: number) { this.gazed.copy(at); this.gazes = this.g.time + seconds }
  /** @internal a road was bent: what was measured along it moves too */ moved(r: Route, map: (d: number) => number) { const i = this.roads.indexOf(r); if (i < 0) return; this.from[i] = map(this.from[i]); this.to[i] = map(this.to[i]) }
  /** Uses the power of the castle, if it is ready. */
  power(): boolean { const p = this.o.power, g = this.g; if (!p || this.rest > 0 || this.ended || g.demo) return false; this.rest = p.every ?? 40; g.sfx('bell', { volume: 0.7 }); if (this.keep) g.fx('holy', this.keep, { scale: 1.2 }); guard('g.siege power', () => p.run(this)); return true }
  private pay(n: number, at?: Vector3) { const b = this.g.builders[0]; if (b) b.earn(n, at); else this.g.state.gold = (this.g.state.gold ?? 0) + n }
  private begin() {
    const g = this.g, w = this.waves[this.n++], last = this.n === this.waves.length; this.next = Infinity; this.clear = false; let when = g.time + 0.4, i = 0; const paths = w.road !== undefined ? [w.road] : this.roads.map((_, i) => i)
    for (const [kind, count] of w.foes) { const f = this.kinds[kind], gap = w.every * (f.boss ? 2.5 : f.hp < 25 ? 0.5 : f.speed > 2 ? 0.75 : f.hp > 180 ? 1.7 : 1); for (let c = 0; c < count; c++) { this.todo.push({ kind, at: when, road: paths[i++ % paths.length], hp: w.hp }); when += gap } when += 0.9 }
    const boss = w.foes.find(([k]) => this.kinds[k].boss), news = w.foes.map(([k]) => k).filter((k) => !this.met.has(k)); for (const k of news) this.met.add(k); const f = news.length ? this.kinds[news[0]] : undefined
    if (!g.demo) { g.hud.banner(w.title ?? (boss ? this.kinds[boss[0]].label : last ? t`The last wave` : t`Wave ${this.n}`), w.text ?? (f && this.n > 1 ? `${f.label}: ${f.text}` : f?.text ?? '')); g.sfx('horn', { volume: 0.5, pitch: boss ? 0.7 : 1 }) } g.music?.mood?.(boss ? 1 : 0.65); this.lights?.set(this.n); g.emit('wave', this.n, w); { const p = this.o.power; if (p && !g.demo && this.n === 2 && this.rest <= 0 && !visit(g).$rang) g.after(5, () => { if (this.foes.length) void g.hud.hint(this.stepsTo(this.keep) ? t`${p.label}: choose the castle and press [confirm]` : g.ui.touch ? t`${p.label}: its button is at the top` : t`${p.label}: press B or click the castle`, { done: () => this.rest > 0 }).then(() => { visit(g).$rang = true }) }) } if (this.o.onWave) guard('g.siege onWave', () => this.o.onWave!(this.n))
  }
  /** Puts a foe on a road, at some metres along it. The waves do this by themselves. */
  spawn(kind: string, road = 0, along = this.from[road], hp = 1): Entity {
    const g = this.g, f = this.foe(kind, 'siege.spawn()'), r = this.roads[road], w = f.boss ? 0 : (this.file = -this.file) * (0.3 + g.range(-0.05, 0.05)) /* two by two, so that nobody hides behind the one in front */; r.at(along, _at); const at: [number, number, number] = [_at.pos.x, _at.pos.y + f.fly, _at.pos.z], life = Math.max(1, Math.round(f.hp * hp * this.k.hp)), tag = ['enemy', kind, ...(f.fly ? ['flying'] : []), ...(f.boss ? ['boss'] : [])]
    const plain = { pos: at, hp: life, tag, team: 'foe', name: f.label }, m = f.model, e: Entity = f.make ? f.make(at) : typeof m === 'string' && (g.assets.has('model', m) || !this.creature(m)) ? g.character(m, { ...plain, tall: f.tall }) : g.creature(m as any, { ...plain, tall: f.tall, physics: 'none', ...this.looks(f, g.int(0, 5) % LOOKS) } as any)
    if (!(e instanceof Entity)) fail(`g.siege foes.${kind}.make gave no entity back.`, 'Return it: make: (at) => g.character(…).'); if (f.make) { e.addTag(...tag); if (e.maxHp <= 0) { e.maxHp = e.hp = life } } e.data.kind = kind; Object.assign(e.data, f.data); if (f.immune) e.immune = f.immune as any; (e as any).corpse = 0.8; { const say = (e as any).sound; if (typeof say === 'function' && !f.boss) (e as any).sound = (n: any, v: number) => { if (fxRng.next() < 0.25) say.call(e, n, v * 0.5) }; const lit = (e as any).flash; let was = -1; if (typeof lit === 'function') (e as any).flash = (c: any, a = 1, sec = 0.1) => { if (g.time - was < 0.22 && g.time >= was) return; was = g.time; lit.call(e, c, a * 0.4, Math.min(sec, 0.09)) } } // a crowd that cries at every arrow drowns the fight, and one that flashes at every arrow is only white
    e.follow(r, { speed: f.speed * this.k.speed, from: along, side: w, height: f.fly }); (e as any).look?.(null); this.fray.meet(e, f.boss); if (f.armour) e.on('incoming', (i: any) => { if (!/magic|fire|frost|lightning|poison|burn/.test(i.kind ?? '')) { i.amount *= 1 - f.armour * (i.kind === 'pierce' ? 0.4 : 1); if (i.amount > 0) g.fx('sparks', e, { scale: 0.35, sfx: false }) } })
    const T = this.tally[kind] ??= { met: 0, beaten: 0, leaked: 0 }; T.met++; this.foes.push(e); this.marks.add(e, { color: f.color, r: Math.max(0.36, f.tall * 0.36), signs: f.signs, fly: f.fly, tall: f.tall, boss: f.boss })
    e.on('death', () => { if (this.ended) return; T.beaten++; this.beaten++; const pay = Math.max(1, Math.round(f.pay * this.k.pay)); this.pay(pay, e.pos); if (f.splits) for (let i = 0; i < f.splits[1]; i++) this.spawn(f.splits[0], road, Math.max(0, e.along - 0.35 + i * 0.35), hp); if (f.boss) { g.fx('explosion_magic', e.pos, { scale: 1.2, color: f.color }); g.camera.shake(0.5); g.hud.toast(t`${f.label} is beaten!`, { kind: 'good', icon: 'star' }) } })
    if (f.boss) this.entrance(e, f); return e
  }
  private creature(m: string) { return m in KINDS }
  /** No two alike side by side, and yet few enough to be grown before they come. */
  private looks(f: Foe, seed: number): CreatureLookOptions { return { seed, ...(f.tint ? { color: f.color } : {}) } }
  /** Grows everybody who will come, in the order of the waves, with the pictures for the card: a little work with every step. */
  private *grown(): Generator<void | 'wave'> {
    const seen = new Set<string>(), g = this.g
    for (const w of this.waves) { for (let [kind] of w.foes) for (; kind && !seen.has(kind); kind = this.kinds[kind].splits?.[0] ?? '') {
      seen.add(kind); const f = this.kinds[kind], m = f.model; if (f.make || !m || typeof m === 'string' && (g.assets.has('model', m) || !this.creature(m))) continue
      for (let s = 0; s < LOOKS; s++) { yield* growAhead(g, [[m as any, this.looks(f, s)]]); if (!s && !g.demo && w !== this.waves[0]) { this.face(kind); yield } }
    } yield 'wave' }
  }
  private ahead?: ReturnType<Siege['grown']> = this.grown(); private rests = 0
  /** One piece of that work while the game is played, and a rest after it. */
  private grow() { if (!this.ahead || this.rests-- > 0) return; const t = performance.now(); if (this.ahead.next().done) this.ahead = undefined; this.rests = Math.min(20, Math.ceil((performance.now() - t) * 0.6)) }
  private entrance(e: Entity, f: Foe) {
    const g = this.g; if (g.demo) return; g.emit('boss', e); g.camera.shake(0.45); voice(g, 'roar', e, { volume: 1.1, gap: 0 }); this.guest = g.time + 2.4; g.fx('slam', [e.pos.x, g.groundAt(e.pos.x, e.pos.z), e.pos.z], { scale: 1.1 }); (e as any).play?.('roar'); let step = 0; const off = g.every(0.7, () => { if (!e.alive) { off.stop?.(); return } if (!f.fly && e.haste > 0) { g.camera.shake(0.06); if (step++ % 2) g.fx('dust', e.pos, { scale: 0.7 }) } }) as any
    e.haste = 0; g.after(1.7, () => { if (e.haste === 0) e.haste = 1 })
  }
  private leak(e: Entity) {
    const g = this.g, f = this.kinds[e.data.kind]; this.tally[e.data.kind].leaked++; this.leaked++; this.shake = 1; if (!g.demo) { this.cost += f.harm; const low = this.most * 0.3, had = g.state.lives; g.state.lives = Math.max(0, had - f.harm); if (had > low && g.state.lives <= low && g.state.lives > 0) { g.hud.toast(t.n(g.state.lives, { one: 'Only {count} left', other: 'Only {count} left' }) /* lives */, { kind: 'bad', icon: 'heart' }); g.sfx('alarm', { volume: 0.35 }) } g.hud.popup(this.keep ?? e, `−${f.harm}`, { icon: 'heart', color: '#ff6a5a', crit: true }); g.flash?.('#ff3a22', 0.16, 0.3); g.camera.shake(0.25) } g.fx('hit_blunt', this.keep ?? e, { scale: 1.2 }); g.sfx('impact_stone', { volume: 0.8 }); g.emit('leak', e); if (this.o.onLeak) guard('g.siege onLeak', () => this.o.onLeak!(e)); e.remove(); if (g.state.lives <= 0 && !g.demo) this.fall()
  }
  /** Whoever catches up with a slower one passes beside him instead of walking through him. */
  private abreast(dt: number) {
    const L = this.line, R = (e: Entity) => (e as any).height * 0.36 || 0.45; L.length = 0; for (const e of this.foes) if (e.alive && e._route) L.push(e); L.sort((a, b) => a.along - b.along || a.id - b.id)
    for (let i = 0; i < L.length; i++) { const a = L[i], A = a._route!; for (let j = i + 1; j < L.length && L[j].along - a.along < 1.8; j++) { const b = L[j], B = b._route!; if (A.r !== B.r || !A.o.height !== !B.o.height) continue; const da = b.along - a.along, need = R(a) + R(b), v = (e: Entity) => e.haste * e._slow * (e._route!.o.speed ?? 1), passes = !a.is('boss') && v(a) > v(b) * 1.08, near = da * (passes ? 0.65 : 1); if (near >= need) continue; const gap = Math.sqrt(need * need - near * near) - Math.abs(B.o.side! - A.o.side!); if (gap <= 0) continue
      // The quicker one gives way, to the side with more room; equals only drift apart.
      const last = passes || b.is('boss'), M = last ? A : B, still = (last ? B : A).o.side!, ds = M.o.side! - still, to = passes && Math.abs(ds) < 0.35 ? (still > 0 ? -1 : 1) : ds ? Math.sign(ds) : a.id < b.id ? 1 : -1; M.o.side = clamp(M.o.side! + to * Math.min(gap, (passes ? 1.8 : 0.4) * dt), -0.6, 0.6) } }
  }
  private tick(dt: number) {
    const g = this.g; if (this.ended) return; this.rest = Math.max(0, this.rest - dt); if (this.foes.some((e) => !e.alive)) this.foes = this.foes.filter((e) => e.alive)
    this.abreast(dt); for (const f of this.foes) { const i = this.roads.indexOf((f as any)._route?.r); if (i < 0 || f.along >= this.to[i]) this.leak(f); if (this.ended) return } while (this.todo.length && this.todo[0].at <= g.time) { const x = this.todo.shift()!; this.spawn(x.kind, x.road, this.from[x.road], x.hp) }
    for (const e of this.foes) { const h = this.kinds[e.data.kind].heals; if (!h) continue; const w = e.data.$heal = (e.data.$heal ?? 1) - dt; if (w > 0) continue; e.data.$heal = 1; let any = false; for (const x of this.foes) if (x !== e && x.alive && x.hp < x.maxHp && e.dist(x) < h[0]) { x.heal(h[1] * this.k.hp); g.fx('heal', x, { scale: 0.4, sfx: false, light: false }); any = true } if (any) g.fx('pulse', e, { color: '#7fe07a', scale: h[0] / 7, sfx: false, shake: false, light: false }) }
    if (g.demo) { if (!this.todo.length && this.foes.length < 6) { this.n = this.n % this.waves.length; this.begin() } return }
    if (!this.todo.length && !this.foes.length && !this.clear) { this.clear = true; if (this.n >= this.waves.length) { this.hold(); return } const help = Math.min(80, Math.round(this.cost * (this.o.relief ?? this.k.relief))), gift = 8 + this.n * 2 + help; this.cost = 0; this.pay(gift, this.keep?.pos); g.emit('wave_clear', this.n); g.hud.toast(help ? t`Wave ${this.n} held · +${gift} to repair` /* so many coins */ : t`Wave ${this.n} held · +${gift}` /* so many coins */, { kind: 'good', icon: 'flag', seconds: 2 }); g.sfx('cheer', { volume: 0.25 }); g.music?.mood?.(0.12); this.next = this.o.calm ?? 16; if (this.o.onClear) guard('g.siege onClear', () => this.o.onClear!(this.n)) }
    // The first wave waits until something is built, but not for ever.
    if (this.n === 0 && this.next === Infinity) { this.open += dt; const built = !g.builders.length || g.builders.some((b) => b.built.length); if (built || this.open > 60) this.next = built ? 45 : 5 /* time to read and to build a second one; the button calls it sooner */; if (built && this.stepsTo(this.gates[0]) && !g.save.$gate) void g.hud.hint(this.gates.length > 1 ? t`Choose a purple gate to start the wave` : t`Choose the purple gate to start the wave`, { done: () => this.n > 0 }) } if (this.next < Infinity && this.clear) { this.next -= dt; if (this.next <= 0) this.begin() }
    if (g.inputs.index.has('skip')) for (const p of g.players) if (!p.bot && p.input.pressed('skip')) this.call(); if (g.inputs.index.has('speed') && g.input.pressed('speed')) g.speed = g.speed > 1 ? 1 : 2
  }
  /** The last wave is beaten: a moment of joy, then the panel. */
  private hold() {
    const g = this.g, k = this.keep?.pos; this.ended = true; g.emit('wave_clear', this.n); g.emit('waves_done'); if (g.challenge) { g.win(); return } g.music?.mood?.(0); g.speed = 1; g.sfx('cheer'); if (!g.net?.enabled) g.slowmo(0.35, 0.8); g.hud.banner(t`Held!` /* large: the castle still stands */, t`${g.state.lives} of ${this.most} left` /* lives */); for (let i = 0; i < 5; i++) g.after(i * 0.35, () => { if (k) g.fx('fireworks', [k.x + g.range(-3, 3), 3.4, k.z + g.range(-2, 2)], { scale: 0.55 }) })
    g.after(2.6, () => { if (this.o.onWin) { guard('g.siege onWin', () => this.o.onWin!()); return } const part = g.state.lives / this.most; g.win({ text: part >= 0.9 ? t`Hardly anybody got through.` : this.advice(), stars: part >= 0.9 ? 3 : part >= 0.5 ? 2 : 1, stats: { [t`Lives` /* how many are left */]: `${num(g.state.lives)} / ${num(this.most)}`, [t`Beaten` /* how many foes */]: this.beaten, ...this.finest() } }) })
  }
  private fall() {
    const g = this.g, k = this.keep; this.ended = true; this.todo = []; if (g.challenge) { g.lose(); return } g.speed = 1; g.music?.mood?.(0); if (k) { g.fx('explosion', k.pos, { scale: 0.9 }); g.after(0.4, () => { g.fx('explosion_small', [k.pos.x + 0.5, 1, k.pos.z], { scale: 1.2 }); g.fx('smoke', k, { scale: 0.7, seconds: 6 }) }); g.tween(k.scale, { y: 0.45 }, 0.9, { ease: 'in' }) } g.hud.banner(t`The keep has fallen` /* large: the castle that had to be held */, t`Wave ${this.n} of ${this.waves.length}`)
    g.after(2.4, () => { if (this.o.onLose) guard('g.siege onLose', () => this.o.onLose!()); else g.lose({ text: this.advice(), stats: { [t`Wave` /* which one was reached */]: `${num(this.n)} / ${num(this.waves.length)}`, [t`Beaten`]: this.beaten, ...this.finest() } }) })
  }
  /** The tower that did most, and the longest row, for the panel at the end. */
  private finest() { const all = this.g.builders.flatMap((b) => b.built.filter((t) => t.gun).map((t) => ({ name: b.kinds[t.kind].label, n: t.gun!.total }))).sort((a, b) => b.n - a.n), out: Record<string, string | number> = {}; if (all[0]?.n) out[t`Best tower` /* the one that did most */] = all[0].name; if (this.fray.best > 2) out[t`Longest row` /* how many foes fell one right after the other */] = this.fray.best; return out }
  /** What the player might try: who got through, what helps against them, and what was left undone. */
  private advice() {
    let worst = '', most = 0; for (const [k, t] of Object.entries(this.tally)) if (t.leaked * this.kinds[k].harm > most) { most = t.leaked * this.kinds[k].harm; worst = k } const f = this.kinds[worst], b = this.g.builders[0], left = b ? this.g.state[b.purse] as number : 0; if (!f) return t`Build more, and upgrade what stands in a bend.`
    // The tower they fear, if this game has one and few were built.
    const fear: string[] = f.fly ? ['archer', 'tesla', 'ballista'] : f.armour >= 0.4 ? ['mage', 'tesla', 'fire'] : f.speed >= 1.9 ? ['frost', 'tesla'] : f.hp < 25 || f.splits ? ['cannon', 'mortar', 'fire'] : ['ballista', 'mage', 'frost'], kind = b && fear.map((n) => Object.values(b.kinds).find((k) => k.like === n && b.built.filter((t) => t.kind === k.id).length < 2)).find(Boolean)
    const more = left >= 120 ? t.n(Math.round(left), { one: '{count} coin was left: spend it.', other: '{count} coins were left: spend them.' }) : kind ? t`Try more of: ${kind.label}, where the road bends.` : b && b.built.every((x) => x.stage < 2) ? t`Raise a tower before you build the next one.` /* makes one stronger that stands already */ : ''; return `${t`Most got through: ${f.label}.` /* a kind of foe */} ${more || shown(f.text)}`
  }

  // ---- what stands there ----
  private gate(r: Route, d: number): Entity {
    const g = this.g; r.at(d, _at); const e = g.model((m) => { lean(m, g.render.quality.name === 'low'); m.paint('#5b5566', 'stone'); m.both(() => { m.box(0.34, 1.5, 0.4, 0.05).at(0.86, 0.75); m.cone(0.2, 0.55, 5).at(0.86, 1.75).to('#8a8296'); m.rock(0.5, 0.36).at(1.08, 0.1, 0.2) }); m.box(2.05, 0.34, 0.42, 0.06).at(0, 1.55); m.paint('#8a8296', 'stone'); m.box(0.5, 0.42, 0.3, 0.1).at(0, 1.85); m.paint('#ff4a3a', 'neon'); m.both(() => m.ball(0.055, 8).at(0.11, 1.87, 0.16)); m.paint('#8f3bff', 'glow'); m.box(1.36, 1.36, 0.05, 0.01).at(0, 0.7, -0.05) }, { shape: 'none' }).put({ pos: [_at.pos.x, _at.pos.y, _at.pos.z], rot: yawOf(_at.dir.x, _at.dir.z), body: 'none', tag: 'gate' }); e.data.radius = 1.05; e.data.$run = () => { if (this.call()) g.save.$gate = 1 }; e.data.$can = () => this.ready; return e
  }
  private castle(r: Route, d: number, craft?: any): Entity {
    const g = this.g, c = craft ?? { style: 'toy', wall: '#f6ead0', beam: '#7a5236', roofs: ['#3f7fc8'], stone: '#c9c2b4', wood: '#a87a4c', straw: '#e6c35c' }; r.at(d, _at); const e = g.model((m) => { castle(lean(m, g.render.quality.name === 'low'), c, '#3f7fc8') }, { shape: 'none' }).put({ pos: [_at.pos.x, _at.pos.y, _at.pos.z], rot: yawOf(-_at.dir.x, -_at.dir.z) + Math.PI, scale: 1.12, body: 'none', tag: 'keep' }); e.data.radius = 1.1; g.boards?.[0]?.life?.flags([[_at.pos.x + 0.02, _at.pos.z + 0.3]], 2.3, '#3f7fc8'); return e
  }

  // ---- what is shown ----
  /** Will a controller come to this? It goes from thing to thing and never to the buttons at the top, but gate and castle do the same. */
  private stepsTo(e?: Entity) { const g = this.g; return !!e && g.player.device === 'gamepad' && g.inputs.index.has('confirm') && g._pickers.some((p) => p.list().includes(e)) }
  private display() {
    const g = this.g; g.hud.count('lives', { value: () => g.state.lives, icon: 'heart', color: '#ff6a5a' }); this.card = g.hud.html('siege', '', { at: 'top', plate: false }); this.card.classList.add('geco-siege'); styles('geco-siege', CARD);
    const open = () => !g.demo && !g.ui.nav.layers.some((l) => !l.loose && !l.light) /* an open ring takes none of these keys */, key = (e: KeyboardEvent) => { if (e.code === 'KeyF' && !e.repeat && open() && !g.inputs.actions.some((a) => a.keys.includes('KeyF'))) g.net.send('siege_speed'); if (e.code === 'KeyN' && !e.repeat && open() && !g.inputs.actions.some((a) => a.keys.includes('KeyN'))) g.net.send('siege_call'); if (this.o.power && e.code === 'KeyB' && !e.repeat && open() && !g.inputs.actions.some((a) => a.keys.includes('KeyB'))) g.net.send('siege_power') }; addEventListener('keydown', key); g.onEnd(() => removeEventListener('keydown', key))
    g.ui.lore.set('siege:lives', { title: t`Lives`, text: t`Every foe that reaches the end takes some. At none, all is lost.`, art: iconSvg(g, 'heart') } as any); g.after(0.1, () => { for (const b of g.builders) { g.ui.lore.set('siege:money', { title: t`Coins` /* the money of the game */, text: t`For every foe beaten, every wave held, and more for a wave called early.`, art: iconSvg(g, b.o.coin ?? 'coin') } as any); for (const k of Object.values(b.kinds)) if (k.text) g.ui.lore.set(`siege:${k.id}`, { title: k.label, text: k.text, model: b.face(k.id), color: k.color } as any) } })
    g.after(0.8, () => { const b = g.builders[0]; if (b && !b.built.length && !visit(g).$built) { void g.hud.hint(g.ui.touch ? t`Tap a stone ring and build a tower` : t`Choose a stone ring and build a tower`, { done: () => b.built.length > 0 }).then(() => { visit(g).$built = true }) } })
  }
  private face(k: string): string { const f = this.kinds[k], m = f.model, g = this.g; if (f.make || (typeof m === 'string' && g.assets.has('model', m))) return ''; try { const look = typeof m === 'string' ? { kind: m } : m; return `<img src="${g.portrait({ ...look, ...(f.tint ? { color: f.color } : {}) } as any, { size: 96, view: 'face' })}" alt="">` } catch { return '' } }
  private paint() {
    const { g, card } = this; if (!card) return; const w = this.waves[this.n], calm = this.ready, boss = this.foes.find((e) => e.alive && this.kinds[e.data.kind].boss), quick = !g.inputs.index.has('speed'); this.marks.chief = boss; const key = `${this.n}/${calm}/${this.waves.length}/${boss?.id ?? ''}`
    if (key !== this.shown) {
      this.shown = key; const cap = (k: string) => g.ui.touch ? '' : `<kbd>${k}</kbd>`, sum = new Map<string, number>(); if (w) for (const [k, c] of w.foes) sum.set(k, (sum.get(k) ?? 0) + c)
      card.innerHTML = `<div class="ui-w"><b>${esc(this.n ? t`Wave ${this.n}` : t`Ready?` /* before the first wave of foes */)}</b><small>${esc(t`of ${this.waves.length}` /* small, below "Wave 3": of 10 */)}</small></div>${boss ? `<div class="ui-b" style="--c:${this.kinds[boss.data.kind].color}"><em>${this.face(boss.data.kind) || signSvg('boss')}</em><div><b>${esc(this.kinds[boss.data.kind].label)}</b><q><i></i></q></div></div>` : ''}${calm && w ? `<div class="ui-n">${[...sum].slice(0, 4).map(([k, c]) => { const f = this.kinds[k]; return `<span title="${esc(f.label)}: ${esc(f.text)}" class="${this.met.has(k) ? '' : 'ui-new'}" style="--c:${f.color}"><em>${this.face(k) || iconSvg(g, 'flag')}</em><i>${num(c)}</i>${f.signs[0] ? `<u>${signSvg(f.signs[0])}</u>` : ''}</span>` }).join('')}</div><button data-f type="button" aria-label="${esc(t`Call the next wave`)}"><s></s><b>${esc(this.n ? t`Call` /* button: the next wave of foes comes now */ : t`Start` /* button: the first wave of foes comes */)}</b><small></small>${cap('N')}</button>` : ''}${this.o.power ? `<button data-f type="button" class="ui-p" aria-label="${esc(this.o.power.label)}" title="${esc(this.o.power.label)}"><s></s>${iconSvg(g, this.o.power.icon)}${cap('B')}</button>` : ''}${quick ? `<button data-f type="button" class="ui-p ui-v" aria-label="${esc(t`Faster`)}" title="${esc(t`Faster` /* button: the game runs at double speed */)}"><s></s><b></b>${cap('F')}</button>` : ''}`; this.pace = 0
      card.querySelector('.ui-v')?.addEventListener('pick', () => { g.net.send('siege_speed') }); card.querySelector('button:not(.ui-p)')?.addEventListener('pick', () => { g.net.send('siege_call') }); card.querySelector('.ui-p:not(.ui-v)')?.addEventListener('pick', () => { g.net.send('siege_power') })
    }
    if (boss) { const bar = card.querySelector<HTMLElement>('.ui-b i'); if (bar) bar.style.transform = `scaleX(${clamp(boss.hp / boss.maxHp).toFixed(3)})` } if (quick && this.pace !== g.speed) { this.pace = g.speed; const v = card.querySelector<HTMLElement>('.ui-v')!; v.classList.toggle('ui-slow', g.speed <= 1); v.querySelector('b')!.textContent = `${g.speed}×` }
    const q = card.querySelector<HTMLElement>('.ui-p:not(.ui-v)'); if (q) { q.classList.toggle('ui-wait', this.rest > 0); q.querySelector<HTMLElement>('s')!.style.transform = `scaleX(${(1 - this.rest / (this.o.power!.every ?? 40)).toFixed(3)})` } const b = card.querySelector<HTMLElement>('button:not(.ui-p)'); if (b) { const small = b.querySelector('small')!, seconds = this.next < 1e6 ? Math.ceil(this.next) : 0, text = this.next < 1e6 ? this.bonus ? `+${num(this.bonus)}` : t`${seconds} s` /* seconds */ : ''; if (small.textContent !== text) small.textContent = text; b.querySelector<HTMLElement>('s')!.style.transform = `scaleX(${this.next < 1e6 ? clamp(this.next / (this.n ? this.o.calm ?? 16 : 10)).toFixed(3) : 1})` }
  }
  private hand = -9
  /** Leans in where something happens, and lets go as soon as the player looks for himself. */
  private look(dt: number) {
    const v = this.view, g = this.g, rig = g.camera; if (!v || !(rig.target instanceof Vector3) || rig.mode !== 'top') return; const t = rig.target, now = [t.x, t.z, rig.distance], H = g.render.height, small = H < 500 || g.render.width / H < 0.85
    if (now.some((x, i) => Math.abs(x - this.was[i]) > 0.02) && this.was[2]) this.free = this.clock + 7; this.was = now; if (g.players.some((p) => choosing(p))) return /* a ring is open: nothing moves under it */; if (this.clock - this.hand < 1.2) return // nor under a pointer that is on its way
    const L = this.foes, boss = L.find((e) => this.kinds[e.data.kind].boss), one = !this.todo.length && L.length === 1 && !this.clear && this.waves[this.n - 1]?.foes.reduce((s, f) => s + f[1], 0) > 3 ? L[0] : undefined, held = this.clock < this.free || this.ended, spot = g.time < this.gazes
    // The crowd: as near as all of them fit with some road around them.
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const e of L) { const p = e._ob.position; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z) } const W = g.render.width / H, T = rig.distance * Math.tan((rig.o.fov ?? 36) * (W < 1 ? Math.min(1.45, 1 + (1 - W) * 0.75) : 1) * Math.PI / 360), round = Math.abs(Math.sin(rig.yaw)) > 0.7, wide = (round ? z1 - z0 : x1 - x0) / 2, deep = (round ? x1 - x0 : z1 - z0) / 2, all = L.length ? clamp(Math.max(wide / (T * W) + 0.46, deep * Math.sin(rig.pitch) / T + 0.42), small ? 0.66 : 0.74, 1) : 1; _c.set((x0 + x1) / 2, 0, (z0 + z1) / 2)
    const [e, share, near] = spot ? [this.gazed, 0.6, 0.74] as const : held ? [undefined, 0, 1] as const : boss && g.time < this.guest ? [boss._ob.position, 0.85, 0.5] as const : one ? [one._ob.position, 0.6, this.n === this.waves.length ? 0.6 : 0.7] as const : boss && small ? [boss._ob.position, 0.5, 0.74] as const : L.length ? [_c, (1 - all) * 1.4, all] as const : [undefined, 0, 1] as const
    const quick = g.time < this.guest ? 3.2 : 1.1; if (e) { const p = e; if (v.share < 0.03) v.look.copy(p); else v.look.set(damp(v.look.x, p.x, quick * 1.6, dt), 0, damp(v.look.z, p.z, quick * 1.6, dt)) } v.share = damp(v.share, share, quick, dt); this.near = damp(this.near, near, quick, dt); v.distance = rig.distance * this.near
  }
  private frame(dt: number) { this.grow();
    const g = this.g, own = 0.1 + Math.min(0.5, g.sky.now.dark * 0.7); for (const e of this.foes) (e as any)._shine?.(own); this.marks.frame(dt); this.fray.frame(dt); this.paint(); this.look(dt); this.clock += dt; this.shake = Math.max(0, this.shake - dt * 3); if (this.keep && this.shake > 0) { const s = this.keep._ob; s.position.x = this.keep.pos.x + Math.sin(this.clock * 60) * this.shake * 0.05 }
    // While it is calm, arrows run along the roads the next wave takes.
    const show = this.ready && !g.over && !g.demo && this.foes.length === 0; if (!this.arrows) { const s = new Shape(); s.moveTo(-0.26, -0.16); s.lineTo(0, 0.1); s.lineTo(0.26, -0.16); s.lineTo(0.26, 0.04); s.lineTo(0, 0.3); s.lineTo(-0.26, 0.04); s.closePath(); const m = this.arrows = new InstancedMesh(new ShapeGeometry(s).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: toColor('#fff3c4'), transparent: true, opacity: 0.6, depthWrite: false, side: 2, toneMapped: false }), 60); m.frustumCulled = false; m.renderOrder = 1; m.name = 'arrows'; m.userData.noCollide = m.userData.noRoof = true; Object.assign(m, { rests: true }); g.scene.add(m) }
    const m = this.arrows; m.visible = show; if (!show) return; let n = 0; const road = this.waves[this.n]?.road; this.roads.forEach((r, i) => { if (road !== undefined && road !== i) return; const a = this.from[i], b = this.to[i], gap = 1.7; for (let d = a + (this.clock * 1.1) % gap; d < b && n < 60; d += gap) { r.at(d, _at); if (road === undefined && this.roads.some((o, k) => k < i && o.near(_at.pos).dist < 0.5)) continue; const k = clamp(Math.min(d - a, b - d) / 1.4); m.setMatrixAt(n++, _m.compose(_p.copy(_at.pos).setY(_at.pos.y + 0.05), _q.setFromAxisAngle(UP, yawOf(_at.dir.x, _at.dir.z)), _s.setScalar(k * 0.8))) } }); m.count = n; m.instanceMatrix.needsUpdate = true
  }
}
const _c = new Vector3(), _m = new Matrix4(), _p = new Vector3(), _q = new Quaternion(), _s = new Vector3(), UP = new Vector3(0, 1, 0)
/** What the menu's own setting for it says, if there is one. */
function asked(g: Game) { const k = Object.keys((g.ui as any)?.shell?.o?.options ?? {}).find((x) => /difficult|challenge|hardness/i.test(x)); return k ? g.option(k) : undefined }
/** Reads a difficulty in whatever words the menu uses. */
export function levelOf(v: any): 'easy' | 'normal' | 'hard' { const s = String(v ?? '').toLowerCase(); return /easy|gentle|calm|relax|story|casual|leicht|soft|beginner|cosy/.test(s) ? 'easy' : /hard|brutal|expert|veteran|master|night|schwer|insane|hero/.test(s) ? 'hard' : 'normal' }
const CARD = `.ui-html.geco-siege{display:flex;align-items:center;gap:calc(10px*var(--g-u));padding:calc(5px*var(--g-u)) calc(7px*var(--g-u)) calc(5px*var(--g-u)) calc(14px*var(--g-u));border-radius:calc(var(--g-round)*.7 + 6px*var(--g-u));background:var(--g-paper,#1c2430);color:var(--g-ink,#fff);box-shadow:0 calc(3px*var(--g-u)) calc(10px*var(--g-u)) #0005;font-family:var(--g-font);text-shadow:none}
.geco-siege .ui-w{line-height:1.05;white-space:nowrap}.geco-siege .ui-w b{display:block;font-size:max(14px,calc(18px*var(--g-u)));font-weight:800}.geco-siege .ui-w small{font-size:max(12px,calc(13px*var(--g-u)));opacity:.75}
.geco-siege .ui-n{display:flex;gap:calc(7px*var(--g-u))}.geco-siege .ui-n span{position:relative;width:calc(44px*var(--g-u));height:calc(44px*var(--g-u))}.geco-siege .ui-n em{display:block;width:100%;height:100%;border-radius:50%;overflow:hidden;background:#2a3040;box-shadow:inset 0 0 0 calc(2.5px*var(--g-u)) var(--c),0 0 0 calc(2.5px*var(--g-u)) var(--c)}.geco-siege .ui-n img{width:100%;height:100%;display:block}.geco-siege .ui-n em>svg{width:60%;height:60%;margin:20%;color:#fff}
.geco-siege .ui-n i{position:absolute;right:calc(-5px*var(--g-u));bottom:calc(-4px*var(--g-u));font:800 max(13px,calc(15px*var(--g-u)))/1 var(--g-font);font-style:normal;background:#10141c;color:#fff;border-radius:99px;padding:calc(2.5px*var(--g-u)) calc(6px*var(--g-u))}.geco-siege .ui-n u{position:absolute;left:calc(-5px*var(--g-u));top:calc(-4px*var(--g-u));width:calc(20px*var(--g-u));height:calc(20px*var(--g-u));border-radius:50%;background:#161b25;display:grid;place-items:center}.geco-siege .ui-n u svg{width:66%;height:66%}
.geco-siege .ui-n .ui-new::after{content:'';position:absolute;inset:calc(-6px*var(--g-u));border-radius:50%;border:calc(2px*var(--g-u)) solid var(--c);animation:geco-new 1.2s infinite ease-out}@keyframes geco-new{from{transform:scale(.85);opacity:1}to{transform:scale(1.25);opacity:0}}
.geco-siege button{position:relative;overflow:hidden;border:0;font:inherit;color:var(--g-accent-ink,#221a00);background:var(--g-accent-dark,#c79a20);min-width:calc(74px*var(--g-u));height:calc(46px*var(--g-u));border-radius:calc(10px*var(--g-u));padding:0 calc(14px*var(--g-u));display:grid;align-content:center;justify-items:center}.geco-siege button s{position:absolute;inset:0;background:var(--g-accent,#ffd34d);transform-origin:0 50%}.geco-siege button b,.geco-siege button small{position:relative;line-height:1.05}.geco-siege button b{font-size:max(14px,calc(17px*var(--g-u)));font-weight:800}.geco-siege button small{font-size:max(12px,calc(13px*var(--g-u)));font-weight:700}.geco-siege button small:empty{display:none}.geco-siege button.ui-p{min-width:calc(46px*var(--g-u));padding:0}.geco-siege button.ui-p svg{position:relative;width:calc(27px*var(--g-u));height:calc(27px*var(--g-u))}.geco-siege kbd{position:absolute;right:calc(4px*var(--g-u));bottom:calc(3px*var(--g-u));font:800 max(10px,calc(10px*var(--g-u)))/1 var(--g-font);opacity:.75}.geco-siege button.ui-p.ui-wait{filter:saturate(.35) brightness(.85)}.geco-siege button.ui-v b{font-size:max(14px,calc(16px*var(--g-u)))}.geco-siege button.ui-slow s{opacity:.35}.geco-siege .ui-b{display:flex;align-items:center;gap:calc(8px*var(--g-u))}.geco-siege .ui-b em{width:calc(46px*var(--g-u));height:calc(46px*var(--g-u));border-radius:50%;overflow:hidden;background:#2a3040;box-shadow:0 0 0 calc(3px*var(--g-u)) var(--c)}.geco-siege .ui-b img,.geco-siege .ui-b svg{width:100%;height:100%;display:block}.geco-siege .ui-b b{display:block;font-size:max(14px,calc(16px*var(--g-u)));font-weight:800;white-space:nowrap}.geco-siege .ui-b q{quotes:none;display:block;margin-top:calc(3px*var(--g-u));width:calc(170px*var(--g-u));height:calc(12px*var(--g-u));border-radius:99px;background:#10141c;overflow:hidden;box-shadow:0 0 0 calc(2px*var(--g-u)) #10141c}.geco-siege .ui-b i{display:block;height:100%;background:var(--c);transform-origin:0 50%;border-radius:99px}.geco-siege button:active{transform:scale(.95)}
.ui-root.ui-tall .geco-siege{gap:calc(8px*var(--g-u));padding-left:calc(10px*var(--g-u))}.ui-root.ui-tall .geco-siege .ui-b q{width:calc(110px*var(--g-u))}.ui-root.ui-tall .geco-siege .ui-n span{width:calc(36px*var(--g-u));height:calc(36px*var(--g-u))}`
declare module '../game' { interface Game { /** Waves of foes that march along the roads of a board, with pictures of who comes next, a button to call them early, bosses, a castle to defend, winning and losing: g.siege({ waves: ['8 grunt', '6 grunt, 4 runner', '1 warlord'] }). */ siege(o?: SiegeOptions): Siege; /** @internal */ sieges: Siege[]; /** @internal */ boards: import('../world/board').Board[] } }
export function installSiege(g: Game) { g.sieges = []; g.siege = (o = {}) => new Siege(g, check(o, 'SiegeOptions', 'g.siege') as SiegeOptions) }
