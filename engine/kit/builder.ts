// Building and upgrading at places: prices, the ring of choices, scaffolding and dust, towers that aim, recoil and grow, selling.
import { InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, Quaternion, SphereGeometry, Vector3 } from 'three'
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
import { arsenal } from './fray'
import { free, heldBy, hold, press, type HoldLook, type TowerHoldOptions } from './hold'
import type { Leaves } from './status'
import { PATHS, PATH_STEPS, pathModel, pathsOf, STEPS, TOWERS, towerModel, type Help, type PathName, type TowerName, type TowerPreset } from './towers'
import { num, percent, t as text } from '../ui/lines'

export type BuildModel = string | Sculpture | (() => any)
export interface BuildHelpOptions {
  /** Metres around it. */ r: number
  /** Times as fast its neighbours shoot. */ rate?: number
  /** Times as far. */ range?: number
  /** Times as hard. */ damage?: number
  /** What their shots leave behind as well: 'burn', or ['slow', { seconds: 1 }]. */ leaves?: Leaves
  /** Times the price of raising them: 0.8 is a fifth less. */ price?: number
}
export interface BuildStageOptions {
  /** Price of this step. */ cost?: number
  /** What gets better. Default: written from the numbers that change. */ text?: string
  /** What changes about its turret. */ turret?: Partial<TurretOptions>
  /** Money it earns: [amount, seconds]. */ earns?: [number, number]
  /** What it lends to the towers around it: [metres, times as fast], or { r: 3, damage: 1.2 }. */ helps?: [number, number] | BuildHelpOptions
  /** Money that every foe pays who passes: [amount, metres]. */ tolls?: [number, number]
  /** Its look from now on. */ model?: BuildModel
  /** Metres it is tall: shots leave from there. */ tall?: number
}
export interface BuildPathOptions extends BuildStageOptions {
  /** One of the ready paths, with looks and numbers: hunters rain · shaker cluster · rift echo · glacier floe · harpoon lance · thunder coil · tar salvo · bearers furnace · toll yard · drums lookout. Default: the key, if it is one of these names. */ like?: PathName
  label?: string
  /** One line of what it does. */ text?: string
  icon?: string
  /** Colour of its roofs, flags and shots. */ color?: string
  /** Steps it can be raised by after that. Default for a ready one: one. */ stages?: BuildStageOptions[]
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
  /** After these steps it takes one of several paths, for good: { sniper: { text: 'Far and strong.', cost: 120, turret: { range: 9 } }, … }. A ready tower has two of its own from its third stage on; false: none, but a plain third stage. */ paths?: Record<string, BuildPathOptions> | false
  /** Money it earns: [amount, seconds]. */ earns?: [number, number]
  /** A support tower: what it lends to the towers around it: [metres, times as fast], or { r: 3, range: 1.2 }. */ helps?: [number, number] | BuildHelpOptions
  /** Money that every foe pays who passes: [amount, metres]. */ tolls?: [number, number]
  /** Metres it is tall: shots leave from there. Default 1.4. */ tall?: number
  /** Why it cannot be built now, or nothing: () => wave < 3 ? 'From wave 3' : undefined. */ needs?: () => string | undefined | false
  /** Seconds to build it. Default 0.9. */ seconds?: number
  /** Your own values, copied to building.data. */ data?: Record<string, any>
}
export interface BuilderOptions {
  /** Where one may build: a tag, a list of entities, or a g.grid. Default 'plot', as g.board({ plots }) makes them. */ on?: string | Entity[] | Grid
  /** What can be built, by name: { archer: {}, wall: { label: 'Wall', model: 'fence', cost: 10 } }. Default: archer cannon mage frost ballista tesla. */ kinds?: Record<string, BuildKindOptions>
  /** Name in g.state of the money. Default 'gold'. */ purse?: string
  /** Icon of the money. Default 'coin'. */ coin?: string
  /** Part of the price that selling gives back. Default 0.7; false: nothing can be sold. */ refund?: number | false
  /** May this be built here? Return a text to say why not. */ can?: (site: any, id: string, player: Player) => boolean | string
  /** Something was built, or raised by a stage. */ onBuild?: (building: Built, player?: Player) => void
  /** Something was sold. */ onSell?: (building: Built, player?: Player) => void
  /** false: no counter for the money on the display. */ hud?: boolean
  /** false: the ready towers go straight on to a plain third stage, instead of taking one of two paths. */ paths?: boolean
}
/** @internal */ export interface Stage { cost: number; text?: string; turret?: Partial<TurretOptions>; earns?: [number, number]; helps?: Help | [number, number]; tolls?: [number, number]; make: () => Object3D | BuildModel; tall: number; /** Its model is one for all stages: it gets something that shows how far it is. */ plain?: boolean }
/** @internal */ export interface Path { id: string; label: string; text: string; icon?: string; color: string; like?: PathName; stages: Stage[] }
interface Kind { id: string; label: string; text: string; icon?: string; color: string; like?: TowerName; o: BuildKindOptions; stages: Stage[]; paths: Record<string, Path> }
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']
const _v = new Vector3()

