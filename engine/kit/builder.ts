// Building and upgrading at places: prices, the ring of choices, scaffolding and dust, towers that aim, recoil and grow, selling.
import { Mesh, Object3D, SphereGeometry, Vector3 } from 'three'
import type { Game } from '../game'
import type { Player } from '../input/input'
import type { Turret, TurretOptions } from './defense'
import { Entity } from '../core/entity'
import { check, fail, guard, suggest, warn } from '../core/errors'
import { clamp, damp, dampAngle, fxRng, toVec, yawOf, type Place } from '../core/math'
import { iconSvg } from '../ui/icons'
import { Sculpture } from '../render/sculpt'
import { Grid } from './grid'
import type { Picker, WheelItem } from './choose'
import { lean } from '../world/hamlet'
import { STEPS, TOWERS, towerModel, type TowerName, type TowerPreset } from './towers'

export type BuildModel = string | Sculpture | (() => any)
export interface BuildStageOptions {
  /** Price of this step. */ cost?: number
  /** What gets better. Default: written from the numbers that change. */ text?: string
  /** What changes about its turret. */ turret?: Partial<TurretOptions>
  /** Money it earns: [amount, seconds]. */ earns?: [number, number]
  /** Its look from now on. */ model?: BuildModel
}
export interface BuildKindOptions {
  /** One of the ready towers, with its looks, stages, shots and numbers: archer cannon mage frost ballista tesla mortar fire mint banner. Default: the key, if it is one of these names. */ like?: TowerName
  label?: string
  /** One line of what it does. */ text?: string
  icon?: string
  cost?: number
  /** Colour of its roofs, flags and shots. */ color?: string
  /** What it looks like: a library name, a g.model, or for each stage: (stage) => model. Later stages of a single model get a plinth, pennants and gold. */ model?: BuildModel | ((stage: number) => BuildModel)
  /** It shoots: options of entity.turret(). */ turret?: Partial<TurretOptions>
  /** The steps it can be raised by. [] for none. */ stages?: BuildStageOptions[]
  /** Money it earns: [amount, seconds]. */ earns?: [number, number]
  /** Turrets near it shoot faster: [metres, times]. */ helps?: [number, number]
  /** Why it cannot be built now, or nothing: () => wave < 3 ? 'From wave 3' : undefined. */ needs?: () => string | undefined | false
  /** Seconds to build it. Default 0.9. */ seconds?: number
  /** Your own values, copied to building.data. */ data?: Record<string, any>
}
export interface BuilderOptions {
  /** Where one may build: a tag, a list of entities, or a g.grid. Default 'plot', as g.board({ plots }) makes them. */ on?: string | Entity[] | Grid
  /** What can be built, by name: { archer: {}, wall: { label: 'Wall', model: 'fence', cost: 10 } }. */ kinds: Record<string, BuildKindOptions>
  /** Name in g.state of the money. Default 'gold'. */ purse?: string
  /** Icon of the money. Default 'coin'. */ coin?: string
  /** Part of the price that selling gives back. Default 0.7; false: nothing can be sold. */ refund?: number | false
  /** May this be built here? Return a text to say why not. */ can?: (site: any, id: string, player: Player) => boolean | string
  /** Something was built, or raised by a stage. */ onBuild?: (building: Built, player?: Player) => void
  /** Something was sold. */ onSell?: (building: Built, player?: Player) => void
  /** false: no counter for the money on the display. */ hud?: boolean
}
interface Stage { cost: number; text?: string; turret?: Partial<TurretOptions>; earns?: [number, number]; helps?: [number, number]; make: () => Object3D | BuildModel; tall: number }
interface Kind { id: string; label: string; text: string; icon?: string; color: string; like?: TowerName; o: BuildKindOptions; stages: Stage[] }
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI']
const _v = new Vector3()

/** Something that was built. */
export class Built extends Entity {
  /** Which kind, by its name in kinds. */ kind = ''
  /** 1 when new, higher after each step. */ stage = 1
  /** All that was paid for it. */ spent = 0
  /** True once the scaffolding is gone. */ ready = false
  /** What it shoots with, if it does. */ gun?: Turret
  /** @internal */ site!: object; /** @internal */ due = 0; /** @internal */ born = 0; /** @internal */ kick = 0; /** @internal */ body3?: Object3D; /** @internal */ limbs: Record<string, Object3D | undefined> = {}; /** @internal */ rest: Record<string, number> = {}; /** @internal */ scaffold?: Object3D; /** @internal */ wait = 0; /** @internal */ look = 0; /** @internal */ tallNow = 1.6
}
/** Everything about building in one scene. */
export class Builder {
  readonly kinds: Record<string, Kind> = {}; /** Everything that stands. */ readonly built: Built[] = []
  /** Set false while nobody may build. */ enabled = true
  private at = new Map<object, Built>(); private picker?: Picker; private coins?: Coins; readonly purse: string
  constructor(readonly g: Game, readonly o: BuilderOptions) {
    this.purse = o.purse ?? 'gold'; if (typeof g.state[this.purse] !== 'number') g.state[this.purse] = 150; const ids = Object.keys(o.kinds ?? {}); if (!ids.length) fail('g.builder() was given nothing to build.', "Example: g.builder({ kinds: { archer: {}, cannon: {}, frost: { cost: 60 } } }). Ready ones: " + Object.keys(TOWERS).join(', ') + '.')
    for (const id of ids) this.kinds[id] = this.read(id, check(o.kinds[id], 'BuildKindOptions', `g.builder kinds.${id}`) as BuildKindOptions); const on = o.on ?? 'plot'
    if (on instanceof Grid) { on.o.pick ??= (cell, p) => { void this.open(cell, p) } } else {
      const sites = () => (typeof on === 'string' ? g.all(on) : on) as Entity[]; if (typeof on === 'string' && !g.count(on)) warn(`g.builder(): nothing has the tag '${on}' yet, so there is nowhere to build.`, "Make the places first: g.board({ plots: [[-4, 2], …] }), or give on: a tag, a list or a grid.")
      this.picker = g.picker({ from: () => [...sites().filter((e) => !this.at.has(e)), ...this.built, ...g.all('gate').filter((e) => e.data.$can?.())], pick: (e, p) => { if (e.data.$run) e.data.$run(); else void this.open(e, p) }, reach: (e) => (e as Built).gun?.o.range })
    }
    if (o.hud !== false) { const el = g.hud.count(this.purse, { value: () => g.state[this.purse], icon: o.coin ?? 'coin' }); this.coins = new Coins(g, () => el, o.coin ?? 'coin') }
    g.update((dt) => this.tick(dt)); g.frame((dt) => this.frame(dt))
    // Behind the title some of it stands already, so that there is something to see.
    if (g.demo && !(on instanceof Grid)) g.after(0.05, () => { const all = Object.values(this.kinds), l = (typeof on === 'string' ? g.all(on) : on) as Entity[]; l.forEach((e, i) => { if (i % 4 === 3) return; const b = this.build(e, all[i % all.length].id, undefined, true); for (let k = 0; b && k < i % 3; k++) { b.ready = true; this.upgrade(b, undefined, true) } }) })
  }
  private read(id: string, k: BuildKindOptions): Kind {
    const name = k.like ?? (id in TOWERS ? id as TowerName : undefined); if (k.like && !(k.like in TOWERS)) fail(`g.builder kinds.${id}: there is no ready tower "${k.like}".`, suggest(k.like, Object.keys(TOWERS)) || `There are: ${Object.keys(TOWERS).join(', ')}.`)
    const T: TowerPreset | undefined = name && TOWERS[name], color = k.color ?? T?.color ?? '#d9583a', cost = k.cost ?? T?.cost ?? 50; if (!T && !k.model) fail(`g.builder kinds.${id} has no model.`, `Give it one: ${id}: { model: 'barrel', cost: 20 }, or like: 'archer'.`)
    const steps: BuildStageOptions[] = k.stages ?? (T ? [{}, {}] : []), all = [{} as BuildStageOptions, ...steps], g = this.g; let sum: Partial<TurretOptions> | undefined
    const stages = all.map((s, i): Stage => {
      if (i) check(s, 'BuildStageOptions', `g.builder kinds.${id}.stages[${i - 1}]`); const j = Math.min(i, 2), base = T?.turret?.[j]; sum = T?.turret || k.turret || s.turret || sum ? { ...sum, ...base, ...k.turret && i === 0 ? k.turret : k.turret && base ? scaled(k.turret, T!.turret![0], base) : {}, ...s.turret } : undefined
      const own = s.model ?? k.model, make = own ? () => { const m = typeof own === 'function' && !(own instanceof Sculpture) ? (own as any)(i + 1) : own; return m } : () => (sculpts(g).get(`${name}/${j + 1}/${color}`) ?? keep(g, `${name}/${j + 1}/${color}`, g.model((m) => towerModel(lean(m, g.render.quality.name === 'low'), name!, j + 1, color), { shape: 'none' })))
      return { cost: s.cost ?? Math.round(cost * (i ? STEPS[j] * (i > 2 ? 1.5 ** (i - 2) : 1) : 1) / 5) * 5, text: s.text, turret: sum && { ...sum }, earns: s.earns ?? k.earns ?? T?.earns?.[j], helps: k.helps ?? T?.helps?.[j], make, tall: T ? T.tall[j] : 1.4 }
    }); stages[0].cost = cost
    return { id, label: k.label ?? T?.label ?? id[0].toUpperCase() + id.slice(1).replace(/_/g, ' '), text: k.text ?? T?.text ?? '', icon: k.icon, color, like: name, o: k, stages }
  }
  /** What stands on a plot or cell. */
  on(site: any): Built | undefined { return site instanceof Built ? site : this.at.get(site) }
  /** Is there enough money? */ afford(cost: number) { return this.g.state[this.purse] >= cost }
  /** Price of the next step of a building, or undefined at the top. */ next(b: Built) { return this.kinds[b.kind].stages[b.stage]?.cost }
  /** Why this cannot be built here now, or ''. Money is not looked at. */
  refuses(site: any, id: string, p: Player = this.g.player): string { const k = this.kinds[id], no = k.o.needs?.(); if (no) return no; const c = this.o.can?.(site, id, p); return typeof c === 'string' ? c : c === false ? 'Not here' : '' }
  private spot(site: any, out: Vector3) { if (site instanceof Entity) return out.copy(site.pos).setY(site.pos.y + (site.data.top ?? 0)); return out.copy(site.pos ?? toVec(site as Place, _v)) }
  private stats(s: Stage) { const t = s.turret; return [t?.damage && `${Math.round(t.damage)} damage`, t?.range && `reach ${+t.range.toFixed(1)}`, s.earns && `+${s.earns[0]} every ${s.earns[1]} s`, s.helps && `${Math.round((s.helps[1] - 1) * 100)}% faster`].filter(Boolean).join(' · ') }
  private better(a: Stage, b: Stage) { const n = (x: number) => +x.toFixed(1), t = a.turret, u = b.turret, d = (w: string, x?: number, y?: number) => x && y && n(x) !== n(y) ? `${w} ${n(x)} → ${n(y)}` : ''; return [d('damage', t?.damage, u?.damage), d('per second', t?.rate, u?.rate), d('reach', t?.range, u?.range), d('coins', a.earns?.[0], b.earns?.[0]), a.helps && b.helps ? `${Math.round((b.helps[1] - 1) * 100)}% faster` : ''].filter(Boolean).slice(0, 3).join(' · ').replace(/^./, (c) => c.toUpperCase()) }
  /** Opens the ring for a plot, a cell or a building. The picker does this by itself. */
  async open(site: any, player?: Player): Promise<Built | undefined> {
    const g = this.g, p = player ?? g.player, b = this.on(site); if (!this.enabled || g.over) return; const money = () => g.state[this.purse] as number, coin = this.o.coin ?? 'coin'
    if (!b) {
      const id = await g.wheel(site instanceof Entity ? site : this.spot(site, new Vector3()), Object.values(this.kinds).map((k): WheelItem => ({ id: k.id, label: k.label, text: [k.text, this.stats(k.stages[0])].filter(Boolean).join(' '), icon: k.icon, model: k.icon && !k.like ? undefined : wheelModel(k.stages[0].make), cost: k.stages[0].cost, off: this.refuses(site, k.id, p) || undefined, reach: k.stages[0].turret?.range ?? k.stages[0].helps?.[0] })), { money, coin, player: p })
      return id ? this.build(site, id, p) : undefined
    }
    const k = this.kinds[b.kind], now = k.stages[b.stage - 1], next = k.stages[b.stage], back = this.worth(b), items: WheelItem[] = []
    if (next) items.push({ id: 'up', label: `${k.label} ${ROMAN[b.stage + 1] ?? b.stage + 1}`, text: next.text ?? this.better(now, next), model: wheelModel(next.make), ghost: false, cost: next.cost, off: b.ready ? undefined : 'Still building', reach: next.turret?.range ?? next.helps?.[0] })
    if (b.gun && !k.o.turret?.pick) items.push({ id: 'aim', label: `Aims at the ${AIM[b.gun.o.pick]}`, text: 'Press to change', icon: 'crosshair', reach: now.turret?.range })
    if (this.o.refund !== false) items.push({ id: 'sell', label: 'Sell', text: `Gives back ${back}.`, icon: 'coin', color: '#ffcf3f', cost: `+${back}`, hold: true }); if (!items.length) return b
    const id = await g.wheel(b, items, { money, coin, player: p, reach: now.turret?.range ?? now.helps?.[0], title: `${k.label} ${k.stages.length > 1 ? ROMAN[b.stage] ?? b.stage : ''}` }); if (!b.alive) return
    if (id === 'up') this.upgrade(b, p); else if (id === 'sell') this.sell(b, p); else if (id === 'aim') { const order = Object.keys(AIM) as (keyof typeof AIM)[]; b.gun!.o.pick = order[(order.indexOf(b.gun!.o.pick) + 1) % order.length]; g.hud.popup(b, `The ${AIM[b.gun!.o.pick]}`) } return b
  }
  /** Builds something and pays for it. Gives the building, or undefined if there is no room or money. */
  build(site: any, id: string, player?: Player, free = false): Built | undefined {
    const g = this.g, k = this.kinds[id]; if (!k) fail(`builder.build(): there is nothing called "${id}".`, suggest(id, Object.keys(this.kinds)) || `There are: ${Object.keys(this.kinds).join(', ')}.`); if (this.on(site) || (!free && (!this.afford(k.stages[0].cost) || this.refuses(site, id, player)))) return
    if (!free) this.pay(site, k.stages[0].cost); const pos = this.spot(site, new Vector3()), b = new Built(g, { pos: [pos.x, pos.y, pos.z], tag: ['building', id, ...(k.stages[0].turret ? ['tower'] : [])], name: k.label, data: { radius: site?.data?.radius ?? 0.8, ...k.o.data } } as any, new Object3D())
    b.kind = id; b.site = site; b.spent = free ? 0 : k.stages[0].cost; this.at.set(site, b); this.built.push(b); if (this.o.on instanceof Grid) site.piece = b; b.on('remove', () => this.gone(b)); this.raise(b, k.o.seconds ?? 0.9); this.o.onBuild?.(b, player); g.emit('build', b, player); return b
  }
  /** Raises a building by one stage and pays for it. */
  upgrade(b: Built, player?: Player, free = false): boolean { const cost = this.next(b); if (cost === undefined || !b.ready || !b.alive || (!free && !this.afford(cost))) return false; if (!free) { this.pay(b, cost); b.spent += cost } b.stage++; this.raise(b, 0.7); this.o.onBuild?.(b, player); this.g.emit('build', b, player); return true }
  /** What selling it brings. */ worth(b: Built) { return Math.round(b.spent * (this.o.refund === false ? 0 : this.o.refund ?? 0.7)) }
  /** Takes it down and gives money back. */
  sell(b: Built, player?: Player) { if (!b.alive) return; const back = this.worth(b), g = this.g; this.earn(back, b.pos); g.fx('dust', b.pos, { scale: 1.3 }); g.fx('debris', b.pos, { scale: 0.5 }); g.sfx('break_wood', { at: b, volume: 0.7 }); this.o.onSell?.(b, player); g.emit('sell', b, player); b.remove() }
  /** Adds money; the coins fly to the counter from a place. */
  earn(amount: number, from?: Place) { this.g.state[this.purse] += amount; if (from && amount > 0) this.coins?.fly(toVec(from, _v), amount) }
  private pay(site: any, cost: number) { const g = this.g; g.state[this.purse] -= cost; g.hud.popup(this.spot(site, new Vector3()).toArray() as any, `−${cost}`, { color: '#ffd84a' }) }
  private gone(b: Built) { const i = this.built.indexOf(b); if (i >= 0) this.built.splice(i, 1); this.at.delete(b.site); const s: any = b.site; if (s && s.piece === b) s.piece = undefined; b.scaffold?.removeFromParent(); this.lend() }
  /** Puts the look and the numbers of its stage in place, behind scaffolding. */
  private raise(b: Built, seconds: number) {
    const g = this.g, k = this.kinds[b.kind], s = k.stages[b.stage - 1]; b.ready = false; b.due = g.time + seconds; b.born = seconds; if (b.gun) b.gun.paused = true
    guard(`g.builder model of ${b.kind}`, () => this.dress(b, k, s)); b.scaffold?.removeFromParent(); const sc = b.scaffold = scaffold(g).copy(); sc.position.copy(b.pos); sc.scale.set(1, b.tallNow / 1.6, 1); g.scene.add(sc)
    g.fx('dust', b.pos, { scale: 1.4 }); for (const [t, p] of [[0.05, 1], [0.27, 1.1], [0.49, 0.95]]) if (t < seconds) g.after(t, () => { if (b.alive) g.sfx('impact_wood', { at: b, pitch: p * 1.25, volume: 0.55 }) })
    g.after(seconds, () => { if (!b.alive || b.due > g.time + 1e-6) return; b.ready = true; b.wait = s.earns?.[1] ?? 0; b.scaffold?.removeFromParent(); b.scaffold = undefined; b.look = 1; if (s.turret) this.arm(b, k, s); this.lend(); g.fx('sparkle', [b.pos.x, b.pos.y + b.tallNow * 0.7, b.pos.z], { color: k.color, scale: 1.2 }); g.fx('land', b.pos, { scale: 1.2 }); if (b.stage > 2) g.fx('stars', [b.pos.x, b.pos.y + b.tallNow, b.pos.z], { scale: 0.7 }); g.sfx(b.stage > 1 ? 'levelup' : 'unlock', { at: b, volume: 0.6, pitch: 0.9 + b.stage * 0.1 }) })
  }
  private dress(b: Built, k: Kind, s: Stage) {
    const g = this.g, made: any = s.make(), root: Object3D = made instanceof Sculpture ? made.copy() : typeof made === 'string' ? g.assets.model(made, `g.builder kinds.${k.id}.model`).root.clone(true) : (made?.object ?? made)
    if (!root?.isObject3D) fail(`g.builder kinds.${k.id}: the model function gave ${made === undefined ? 'nothing' : 'something that is no model'} back.`, 'Return a library name, a g.model or a three.js object: model: (stage) => towers[stage - 1].')
    if (b.body3) b.body3.removeFromParent(); b.body3 = root; b._ob.add(root); const L = b.limbs = {} as Built['limbs']; root.traverse((o) => { if (/_lod[1-9]$/.test(o.name)) o.visible = false; const m = o as Mesh; if (m.isMesh) m.castShadow = m.receiveShadow = true; if (/^(head|barrel|spin|float)$/.test(o.name)) L[o.name] ??= o }); if (L.head && L.barrel) { root.updateMatrixWorld(true); L.head.attach(L.barrel) }
    for (const n in L) b.rest[n + 'y'] = L[n]!.position.y, b.rest[n + 'z'] = L[n]!.position.z; b.tallNow = s.tall; if (!k.like && b.stage > 1 && !k.o.stages?.[b.stage - 2]?.model && typeof k.o.model !== 'function') root.add(adorn(g, b.stage, b.data.radius, k.color).copy())
  }
  private arm(b: Built, k: Kind, s: Stage) {
    const was = b.gun, o = { rate: 1, damage: 10, pick: 'first' as const, ...arsenal(this.g, k, b), ...s.turret, ...(was ? { pick: was.o.pick } : {}) } as TurretOptions; if (!o.range) fail(`g.builder kinds.${k.id}: its turret has no range.`, `Give metres: turret: { range: 5, rate: 1, damage: 10 }.`)
    b.gun = b.turret({ muzzle: [0, s.tall, 0], ...o, turns: o.turns ?? false }); if (was) b.gun.total = was.total; else b.on('fire', () => { b.kick = 1 }); return b.gun
  }
  /** War banners lend speed to the towers around them. */
  private lend() { for (const b of this.built) if (b.gun) { let k = 1; for (const h of this.built) { const s = this.kinds[h.kind].stages[h.stage - 1].helps; if (s && h.ready && h !== b && Math.hypot(h.pos.x - b.pos.x, h.pos.z - b.pos.z) <= s[0]) k = Math.max(k, s[1]) } b.gun.boost = k } }
  private tick(dt: number) { for (const b of this.built) { const e = this.kinds[b.kind].stages[b.stage - 1].earns; if (!e || !b.ready || this.g.over || this.idle?.()) continue; b.wait -= dt; if (b.wait <= 0) { b.wait += e[1]; this.earn(e[0], b.pos); b.kick = 0.7; this.g.hud.popup(b, `+${e[0]}`, { color: '#ffd84a' }) } } }
  /** @internal true while nothing is earned, such as before the first wave */ idle?: () => boolean
  /** How they move: rising, bouncing, turning to the foe, recoiling. Only looks. */
  private frame(dt: number) {
    const g = this.g, t = g.time; for (const b of this.built) {
      const r = b.body3; if (!r) continue; const L = b.limbs, up = b.ready ? 1 : clamp(1 - (b.due - t) / b.born); b.look = Math.max(0, b.look - dt * 1.5); b.kick = Math.max(0, b.kick - dt * 6.5)
      const hop = b.look > 0 ? Math.sin((1 - b.look) * 17) * b.look * 0.2 : 0, hit = b.kick * b.kick * 0.045, y = (b.ready ? 1 : 0.25 + 0.75 * up * up * (3 - 2 * up)) + hop - hit; r.scale.set(1 - hop * 0.5 + hit, y, 1 - hop * 0.5 + hit); if (!b.ready) r.position.x = Math.sin(t * 50) * 0.012; else r.position.x = 0
      const foe = b.gun?.target, turn = L.head ?? (b.gun && b.gun.o.turns === true ? r : undefined); if (turn && b.ready) { const want = foe?.alive ? yawOf(foe._ob.position.x - b.pos.x, foe._ob.position.z - b.pos.z) : Math.PI + Math.sin(t * 0.5 + b.id) * 0.7; turn.rotation.y = dampAngle(turn.rotation.y, want, foe ? 13 : 2.5, dt); if (L.head) { L.head.position.z = b.rest.headz - Math.cos(turn.rotation.y) * b.kick * 0.07; L.head.position.x = -Math.sin(turn.rotation.y) * b.kick * 0.07 } }
      if (L.barrel) L.barrel.position.z = b.rest.barrelz - b.kick * 0.16; if (L.spin) L.spin.rotation.y += dt * (0.9 + b.kick * 6); if (L.float) { L.float.position.y = b.rest.floaty + Math.sin(t * 2.2 + b.id) * 0.045; L.float.rotation.y = this.kinds[b.kind].like === 'banner' ? Math.sin(t * 1.7 + b.id) * 0.18 : t * 0.8; const s = 1 + b.kick * 0.55; L.float.scale.setScalar(damp(L.float.scale.x, s, 25, dt)) }
    }
    this.coins?.frame(dt)
  }
}
const AIM = { first: 'first in line', near: 'nearest', strong: 'strongest', weak: 'weakest' } as const
/** Your own numbers for the first stage carry over to the later ones in proportion. */
const scaled = (own: Partial<TurretOptions>, one: Partial<TurretOptions>, now: Partial<TurretOptions>) => { const out: any = { ...own }; for (const k of ['range', 'rate', 'damage'] as const) if (own[k] !== undefined && one[k]) out[k] = own[k]! * now[k]! / one[k]!; return out }
const made = new WeakMap<Game, { scene: string; map: Map<string, Sculpture> }>()
function sculpts(g: Game) { let m = made.get(g); const s = `${g.sceneName}/${g.seed}`; if (!m || m.scene !== s) made.set(g, m = { scene: s, map: new Map() }); return m.map }
const keep = (g: Game, k: string, s: Sculpture) => { sculpts(g).set(k, s); return s }
const wheelModel = (make: Stage['make']): WheelItem['model'] => { const m = make(); return m instanceof Sculpture || typeof m === 'string' ? m : () => make() }
const scaffold = (g: Game) => sculpts(g).get('$scaffold') ?? keep(g, '$scaffold', g.model((m) => { m.paint('#c9985a', 'wood'); m.around(4, 0.86, () => m.box(0.07, 1.75, 0.07, 0.01).at(0, 0.87)); for (const y of [0.5, 1.05, 1.6]) m.around(4, 0.61, () => m.box(1.25, 0.05, 0.08, 0.01).at(0, y)).turn(0, Math.PI / 4); m.around(4, 0.63, (i) => m.box(0.045, 1.35, 0.045, 0.01).turn(0, 0, i % 2 ? 0.7 : -0.7).at(0, 0.8)).turn(0, Math.PI / 4); m.paint('#e2b878', 'wood'); m.box(1.1, 0.04, 0.3, 0.01).at(0, 1.08, -0.66) }, { shape: 'none' }))
const adorn = (g: Game, stage: number, r: number, color: string) => sculpts(g).get(`$adorn${stage}/${color}/${r}`) ?? keep(g, `$adorn${stage}/${color}/${r}`, g.model((m) => { const R = r * 0.98; m.paint(stage > 2 ? '#cfcac0' : '#a79f93', 'stone'); m.cylinder(R, 0.14, { top: R * 0.94, sides: 20 }).at(0, 0.05); if (stage > 2) { m.paint('gold'); m.ring(R * 0.97, 0.03).at(0, 0.13) } m.around(stage > 2 ? 4 : 2, R * 0.9, () => { m.paint('#6b4526', 'wood'); m.cylinder(0.025, 0.75).at(0, 0.45); m.paint('gold'); m.ball(0.045, 8).at(0, 0.84); m.paint(color, 'cloth'); m.plate([[0, 0], [0.3, -0.09], [0, -0.2]], 0.02, 0).at(0.02, 0.8) }) }, { shape: 'none' }))