/** Something that was built. */
export class Built extends Entity {
  /** Which kind, by its name in kinds. */ kind = ''
  /** 1 when new, higher after each step. */ stage = 1
  /** The path it took, or ''. */ path = ''
  /** All that was paid for it. */ spent = 0
  /** True once the scaffolding is gone. */ ready = false
  /** What it shoots with, if it does. */ gun?: Turret
  /** @internal */ site!: object; /** @internal */ due = 0; /** @internal */ born = 0; /** @internal */ kick = 0; /** @internal */ body3?: Object3D; /** @internal */ limbs: Record<string, Object3D | undefined> = {}; /** @internal */ rest: Record<string, number> = {}; /** @internal */ scaffold?: Object3D; /** @internal */ wait = 0; /** @internal */ look = 0; /** @internal */ tallNow = 1.6
  /** @internal whom it shoots at first, if a player has said so */ wish?: TurretOptions['pick']; /** @internal who has paid here already */ passed?: WeakSet<Entity>; /** @internal by how much raising it is cheaper */ thrift = 1; /** @internal light of its own */ lit = 0
  private idle = new Set<string>()
  /** @internal Its gun rests for a reason, or no longer for that one: it shoots when there is none left. */ pause(why: string, on: boolean) { if (on) this.idle.add(why); else this.idle.delete(why); if (this.gun) this.gun.paused = this.idle.size > 0 }
  /** To freeze a tower, or web, burn or lull it: out of action until somebody presses it free or it is over by itself: tower.hold('ice', { seconds: 12, taps: 3 }). Ways: 'ice' 'web' 'vines' 'sleep' 'fire', or 'none' without a look. False if something holds it already. */
  hold(how: HoldLook = 'ice', o: TowerHoldOptions = {}) { return hold(this, how, o) }
  /** Ends that. */ free() { return free(this) }
  /** What holds it just now, or ''. */ get held() { return heldBy(this) }
}
/** Everything about building in one scene. */
export class Builder {
  readonly kinds: Record<string, Kind> = {}; /** Everything that stands. */ readonly built: Built[] = []
  /** Set false while nobody may build. */ enabled = true
  /** @internal more choices in the ring of a building, by other parts */ readonly extras: ((b: Built) => { item: WheelItem; run: (p: Player) => void } | undefined)[] = []
  private at = new Map<object, Built>(); private picker?: Picker; private coins?: Coins; readonly purse: string
  constructor(readonly g: Game, readonly o: BuilderOptions) {
    this.purse = o.purse ?? 'gold'; if (typeof g.state[this.purse] !== 'number') g.state[this.purse] = 150; const want = o.kinds ?? Object.fromEntries(['archer', 'cannon', 'mage', 'frost', 'ballista', 'tesla'].map((k) => [k, {}])), ids = Object.keys(want); if (!ids.length) fail('g.builder() was given nothing to build.', "Example: g.builder({ kinds: { archer: {}, cannon: {}, frost: { cost: 60 } } }). Ready ones: " + Object.keys(TOWERS).join(', ') + '.')
    for (const id of ids) this.kinds[id] = this.read(id, check(want[id], 'BuildKindOptions', `g.builder kinds.${id}`) as BuildKindOptions); const on = o.on ?? 'plot'
    if (on instanceof Grid) { on.o.pick ??= (cell, p) => { void this.open(cell, p) } } else {
      const sites = () => (typeof on === 'string' ? g.all(on) : on) as Entity[]; if (typeof on === 'string' && !g.count(on)) warn(`g.builder(): nothing has the tag '${on}' yet, so there is nowhere to build.`, "Make the places first: g.board({ plots: [[-4, 2], …] }), or give on: a tag, a list or a grid.")
      this.picker = g.picker({ from: () => [...sites().filter((e) => !this.at.has(e)), ...this.built, ...g.all('gate').filter((e) => e.data.$can?.())], pick: (e, p) => { if (e.data.$run) e.data.$run(); else void this.open(e, p) }, reach: (e) => (e as Built).gun?.o.range })
    }
    if (o.hud !== false) { const el = g.hud.count(this.purse, { value: () => g.state[this.purse], icon: o.coin ?? 'coin' }); this.coins = new Coins(g, () => el, o.coin ?? 'coin') }
    g.update((dt) => this.tick(dt)); g.frame((dt) => this.frame(dt)); g.on('held', () => this.lend()); g.on('freed', () => this.lend())
    const T = this.threads = Object.assign(new InstancedMesh(new SphereGeometry(0.06, 8, 6), new MeshBasicMaterial({ color: '#c8ff9a', transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }), 160), { name: 'threads', frustumCulled: false, renderOrder: 9, visible: false, rests: true }); T.userData.noCollide = T.userData.noRoof = true; g.scene.add(T); g.onEnd(() => T.dispose())
    // Behind the title some of it stands already, so that there is something to see.
    if (g.demo && !(on instanceof Grid)) g.after(0.05, () => { const all = Object.values(this.kinds), l = (typeof on === 'string' ? g.all(on) : on) as Entity[]; l.forEach((e, i) => { if (i % 4 === 3) return; const b = this.build(e, all[i % all.length].id, undefined, true); for (let k = 0; b && k < i % 3 + (i % 5 === 2 ? 1 : 0); k++) { b.ready = true; this.upgrade(b, undefined, true, this.paths(b)[i % 2]) } }) })
  }
  private read(id: string, k: BuildKindOptions): Kind {
    const name = k.like ?? (id in TOWERS ? id as TowerName : undefined); if (k.like && !(k.like in TOWERS)) fail(`g.builder kinds.${id}: there is no ready tower "${k.like}".`, suggest(k.like, Object.keys(TOWERS)) || `There are: ${Object.keys(TOWERS).join(', ')}.`)
    const T: TowerPreset | undefined = name && TOWERS[name], color = k.color ?? T?.color ?? '#d9583a', cost = k.cost ?? T?.cost ?? 50, g = this.g; if (!T && !k.model) fail(`g.builder kinds.${id} has no model.`, `Give it one: ${id}: { model: 'barrel', cost: 20 }, or like: 'archer'.`)
    const roads = k.paths || (k.paths === undefined && this.o.paths !== false && T && !k.stages && !k.model ? Object.fromEntries(pathsOf(name!).map((p) => [p, {}])) : {}) as Record<string, BuildPathOptions>, forks = Object.keys(roads).length > 0, low = () => g.render.quality.name === 'low', five = (x: number) => Math.round(x / 5) * 5
    if (Object.keys(roads).length === 1) warn(`g.builder kinds.${id}.paths has only one path.`, 'Then it is no choice: write it as a stage: stages: [{}, { … }], or add a second path.')
    /** The numbers of a step: those before it, those of the ready one, the game's own in proportion, and those of this step alone. */
    const guns = (was: Stage['turret'], base: Stage['turret'], s: BuildStageOptions, first = false) => was || base || s.turret || first && k.turret ? { ...was, ...base, ...(k.turret && base && T?.turret ? scaled(k.turret, T.turret[0], base) : first ? k.turret : {}), ...s.turret } : undefined
    const model = (own: BuildKindOptions['model'], n: number, key: string, ready?: (m: any) => void): Stage['make'] => own ? () => typeof own === 'function' && !(own instanceof Sculpture) ? (own as (n: number) => BuildModel)(n) : own as BuildModel : () => sculpts(g).get(key) ?? keep(g, key, g.model((m) => ready!(lean(m, low())), { shape: 'none' })), simple = typeof k.model !== 'function' || k.model instanceof Sculpture
    const stages: Stage[] = []; [{} as BuildStageOptions, ...(k.stages ?? (T ? forks ? [{}] : [{}, {}] : []))].forEach((s, i) => {
      if (i) check(s, 'BuildStageOptions', `g.builder kinds.${id}.stages[${i - 1}]`); const j = Math.min(i, 2), was = stages[i - 1]
      stages.push({ cost: s.cost ?? five(cost * (i ? STEPS[j] * (i > 2 ? 1.5 ** (i - 2) : 1) : 1)), text: s.text, turret: guns(was?.turret, T?.turret?.[j], s, !i), earns: s.earns ?? k.earns ?? T?.earns?.[j], helps: help(s.helps ?? k.helps) ?? T?.helps?.[j], tolls: s.tolls ?? k.tolls, make: model(s.model ?? k.model, i + 1, `${name}/${j + 1}/${color}`, (m) => towerModel(m, name!, j + 1, color)), tall: s.tall ?? k.tall ?? T?.tall[j] ?? 1.4, plain: i > 0 && !!k.model && simple && !s.model })
    }); stages[0].cost = cost; const last = stages[stages.length - 1], paths: Record<string, Path> = {}
    for (const [key, p] of Object.entries(roads)) {
      const where = `g.builder kinds.${id}.paths.${key}`; check(p, 'BuildPathOptions', where); if (p.like && !(p.like in PATHS)) fail(`${where}: there is no ready path "${p.like}".`, suggest(p.like, Object.keys(PATHS)) || `There are: ${Object.keys(PATHS).join(', ')}.`)
      const like = p.like ?? (key in PATHS ? key as PathName : undefined), R = like && PATHS[like], hue = p.color ?? R?.color ?? color, list: Stage[] = []; if (!R && !p.turret && !p.earns && !p.helps && !p.tolls && !p.model) fail(`${where} changes nothing.`, `Say what it does: { text: 'Far and strong.', turret: { range: 9, damage: 60 } }, or take a ready one: like: '${name ? pathsOf(name)[0] : 'hunters'}'.`)
      ;[p as BuildStageOptions, ...(p.stages ?? (R ? [{}] : []))].forEach((s, q) => {
        if (q) check(s, 'BuildStageOptions', `${where}.stages[${q - 1}]`); const j = Math.min(q, 1), was = list[q - 1] ?? last, n = stages.length + q + 1
        list.push({ cost: s.cost ?? (R ? five(cost * PATH_STEPS[j] * (q > 1 ? 1.5 ** (q - 1) : 1)) : five(was.cost * 1.5)), text: s.text ?? (q ? undefined : R?.text), turret: guns(was.turret, R?.turret?.[j], s), earns: s.earns ?? R?.earns?.[j] ?? was.earns, helps: help(s.helps) ?? R?.helps?.[j] ?? was.helps, tolls: s.tolls ?? R?.tolls?.[j] ?? was.tolls, tall: s.tall ?? R?.tall[j] ?? was.tall, plain: !R && !!k.model && simple && !s.model && !p.model,
          make: model(s.model ?? p.model ?? (R ? undefined : k.model), n, R ? `${like}/${j}/${hue}` : `${name}/3/${hue}`, (m) => R ? pathModel(m, like!, j, hue) : towerModel(m, name!, 3, hue)) })
      }); paths[key] = { id: key, label: p.label ?? R?.label ?? key[0].toUpperCase() + key.slice(1).replace(/_/g, ' '), text: p.text ?? R?.text ?? '', icon: p.icon, color: hue, like, stages: list }
    }
    return { id, label: k.label ?? T?.label ?? id[0].toUpperCase() + id.slice(1).replace(/_/g, ' '), text: k.text ?? T?.text ?? '', icon: k.icon, color, like: name, o: k, stages, paths }
  }
  /** What stands on a plot or cell. */
  on(site: any): Built | undefined { return site instanceof Built ? site : this.at.get(site) }
  /** Is there enough money? */ afford(cost: number) { return this.g.state[this.purse] >= cost }
  /** @internal what a building is at its stage, or so many stages later on some path */
  step(b: Built, ahead = 0, path = b.path): Stage | undefined { const k = this.kinds[b.kind], i = b.stage - 1 + ahead; return i < k.stages.length ? k.stages[i] : k.paths[path]?.stages[i - k.stages.length] }
  /** The paths a building may take with its next step, by name; none before and after that. */
  paths(b: Built): string[] { const k = this.kinds[b.kind]; return b.path || b.stage < k.stages.length ? [] : Object.keys(k.paths) }
  /** What it is called: as its kind, or as the path it took. */ title(b: Built): string { const k = this.kinds[b.kind]; return k.paths[b.path]?.label ?? k.label }
  /** Price of the next step of a building, on a path if it has to choose one, or undefined at the top. */
  next(b: Built, path = b.path || this.paths(b)[0]): number | undefined { const s = this.step(b, 1, path); return s && Math.round(s.cost * b.thrift / 5) * 5 }
  /** Why this cannot be built here now, or ''. Money is not looked at. */
  refuses(site: any, id: string, p: Player = this.g.player): string { const k = this.kinds[id], no = k.o.needs?.(); if (no) return no; const c = this.o.can?.(site, id, p); return typeof c === 'string' ? c : c === false ? text`Not here` /* nothing can be built on this place */ : '' }
  private spot(site: any, out: Vector3) { if (site instanceof Entity) return out.copy(site.pos).setY(site.pos.y + (site.data.top ?? 0)); return out.copy(site.pos ?? toVec(site as Place, _v)) }
  /** @internal its model, for pictures */ face(id: string) { const k = this.kinds[id]; return wheelModel(k.stages[0].make) as any }
  /** What counts about a stage in a few numbers, beside those of the next one. */
  private facts(a: Stage, b?: Stage): WheelItem['facts'] {
    const t = a.turret, u = b?.turret, h = lent(a.helps), i = lent(b?.helps), n = (x: number) => x >= 10 ? Math.round(x) : +x.toFixed(1), all: NonNullable<WheelItem['facts']> = [], metres = (x: number) => text`${x} m`, seconds = (x: number) => text`${x} s` /* seconds */, times = (x: number) => `× ${num(x)}`
    const add = (label: string, x = 0, y = b ? 0 : x, say = (x: number) => num(x)) => { const now = n(x), then = n(y); if (now > 0 || then > 0) all.push({ label, now: now > 0 ? say(now) : '–', ...(b && then !== now ? { next: then > 0 ? say(then) : '–', worse: then < now } : {}) }) }, more = (label: string, x?: number, y?: number) => add(label, x && Math.abs(x - 1) * 100, b ? y && Math.abs(y - 1) * 100 : undefined, (x) => percent(x / 100))
    const harm = (g?: Stage['turret']) => g?.damage && g.damage * (g.rate ?? 1) * (g.salvo ?? 1), ill = (g: Stage['turret'], k: string) => { const l = g?.leaves, [name, o] = typeof l === 'string' ? [l, undefined] : l ?? []; return name !== k ? undefined : k === 'burn' ? o?.damage ?? 4 : o?.seconds ?? 1.5 }, coins = (g?: Stage) => g?.earns && g.earns[0] * 60 / g.earns[1]
    add(text`Damage a second` /* of a tower; a number follows */, harm(t), harm(u)); add(text`Reach` /* how far a tower shoots */, t?.range ?? h?.r, b && (u?.range ?? i?.r), metres); add(text`Targets at once` /* how many foes a tower shoots at at the same time */, t?.shots, b && u?.shots); add(text`Blast` /* how wide it is */, t?.splash, b && u?.splash, metres); add(text`Leaps on to` /* so many more foes: lightning, magic */, t?.jumps, b && u?.jumps)
    add(text`Slows for` /* so many seconds */, ill(t, 'slow'), b && ill(u, 'slow'), seconds); add(text`Freezes for` /* so many seconds */, ill(t, 'freeze'), b && ill(u, 'freeze'), seconds); add(text`Stuns for` /* so many seconds */, ill(t, 'stun'), b && ill(u, 'stun'), seconds); add(text`Burns, a second` /* health that fire takes each second */, ill(t, 'burn'), b && ill(u, 'burn')); more(text`Prey hurt more by` /* whoever a tower has marked is hurt more by everybody; a percentage follows */, t?.marks, u?.marks)
    add(text`Throws back` /* so many metres along the road */, t?.pushes, b && u?.pushes, metres); add(text`Against fliers` /* so many times the damage */, t?.against?.flying, b && u?.against?.flying, times); add(text`Coins a minute` /* a number follows */, coins(a), b && coins(b)); add(text`Coins from each foe` /* who passes a toll house */, a.tolls?.[0], b && b.tolls?.[0])
    more(text`Neighbours faster by` /* the towers beside this one; a percentage follows */, h?.rate, i?.rate); more(text`Neighbours see farther by` /* the towers beside this one; a percentage follows */, h?.range, i?.range); more(text`Neighbours hit harder by` /* the towers beside this one; a percentage follows */, h?.damage, i?.damage); more(text`Neighbours cheaper by` /* raising the towers beside this one; a percentage follows */, h?.price, i?.price)
    // Five lines are enough: what stays as it is goes first.
    while (all.length > 5) { const k = b ? all.map((f) => f.next === undefined).lastIndexOf(true) : -1; all.splice(k > 1 ? k : all.length - 1, 1) } return all
  }
  /** Opens the ring for a plot, a cell or a building. The picker does this by itself. */
  async open(site: any, player?: Player): Promise<Built | undefined> {
    const g = this.g, p = player ?? g.player, b = this.on(site); if (!this.enabled || g.over || p.data.$rides) return; if (b?.held) { press(b); return b } const money = () => g.state[this.purse] as number, coin = this.o.coin ?? 'coin', far = (s?: Stage, k = 1) => s && (s.turret?.range ? s.turret.range * k : lent(s.helps)?.r ?? s.tolls?.[1])
    if (!b) {
      const at = site instanceof Entity ? site : this.spot(site, new Vector3()), id = await g.wheel(at, Object.values(this.kinds).map((k): WheelItem => ({ id: k.id, label: k.label, text: k.text, facts: this.facts(k.stages[0]), icon: k.icon, model: k.icon && !k.like ? undefined : wheelModel(k.stages[0].make), cost: k.stages[0].cost, off: this.refuses(site, k.id, p) || undefined, reach: far(k.stages[0]) })), { money, coin, player: p, lit: (id) => this.show(at, id ? this.kinds[id].stages[0].helps : undefined) })
      return id ? this.build(site, id, p) : undefined
    }
    const k = this.kinds[b.kind], now = this.step(b)!, next = this.step(b, 1), forks = this.paths(b), back = this.worth(b), items: WheelItem[] = [], late = b.ready ? undefined : text`Still building` /* it is not finished yet */, G = b.gun, name = this.title(b)
    for (const f of forks) { const P = k.paths[f], s = P.stages[0]; items.push({ id: 'path:' + f, label: P.label, title: `${P.label} ${ROMAN[b.stage + 1] ?? b.stage + 1}`, text: P.text, facts: this.facts(now, s), icon: P.icon, model: P.icon && !P.like ? undefined : wheelModel(s.make), color: P.color, cost: this.next(b, f), off: late, reach: far(s, G?.reach) }) }
    if (next) items.push({ id: 'up', label: text`Upgrade` /* button: makes this tower stronger, max 14 */, title: `${name} ${ROMAN[b.stage + 1] ?? b.stage + 1}`, text: next.text, facts: this.facts(now, next), model: wheelModel(next.make), ghost: false, cost: this.next(b), off: late, reach: far(next, G?.reach) })
    if (G && !k.o.turret?.pick) items.push({ id: 'aim', label: text`Target` /* button: whom the tower shoots at first, max 14 */, text: AIM[G.o.pick][0], icon: 'crosshair', reach: far(now, G.reach) })
    const more = this.extras.map((f) => f(b)).filter((x) => !!x); items.push(...more.map((x) => x.item)); if (this.o.refund !== false) items.push({ id: 'sell', label: text`Sell` /* button, max 14 */, text: text`Gives back ${back}.` /* so many coins */, icon: 'coin', color: '#ffcf3f', cost: `+${num(back)}`, hold: true }); if (!items.length) return b
    const id = await g.wheel(b, items, { money, coin, player: p, reach: far(now, G?.reach), title: `${name} ${k.stages.length > 1 || forks.length || b.path ? ROMAN[b.stage] ?? b.stage : ''}`, facts: this.facts(now), lit: (id) => this.show(b, (id?.startsWith('path:') ? k.paths[id.slice(5)].stages[0] : id === 'up' ? next : now)?.helps) }); if (!b.alive) return
    const own = more.find((x) => x.item.id === id); if (own) own.run(p); else if (id === 'up') this.upgrade(b, p); else if (id?.startsWith('path:')) this.upgrade(b, p, false, id.slice(5)); else if (id === 'sell') this.sell(b, p); else if (id === 'aim') { const order = Object.keys(AIM) as (keyof typeof AIM)[]; b.wish = G!.o.pick = order[(order.indexOf(G!.o.pick) + 1) % order.length]; g.hud.popup(b, AIM[G!.o.pick][1]) } return b
  }
  /** Builds something and pays for it. Gives the building, or undefined if there is no room or money. */
  build(site: any, id: string, player?: Player, free = false): Built | undefined {
    const g = this.g, k = this.kinds[id]; if (!k) fail(`builder.build(): there is nothing called "${id}".`, suggest(id, Object.keys(this.kinds)) || `There are: ${Object.keys(this.kinds).join(', ')}.`); if (this.on(site) || (!free && (!this.afford(k.stages[0].cost) || this.refuses(site, id, player)))) return
    if (!free) this.pay(site, k.stages[0].cost); const pos = this.spot(site, new Vector3()), b = new Built(g, { pos: [pos.x, pos.y, pos.z], tag: ['building', id, ...(k.stages.some((x) => x.turret) ? ['tower'] : [])], name: k.label, data: { radius: site?.data?.radius ?? 0.8, ...k.o.data } } as any, new Object3D())
    b.kind = id; b.site = site; b.spent = free ? 0 : k.stages[0].cost; this.at.set(site, b); this.built.push(b); if (this.o.on instanceof Grid) site.piece = b; b.on('remove', () => this.gone(b)); this.raise(b, k.o.seconds ?? 0.9); this.o.onBuild?.(b, player); g.emit('build', b, player); return b
  }
  /** Raises a building by one stage and pays for it. path: the one it takes, where it has to choose; the first one if you do not say. */
  upgrade(b: Built, player?: Player, free = false, path?: string): boolean {
    const k = this.kinds[b.kind], forks = this.paths(b); if (path !== undefined && !k.paths[path]) fail(`builder.upgrade(): a ${b.kind} has no path called "${path}".`, suggest(path, Object.keys(k.paths)) || (Object.keys(k.paths).length ? `There are: ${Object.keys(k.paths).join(', ')}.` : `Give it some: ${b.kind}: { paths: { … } }.`))
    if (path !== undefined && !forks.includes(path) && b.path !== path) return false; const to: string = b.path || (forks.length ? path ?? forks[0]! : ''), cost = this.next(b, to); if (cost === undefined || !b.ready || b.held || !b.alive || (!free && !this.afford(cost))) return false
    if (!free) { this.pay(b, cost); b.spent += cost } b.stage++; if (to && !b.path) { b.path = to; b.name = k.paths[to].label; b.addTag(to) } this.raise(b, 0.7); this.o.onBuild?.(b, player); this.g.emit('build', b, player); return true
  }
  /** What selling it brings. */ worth(b: Built) { return Math.round(b.spent * (this.o.refund === false ? 0 : this.o.refund ?? 0.7)) }
  /** Takes it down and gives money back. */
  sell(b: Built, player?: Player) { if (!b.alive) return; const back = this.worth(b), g = this.g; this.earn(back, b.pos); g.fx('dust', b.pos, { scale: 1.3 }); g.fx('debris', b.pos, { scale: 0.5 }); g.sfx('break_wood', { at: b, volume: 0.7 }); this.o.onSell?.(b, player); g.emit('sell', b, player); b.remove() }
  /** Adds money; the coins fly to the counter from a place. */
  earn(amount: number, from?: Place) { this.g.state[this.purse] += amount; if (from && amount > 0) this.coins?.fly(toVec(from, _v), amount) }
  private pay(site: any, cost: number) { const g = this.g; g.state[this.purse] -= cost; g.hud.popup(this.spot(site, new Vector3()).toArray() as any, `−${cost}`, { color: '#ffd84a' }) }
  private gone(b: Built) { const i = this.built.indexOf(b); if (i >= 0) this.built.splice(i, 1); this.at.delete(b.site); const s: any = b.site; if (s && s.piece === b) s.piece = undefined; b.scaffold?.removeFromParent(); this.lend() }
  /** Puts the look and the numbers of its stage in place, behind scaffolding. */
  private raise(b: Built, seconds: number) {
    const g = this.g, k = this.kinds[b.kind], s = this.step(b)!, color = k.paths[b.path]?.color ?? k.color, fork = !!b.path && b.stage === k.stages.length + 1; b.ready = false; b.due = g.time + seconds; b.born = seconds; b.pause('build', true)
    guard(`g.builder model of ${b.kind}`, () => this.dress(b, k, s, color)); b.scaffold?.removeFromParent(); const sc = b.scaffold = scaffold(g).copy(); sc.position.copy(b.pos); sc.scale.set(1, b.tallNow / 1.6, 1); g.scene.add(sc)
    g.fx('dust', b.pos, { scale: 1.4 }); for (const [t, p] of [[0.05, 1], [0.27, 1.1], [0.49, 0.95]]) if (t < seconds) g.after(t, () => { if (b.alive) g.sfx('impact_wood', { at: b, pitch: p * 1.25, volume: 0.55 }) })
    g.after(seconds, () => { if (!b.alive || b.due > g.time + 1e-6) return; b.ready = true; b.wait = s.earns?.[1] ?? 0; b.scaffold?.removeFromParent(); b.scaffold = undefined; b.look = 1; if (s.turret) this.arm(b, k, s, color); b.pause('build', false); this.lend(b); g.fx('sparkle', [b.pos.x, b.pos.y + b.tallNow * 0.7, b.pos.z], { color, scale: 1.2 }); g.fx('land', b.pos, { scale: 1.2 }); if (b.stage > 2) g.fx('stars', [b.pos.x, b.pos.y + b.tallNow, b.pos.z], { scale: 0.7 }); if (fork && !g.demo) { g.fx('levelup', b, { scale: 0.8, color }); g.hud.popup([b.pos.x, b.pos.y + b.tallNow + 0.8, b.pos.z], text`${k.paths[b.path].label}!` /* the path a tower has just taken */, { color: '#ffe9a0', crit: true }) } g.sfx(b.stage > 1 ? 'levelup' : 'unlock', { at: b, volume: 0.6, pitch: 0.9 + b.stage * 0.1 }) })
  }
  private dress(b: Built, k: Kind, s: Stage, color: string) {
    const g = this.g, made: any = s.make(), root: Object3D = made instanceof Sculpture ? made.copy() : typeof made === 'string' ? g.assets.model(made, `g.builder kinds.${k.id}.model`).root.clone(true) : (made?.object ?? made)
    if (!root?.isObject3D) fail(`g.builder kinds.${k.id}: the model function gave ${made === undefined ? 'nothing' : 'something that is no model'} back.`, 'Return a library name, a g.model or a three.js object: model: (stage) => towers[stage - 1].')
    if (b.body3) b.body3.removeFromParent(); b.body3 = root; b._ob.add(root); b.lit = -1; const L = b.limbs = {} as Built['limbs']; root.traverse((o) => { if (/_lod[1-9]$/.test(o.name)) o.visible = false; const m = o as Mesh; if (m.isMesh) m.castShadow = m.receiveShadow = true; if (/^(head|barrel|spin|float|drop)$/.test(o.name)) L[o.name] ??= o }); if (L.head) { root.updateMatrixWorld(true); for (const n of ['barrel', 'spin']) if (L[n] && within(L[n]!, L.head, n)) L.head.attach(L[n]!) }
    for (const n in L) b.rest[n + 'y'] = L[n]!.position.y, b.rest[n + 'z'] = L[n]!.position.z; b.tallNow = s.tall; if (s.plain) root.add(adorn(g, b.stage, b.data.radius, color).copy())
  }
  private arm(b: Built, k: Kind, s: Stage, color: string) {
    const was = b.gun, o = { rate: 1, damage: 10, pick: 'first' as const, ...arsenal(this.g, k.like, k.paths[b.path]?.like, color, b), ...s.turret, ...(b.wish ? { pick: b.wish } : {}) } as TurretOptions; if (!o.range) fail(`g.builder kinds.${k.id}: its turret has no range.`, `Give metres: turret: { range: 5, rate: 1, damage: 10 }.`)
    b.gun = b.turret({ muzzle: [0, s.tall, 0], ...o, turns: o.turns ?? false }); if (was) { b.gun.total = was.total; b.gun.beaten = was.beaten } else b.on('fire', () => { b.kick = 1 }); return b.gun
  }
  /** What stands beside each other lends what it has: speed, reach, strength, fire, cheaper work. Of two alike the better one counts. fresh: this one has just been finished. */
  private lend(fresh?: Built) {
    const g = this.g; for (const b of this.built) {
      let rate = 1, range = 1, damage = 1, price = 1, leaves: Leaves | undefined; for (const h of this.built) { const s = h.ready && !h.held && h !== b ? lent(this.step(h)!.helps) : undefined; if (!s || Math.hypot(h.pos.x - b.pos.x, h.pos.z - b.pos.z) > s.r) continue; rate = Math.max(rate, s.rate ?? 1); range = Math.max(range, s.range ?? 1); damage = Math.max(damage, s.damage ?? 1); price = Math.min(price, s.price ?? 1); leaves = s.leaves ?? leaves }
      const G = b.gun, had = G && G.boost + G.reach + G.might + (G.lends ? 1 : 0); b.thrift = price; if (!G) continue; G.boost = rate; G.reach = range; G.might = damage; G.lends = leaves
      if (fresh && b.ready && !g.demo && rate + range + damage + (leaves ? 1 : 0) > had! + 1e-6 && (b === fresh || this.step(fresh)!.helps)) { g.fx('buff', b, { scale: 0.7, sfx: false }); g.hud.popup([b.pos.x, b.pos.y + b.tallNow + 0.4, b.pos.z], [rate > 1 && text`faster` /* a tower, helped by its neighbour */, range > 1 && text`farther` /* a tower sees farther, helped by its neighbour */, damage > 1 && text`harder` /* a tower hits harder, helped by its neighbour */, leaves && text`burning` /* the shots of a tower burn, helped by its neighbour */].filter(Boolean).join(', '), { color: '#bff08a', size: 0.9 }) }
    }
  }
  /** Threads from a place to all towers it would help, or helps. */
  private show(at: Entity | Vector3, of?: Help | [number, number]) { const h = lent(of), p = at instanceof Entity ? at.pos : at; this.ties.length = 0; if (h) for (const b of this.built) { const d = Math.hypot(b.pos.x - p.x, b.pos.z - p.z); if (d > 0.3 && d <= h.r && (b.gun || h.price)) this.ties.push([p.clone(), b.pos]) } }
  private ties: [Vector3, Vector3][] = []; private threads!: InstancedMesh
  private tick(dt: number) {
    const g = this.g; if (g.over) return; for (const b of this.built) {
      const s = this.step(b)!, e = s.earns; if (!b.ready || b.held || this.idle?.()) continue
      if (e && (b.wait -= dt) <= 0) { b.wait += e[1]; this.earn(e[0], b.pos); b.kick = 0.7; g.hud.popup(b, `+${e[0]}`, { color: '#ffd84a' }) }
      if (s.tolls) { const paid = b.passed ??= new WeakSet(); for (const f of g.near(b, s.tolls[1], 'enemy') as Entity[]) if (!paid.has(f)) { paid.add(f); this.earn(s.tolls[0], f.pos); b.kick = Math.max(b.kick, 0.4); g.hud.popup(f, `+${s.tolls[0]}`, { color: '#ffd84a', size: 0.7 }) } }
    }
  }
  /** @internal true while nothing is earned, such as before the first wave */ idle?: () => boolean
  /** How they move: rising, bouncing, turning to the foe, recoiling. Only looks. */
  private frame(dt: number) {
    const g = this.g, t = g.time, own = Math.round(Math.min(1, g.sky.now.dark * 1.2) * 20) * 0.014 /* by night they stand out as if somebody were at home */; for (const b of this.built) {
      const r = b.body3; if (!r) continue; if (b.lit !== own) { b.lit = own; g.materials.paint(b._ob).fill = own } const L = b.limbs, up = b.ready ? 1 : clamp(1 - (b.due - t) / b.born); b.look = Math.max(0, b.look - dt * 1.5); b.kick = Math.max(0, b.kick - dt * 6.5)
      const hop = b.look > 0 ? Math.sin((1 - b.look) * 17) * b.look * 0.2 : 0, hit = b.kick * b.kick * 0.045, y = (b.ready ? 1 : 0.25 + 0.75 * up * up * (3 - 2 * up)) + hop - hit; r.scale.set(1 - hop * 0.5 + hit, y, 1 - hop * 0.5 + hit); if (!b.ready) r.position.x = Math.sin(t * 50) * 0.012; else r.position.x = 0
      if (b.held && b.held !== 'none') continue /* nothing on it moves */; const foe = b.gun?.target, turn = L.head ?? (b.gun && b.gun.o.turns === true ? r : undefined); if (turn && b.ready) { const want = foe?.alive ? yawOf(foe._ob.position.x - b.pos.x, foe._ob.position.z - b.pos.z) : Math.PI + Math.sin(t * 0.5 + b.id) * 0.7; turn.rotation.y = dampAngle(turn.rotation.y, want, foe ? 13 : 2.5, dt); if (L.head) { L.head.position.z = b.rest.headz - Math.cos(turn.rotation.y) * b.kick * 0.07; L.head.position.x = -Math.sin(turn.rotation.y) * b.kick * 0.07 } }
      if (L.barrel) L.barrel.position.z = b.rest.barrelz - b.kick * 0.16; if (L.drop) L.drop.position.y = b.rest.dropy - b.kick * b.kick * 0.36; if (L.spin) L.spin.rotation.y += dt * (0.9 + b.kick * 6); if (L.float) { L.float.position.y = b.rest.floaty + Math.sin(t * 2.2 + b.id) * 0.045; L.float.rotation.y = this.kinds[b.kind].like === 'banner' ? Math.sin(t * 1.7 + b.id) * 0.18 : t * 0.8; const s = 1 + b.kick * 0.55; L.float.scale.setScalar(damp(L.float.scale.x, s, 25, dt)) }
    }
    this.coins?.frame(dt); let n = 0; if (this.ties.length || this.threads.visible) {
      const T = this.threads!; for (const [a, b] of this.ties) { const d = Math.hypot(b.x - a.x, b.z - a.z), m = Math.min(16, Math.round(d / 0.26)); for (let i = 0; i < m && n < 160; i++) { const k = (i + (t * 2.2) % 1) / m, s = Math.sin(k * Math.PI); T.setMatrixAt(n++, _m.compose(_v.lerpVectors(a, b, k).setY(a.y + (b.y - a.y) * k + 0.5 + s * d * 0.28), _q, _one.setScalar(0.5 + s * 0.8))) } } T.count = n; T.visible = n > 0; T.instanceMatrix.needsUpdate = true
    }
  }
}
const _m = new Matrix4(), _q = new Quaternion(), _one = new Vector3()
/** Does a part stand on the one that turns? What spins beside it, such as a drum of rope, goes round with it as well. */
const within = (o: Object3D, head: Object3D, name: string) => name === 'barrel' || o.position.distanceTo(head.position) < 0.45 && o.position.y > head.position.y - 0.05 && o.position.y < head.position.y + 0.5
/** What a stage lends, however it was written. */
const lent = (h?: [number, number] | Help): Help | undefined => Array.isArray(h) ? { r: h[0], rate: h[1] } : h
const help = (h?: [number, number] | BuildHelpOptions): Help | undefined => { if (h && !Array.isArray(h)) check(h, 'BuildHelpOptions', 'g.builder helps'); return lent(h) }
const AIM = {
  first: [text`Aims at the first in line. Choose to change.` /* a tower, at its foes */, text`The first in line` /* of the foes: a tower aims at it from now on */], near: [text`Aims at the nearest. Choose to change.` /* a tower, at its foes */, text`The nearest` /* of the foes: a tower aims at it from now on */],
  strong: [text`Aims at the strongest. Choose to change.` /* a tower, at its foes */, text`The strongest` /* of the foes: a tower aims at it from now on */], weak: [text`Aims at the weakest. Choose to change.` /* a tower, at its foes */, text`The weakest` /* of the foes: a tower aims at it from now on */],
}
/** Your own numbers for the first stage carry over to the later ones in proportion. */
const scaled = (own: Partial<TurretOptions>, one: Partial<TurretOptions>, now: Partial<TurretOptions>) => { const out: any = { ...own }; for (const k of ['range', 'rate', 'damage'] as const) if (own[k] !== undefined && one[k] && now[k] !== undefined) out[k] = own[k]! * now[k]! / one[k]!; return out }
const made = new WeakMap<Game, { scene: string; map: Map<string, Sculpture> }>()
function sculpts(g: Game) { let m = made.get(g); const s = `${g.sceneName}/${g.seed}`; if (!m || m.scene !== s) made.set(g, m = { scene: s, map: new Map() }); return m.map }
const keep = (g: Game, k: string, s: Sculpture) => { sculpts(g).set(k, s); return s }
const wheelModel = (make: Stage['make']): WheelItem['model'] => { const m = make(); return m instanceof Sculpture || typeof m === 'string' ? m : () => make() }
const scaffold = (g: Game) => sculpts(g).get('$scaffold') ?? keep(g, '$scaffold', g.model((m) => { m.paint('#c9985a', 'wood'); m.around(4, 0.86, () => m.box(0.07, 1.75, 0.07, 0.01).at(0, 0.87)); for (const y of [0.5, 1.05, 1.6]) m.around(4, 0.61, () => m.box(1.25, 0.05, 0.08, 0.01).at(0, y)).turn(0, Math.PI / 4); m.around(4, 0.63, (i) => m.box(0.045, 1.35, 0.045, 0.01).turn(0, 0, i % 2 ? 0.7 : -0.7).at(0, 0.8)).turn(0, Math.PI / 4); m.paint('#e2b878', 'wood'); m.box(1.1, 0.04, 0.3, 0.01).at(0, 1.08, -0.66) }, { shape: 'none' }))
const adorn = (g: Game, stage: number, r: number, color: string) => sculpts(g).get(`$adorn${stage}/${color}/${r}`) ?? keep(g, `$adorn${stage}/${color}/${r}`, g.model((m) => { const R = r * 0.98; m.paint(stage > 2 ? '#cfcac0' : '#a79f93', 'stone'); m.cylinder(R, 0.14, { top: R * 0.94, sides: 20 }).at(0, 0.05); if (stage > 2) { m.paint('gold'); m.ring(R * 0.97, 0.03).at(0, 0.13) } m.around(stage > 2 ? 4 : 2, R * 0.9, () => { m.paint('#6b4526', 'wood'); m.cylinder(0.025, 0.75).at(0, 0.45); m.paint('gold'); m.ball(0.045, 8).at(0, 0.84); m.paint(color, 'cloth'); m.plate([[0, 0], [0.3, -0.09], [0, -0.2]], 0.02, 0).at(0.02, 0.8) }) }, { shape: 'none' }))