// ---- how the ready towers shoot ----
function arsenal(g: Game, k: Kind, b: Built): Partial<TurretOptions> {
  const ground = (e: any) => !e.is('flying'), S = b.stage, T = () => b.gun!, c = k.color
  switch (k.like) {
    case 'archer': return { shot: { speed: 21, r: 0.045, length: 0.8, color: '#ffe7ad', sfx: 'bow', fx: 'hit_spark', homing: 14 } }
    case 'mage': return { shot: { speed: 12, r: 0.13, color: c, sfx: 'magic', fx: 'hit_magic', kind: 'magic', homing: 14 } }
    case 'frost': return { shot: { speed: 14, r: 0.12, color: c, sfx: 'ice', fx: 'frost', kind: 'frost', homing: 14, afflict: ['slow', { seconds: 1.4 + S * 0.4 }] } }
    case 'ballista': return { pick: 'strong', shot: { speed: 34, r: 0.09, length: 1.6, color: '#fff0c8', sfx: 'bow', fx: 'hit_crit', kind: 'pierce', pierce: S - 1, homing: 20 } }
    case 'cannon': case 'mortar': return { can: ground, fire: (foe: any) => { const far = k.like === 'mortar', from = b.local(0, k.stages[S - 1].tall, 0), sec = Math.max(0.35, b.dist(foe) / (far ? 7 : 10)); g.fx('muzzle', from, { dir: foe.pos.clone().sub(from).normalize(), scale: far ? 1.1 : 0.9 }); g.sfx(far ? 'explosion_small' : 'shot_shotgun', { at: b, pitch: far ? 0.6 : 0.75, volume: 0.6 }); lob(g, from, foe, sec, far ? 3.4 : 1.1, 0.1 + S * 0.03, (at) => { g.explode(at, { r: far ? 1.7 + S * 0.2 : 1.15 + S * 0.2, damage: T().o.damage, push: 0, from: b, tag: T().o.at ?? 'enemy', fx: 'explosion_small', shake: far ? 0.12 : 0.05, sfx: far ? 'explosion' : 'explosion_small', light: S > 1 }) }) } }
    case 'tesla': return { fire: (foe: any) => { const from = b.local(0, k.stages[S - 1].tall, 0); g.sfx('lightning', { at: b, volume: 0.45, pitch: 1.3 }); let at: any = from; const hit = new Set<any>(); for (let i = 0, e = foe; e && i < 2 + S; i++) { g.beam(at, e, { kind: 'lightning', color: c, seconds: 0.16, width: 0.13 }); hit.add(e); e.hurt(T().o.damage * 0.8 ** i, { from: b, kind: 'lightning' }); at = e; e = g.near(e, 2.4, T().o.at ?? 'enemy').find((x: any) => !hit.has(x)) } } }
    case 'fire': return { can: ground, fire: () => { g.fx('pulse', [b.pos.x, b.pos.y + 0.25, b.pos.z], { color: c, scale: T().o.range / 3.4, shake: false, sfx: false }); g.sfx('flame', { at: b, volume: 0.4 }); for (const e of g.near(b, T().o.range, T().o.at ?? 'enemy')) if (ground(e)) { e.hurt(T().o.damage, { from: b, kind: 'fire' }); e.afflict('burn', { seconds: 2, damage: 2 + S * 2, from: b }) } } }
  } return {}
}
let ball: SphereGeometry | undefined
/** A shell in a high arc. It lands where the foe will be. */
export function lob(g: Game, from: Vector3, foe: any, seconds: number, high: number, r: number, land: (at: Vector3) => void) {
  const to = foe.pos.clone() as Vector3; if (foe._route) { const f = foe._route, a = f.r.at(foe.along + (f.o.speed ?? 2) * foe.haste * foe._slow * seconds); to.copy(a.pos) } else to.addScaledVector(foe.vel, seconds)
  const m = new Mesh(ball ??= new SphereGeometry(1, 14, 10), g.mat({ color: '#2f3238', rough: 0.5 })), start = g.time; m.scale.setScalar(r); m.castShadow = true; m.userData.noCollide = true; g.scene.add(m); m.position.copy(from)
  const off = g.frame(() => { const k = clamp((g.time + g.alpha / 60 - start) / seconds); m.position.lerpVectors(from, to, k); m.position.y += Math.sin(k * Math.PI) * high; if (fxRng.next() < 0.4) g.fx('puff', m.position, { scale: 0.12, sfx: false, light: false }) }); g.after(seconds, () => { off(); m.removeFromParent(); land(to) })
}

// ---- money that flies ----
/** Coins leap from where they were won to the counter on the display. */
class Coins {
  private pool: { el: HTMLElement; t: number; x: number; y: number; dx: number; dy: number; wait: number; on: boolean }[] = []
  constructor(readonly g: Game, readonly counter: () => HTMLElement, icon: string) { for (let i = 0; i < 28; i++) { const el = document.createElement('span'); el.style.cssText = 'position:absolute;left:0;top:0;z-index:8;pointer-events:none;color:#ffcf3f;filter:drop-shadow(0 1px 2px #0008);display:none;line-height:0'; el.innerHTML = iconSvg(g, icon, 'calc(var(--g-u,1)*20px)'); g.ui.el.append(el); this.pool.push({ el, t: 0, x: 0, y: 0, dx: 0, dy: 0, wait: 0, on: false }) } g.onEnd(() => { for (const c of this.pool) c.el.remove() }) }
  fly(at: Vector3, amount: number) { const g = this.g; if (g.demo) return; const s = g.render.toScreen(at), n = clamp(Math.round(amount / 5), 1, 7); let i = 0; for (const c of this.pool) { if (c.on) continue; c.on = true; c.t = 0; c.wait = i * 0.05; c.x = s.x; c.y = s.y - 14; const a = fxRng.next() * 6.28; c.dx = Math.cos(a) * 34; c.dy = -30 - fxRng.next() * 26; if (++i >= n) break } }
  frame(dt: number) {
    const g = this.g; let to: DOMRect | undefined; for (const c of this.pool) { if (!c.on) continue; if ((c.wait -= dt) > 0) continue; c.t += dt / 0.72; if (!to) { const r = this.counter().getBoundingClientRect(), o = g.root.getBoundingClientRect(); to = new DOMRect(r.left - o.left, r.top - o.top, r.width, r.height) }
      if (c.t >= 1) { c.on = false; c.el.style.display = 'none'; this.counter().animate?.([{ transform: 'scale(1.18)' }, { transform: 'none' }], 160); g.sfx('coin', { volume: 0.18, pitch: 1.1 + fxRng.next() * 0.3 }); continue }
      const k = c.t < 0.3 ? 0 : ((c.t - 0.3) / 0.7) ** 2, p = Math.min(1, c.t / 0.3), e = 1 - (1 - p) * (1 - p), x = c.x + c.dx * e, y = c.y + c.dy * e; c.el.style.display = ''; c.el.style.transform = `translate(${(x + (to.x + 14 - x) * k).toFixed(1)}px,${(y + (to.y + to.height / 2 - y) * k).toFixed(1)}px) translate(-50%,-50%) scale(${(1 - k * 0.25).toFixed(2)})` }
  }
}
declare module '../game' { interface Game { /** Building, upgrading and selling at plots or on a grid, with prices and a ring of choices on every device: g.builder({ kinds: { archer: {}, cannon: { cost: 90 } } }). Ten towers with three stages come ready. */ builder(o: BuilderOptions): Builder; /** @internal */ builders: Builder[] } }
export function installBuilder(g: Game) { g.builders = []; g.builder = (o) => { const b = new Builder(g, check(o, 'BuilderOptions', 'g.builder') as BuilderOptions); g.builders.push(b); return b } }