// ---- money that flies ----
/** Coins leap from where they were won to the counter on the display. */
class Coins {
  private pool: { el: HTMLElement; t: number; x: number; y: number; dx: number; dy: number; wait: number; on: boolean }[] = []
  constructor(readonly g: Game, readonly counter: () => HTMLElement, icon: string) { for (let i = 0; i < 28; i++) { const el = document.createElement('span'); el.className = 'geco-coin'; el.style.cssText = 'position:absolute;left:0;top:0;z-index:8;pointer-events:none;color:#ffcf3f;filter:drop-shadow(0 1px 2px #0008);display:none;line-height:0'; el.innerHTML = iconSvg(g, icon, 'calc(var(--g-u,1)*20px)'); g.ui.el.append(el); this.pool.push({ el, t: 0, x: 0, y: 0, dx: 0, dy: 0, wait: 0, on: false }) } g.onEnd(() => { for (const c of this.pool) c.el.remove() }) }
  fly(at: Vector3, amount: number) { const g = this.g; if (g.demo) return; const s = g.render.toScreen(at), n = clamp(Math.round(amount / 5), 1, 7); let i = 0; for (const c of this.pool) { if (c.on) continue; c.on = true; c.t = 0; c.wait = i * 0.05; c.x = s.x; c.y = s.y - 14; const a = fxRng.next() * 6.28; c.dx = Math.cos(a) * 34; c.dy = -30 - fxRng.next() * 26; if (++i >= n) break } }
  frame(dt: number) {
    const g = this.g; let to: DOMRect | undefined; for (const c of this.pool) { if (!c.on) continue; if ((c.wait -= dt) > 0) continue; c.t += dt / 0.72; if (!to) { const r = this.counter().getBoundingClientRect(), o = g.root.getBoundingClientRect(); to = new DOMRect(r.left - o.left, r.top - o.top, r.width, r.height) }
      if (c.t >= 1) { c.on = false; c.el.style.display = 'none'; this.counter().animate?.([{ transform: 'scale(1.18)', transformOrigin: 'right' /* it stands beside the button for the pause */ }, { transform: 'none', transformOrigin: 'right' }], 160); g.sfx('coin', { volume: 0.18, pitch: 1.1 + fxRng.next() * 0.3 }); continue }
      const k = c.t < 0.3 ? 0 : ((c.t - 0.3) / 0.7) ** 2, p = Math.min(1, c.t / 0.3), e = 1 - (1 - p) * (1 - p), x = c.x + c.dx * e, y = c.y + c.dy * e; c.el.style.display = ''; c.el.style.transform = `translate(${(x + (to.x + 14 - x) * k).toFixed(1)}px,${(y + (to.y + to.height / 2 - y) * k).toFixed(1)}px) translate(-50%,-50%) scale(${(1 - k * 0.25).toFixed(2)})` }
  }
}
declare module '../game' { interface Game { /** Building, upgrading and selling at plots or on a grid, with prices and a ring of choices on every device: g.builder({ kinds: { archer: {}, cannon: { cost: 90 } } }). Ten towers come ready, each with four stages, the last two on one of two paths; g.builder() alone offers six of them. */ builder(o?: BuilderOptions): Builder; /** @internal */ builders: Builder[] } }
export function installBuilder(g: Game) { g.builders = []; g.builder = (o = {}) => { if (!g.demo && !(g.inputs.usesPointer && g.inputs.index.has('confirm'))) warn('g.builder() needs controls for choosing.', 'Write game({ controls: { pointer: true, confirm: true, cancel: true }, … }).'); const b = new Builder(g, check(o, 'BuilderOptions', 'g.builder') as BuilderOptions); g.builders.push(b); return b } }
