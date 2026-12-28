// What everybody has done: who came, who got through and why, and which tower did what. For the end of a wave and of the siege, for a game that tells it in its own way, and for the balance.
import type { Siege } from '../siege'
import type { Built } from '../builder'
import type { Foe } from './foes'
import type { Entity, Hurt } from '../../core/entity'
import type { ReportRowOptions } from '../../ui/tally'
import { Vector3 } from 'three'
import { clamp } from '../../core/math'
import { num, shown, t } from '../../ui/lines'

/** Why somebody got through: there was no tower, none that reaches fliers or that road, their armour, whoever healed them, their speed, their number, their toughness. */
export type Reason = 'none' | 'fly' | 'gap' | 'armour' | 'healed' | 'fast' | 'many' | 'tough'
export interface SiegeWhy { /** The kind of foe that cost most, and what it is called. */ kind: string; label: string; /** How many of them got through, and the share of their health that they still had. */ count: number; health: number; reason: Reason; /** A tower of this game that helps against it, by its name in kinds. */ tower?: string; /** All of it in a sentence. */ text: string }
export interface SiegeNote { /** Which wave, from 1. */ n: number; title?: string; /** Who came, by kind. */ foes: Record<string, number>; beaten: number; leaked: number; /** Lives it cost. */ lost: number; seconds: number; /** Why it broke through, if it did. */ why?: SiegeWhy }
export interface SiegeSummary {
  won: boolean; /** Waves that came, and all there are. */ wave: number; waves: number; /** Lives that are left, and those of the start. */ lives: number; most: number
  beaten: number; leaked: number; seconds: number; /** 0 to 3, as the panel at the end shows them. */ stars: number
  /** Wave by wave. */ list: SiegeNote[]
  /** The towers, best first: what each has done, and what was paid for it. */ towers: { kind: string; label: string; path: string; stage: number; dealt: number; beaten: number; spent: number }[]
  /** The foes, those that cost most first. */ foes: { kind: string; label: string; met: number; beaten: number; leaked: number; lost: number }[]
  /** Foes in the longest row, and how often elements worked together. */ row: number; together: number
  /** What to do better, in a sentence or two. */ text: string
  /** Ready for g.win({ stats }). */ stats: Record<string, string | number>
  /** Ready for g.report({ title, rows }). */ rows: ReportRowOptions[]
}
interface Mind { kind: string; wave: number; took: number; shrugged: number; healed: number; reach: number; life: number; health: number }
const samples = new WeakMap<Foe, any>()
/** @internal Somebody of that kind as he comes, for asking a tower whether it would shoot at him: a game may look at his tags, his health and what stands in his data. */
export function sample(s: Siege, f: Foe): any {
  let e = samples.get(f); if (e) return e; const kind = Object.keys(s.kinds).find((k) => s.kinds[k] === f) ?? '', tags = new Set(['enemy', kind, ...(f.fly ? ['flying'] : []), ...(f.boss ? ['boss'] : [])])
  samples.set(f, e = { tags, is: (x: string) => tags.has(x), afflicted: () => false, alive: true, hp: f.hp, maxHp: f.hp, team: 'foe', name: f.label, immune: f.immune, data: { ...f.data, kind }, along: 0, pos: new Vector3(), vel: new Vector3() }); return e
}

export class Notes {
  readonly list: SiegeNote[] = []; private of = new Map<Entity, Mind>(); private through: Mind[] = []; private wait = 0; private start = 0; private sold: SiegeSummary['towers'] = []; private said = ''
  constructor(readonly s: Siege) { s.g.on('sell', (b: Built) => { if (b.gun) this.sold.push(this.tower(b)) }) }
  /** A wave begins. */
  begin(n: number, title: string | undefined, foes: [string, number][]) { const all: Record<string, number> = {}; for (const [k, c] of foes) all[k] = (all[k] ?? 0) + c; this.list.push({ n, title, foes: all, beaten: 0, leaked: 0, lost: 0, seconds: 0 }); this.through = []; this.start = this.s.g.time }
  meet(e: Entity, kind: string) {
    const m: Mind = { kind, wave: this.s.n, took: 0, shrugged: 0, healed: 0, reach: 0, life: 0, health: 1 }; this.of.set(e, m); let hp = e.hp
    e.on('hurt', (i: Hurt) => { m.took += Math.min(i.amount, hp); hp = e.hp }); e.on('heal', () => { m.healed += Math.max(0, e.hp - hp); hp = e.hp }); e.on('death', () => { const w = this.list[this.list.length - 1]; if (w) w.beaten++ }); e.on('remove', () => this.of.delete(e))
  }
  /** Armour has taken so much off a blow. */ shrug(e: Entity, much: number) { const m = this.of.get(e); if (m) m.shrugged += much }
  leak(e: Entity, harm: number) { const m = this.of.get(e), w = this.list[this.list.length - 1]; if (m) { m.health = clamp(e.hp / e.maxHp); this.through.push(m) } if (w) { w.leaked++; w.lost += harm } }
  private get guns() { return this.s.g.builders.flatMap((b) => b.built).filter((b) => b.gun) }
  step(dt: number) {
    if ((this.wait -= dt) > 0) return; this.wait = 0.25; const guns = this.guns.filter((b) => b.ready && !b.gun!.paused)
    for (const [e, m] of this.of) { if (!e.alive) continue; m.life += 0.25; if (guns.some(({ gun, pos }) => (!gun!.o.can || gun!.o.can(e)) && Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z) <= gun!.o.range * gun!.reach)) m.reach += 0.25 }
  }
  /** A wave is over. Gives what there is to say about it, once for each reason. */
  end(): SiegeWhy | undefined { const w = this.list[this.list.length - 1]; if (!w) return; w.seconds = Math.round(this.s.g.time - this.start); w.why = this.reason(this.through); const key = w.why && `${w.why.kind}/${w.why.reason}`; if (!key || key === this.said) return; this.said = key; return w.why }
  /** Can this tower hurt such a foe at all? */
  private able = (kind: string, f: Foe) => { for (const b of this.s.g.builders) { const k = b.kinds[kind]; if (!k) continue; for (const x of [k.stages[0], ...Object.values(k.paths).map((p) => p.stages[0])]) { const o = x.turret; if (o && (!o.can || o.can(sample(this.s, f)))) return true } } return false }
  /** Has the player nothing that could hit this kind? Not before there is a tower at all. */
  helpless(kind: string) { const f = this.s.kinds[kind], guns = this.guns; return guns.length > 0 && !guns.some((b) => !b.gun!.o.can || b.gun!.o.can(sample(this.s, f))) }
  /** The tower that the hints of the game point to just now: against somebody of the next wave whom nothing that stands can hit, or the one the last line named. */
  hinted(): string | undefined { const S = this.s, k = S.waves[S.n]?.foes.map(([k]) => k).find((k) => this.helpless(k)); return k ? this.against(S.kinds[k].fly ? 'fly' : 'gap', S.kinds[k]) : this.list.at(-1)?.why?.tower }
  /** Who cost most of these, and why. */
  reason(through: Mind[]): SiegeWhy | undefined {
    if (!through.length) return; const S = this.s, sums = new Map<string, Mind[]>(); for (const m of through) { const l = sums.get(m.kind); if (l) l.push(m); else sums.set(m.kind, [m]) }
    const [kind, l] = [...sums].sort((a, b) => b[1].length * S.kinds[b[0]].harm - a[1].length * S.kinds[a[0]].harm)[0], f = S.kinds[kind], mean = (k: 'took' | 'shrugged' | 'healed' | 'reach' | 'life' | 'health') => l.reduce((s, m) => s + m[k], 0) / l.length, reach = mean('reach'), took = mean('took'), health = mean('health')
    const reason: Reason = !this.guns.length ? 'none' : f.fly && (this.helpless(kind) || reach < 3) ? 'fly' : reach < 3 ? 'gap' : mean('shrugged') > took * 0.9 ? 'armour' : mean('healed') > took * 0.4 ? 'healed' : f.speed >= 1.9 ? 'fast' : health > 0.66 && !f.boss ? 'many' : 'tough', tower = this.against(reason === 'none' || reason === 'gap' ? f.fly ? 'fly' : f.armour >= 0.4 ? 'armour' : f.speed >= 1.9 ? 'fast' : f.hp < 25 || f.splits ? 'many' : 'tough' : reason, f), name = tower && S.g.builders[0].kinds[tower].label, who = `${num(l.length)} × ${shown(f.label)}`
    return { kind, label: f.label, count: l.length, health, reason, tower, text: `${WHY[reason](who)}${name ? ` ${t`${name} would help.` /* a tower, against these foes */}` : ''}` }
  }
  /** The tower of this game that is best against it, if few of them stand. */
  private against(reason: Reason, f: Foe): string | undefined {
    const b = this.s.g.builders[0]; if (!b) return; let best: string | undefined, top = 0
    for (const k of Object.values(b.kinds)) {
      const o = k.stages[0].turret; if (!o || !this.able(k.id, f) || k.o.needs?.()) continue; const harm = (o.damage ?? 10) * (o.rate ?? 1), ill = typeof o.leaves === 'string' ? o.leaves : o.leaves?.[0], pierces = /magic|fire|frost|lightning|poison/.test(o.kind ?? ''), many = !!(o.splash || o.jumps || o.round || (o.shots ?? 1) > 1)
      const v = (reason === 'fast' ? /slow|freeze|stun/.test(ill ?? '') || o.spills ? 100 : harm * 0.1 : reason === 'armour' ? pierces ? harm : 0 : reason === 'many' ? many ? harm * 2 : harm * 0.2 : harm * (o.range ?? 4) * (reason === 'tough' && !pierces ? 1 - f.armour * (o.kind === 'pierce' ? 0.4 : 1) : 1) * 0.2 /* what counts against somebody tough is harm a second along the road it sees */) / (1 + b.built.filter((x) => x.kind === k.id).length * 0.8); if (v > top) { top = v; best = k.id }
    } return best
  }
  /** What the player might try next time. */
  advice(): string {
    const S = this.s, b = S.g.builders[0], left = b ? S.g.state[b.purse] as number : 0, last = this.list.findLast((w) => w.why)?.why, all = Object.entries(S.tally).sort((a, c) => c[1].leaked * S.kinds[c[0]].harm - a[1].leaked * S.kinds[a[0]].harm)[0], worst = all?.[1].leaked ? S.kinds[all[0]] : undefined
    if (!worst) return t`Build more, and upgrade what stands in a bend.`; const why = this.through.length ? this.reason(this.through) : last, more = left >= 120 ? t.n(Math.round(left), { one: '{count} coin was left: spend it.', other: '{count} coins were left: spend them.' }) : b && b.built.length > 2 && b.built.every((x) => x.stage < 2) ? t`Raise a tower before you build the next one.` /* makes one stronger that stands already */ : ''
    return `${why ? why.text : `${t`Most got through: ${worst.label}.` /* a kind of foe */} ${shown(worst.text)}`}${more ? ' ' + more : ''}`
  }
  private tower(b: Built) { const B = this.s.g.builders.find((x) => x.kinds[b.kind]), name = B?.title(b) ?? b.name; return { kind: b.kind, label: name, path: b.path, stage: b.stage, dealt: Math.round(b.gun?.total ?? 0), beaten: b.gun?.beaten ?? 0, spent: b.spent } }
  summary(): SiegeSummary {
    const S = this.s, g = S.g, lives = g.state.lives as number, part = lives / S.most, won = S.ended && lives > 0, towers = [...this.sold, ...this.guns.map((b) => this.tower(b))].sort((a, b) => b.dealt - a.dealt), best = towers[0]?.dealt ? towers[0] : undefined, stars = !won ? 0 : part >= 0.9 ? 3 : part >= 0.5 ? 2 : 1
    const foes = Object.entries(S.tally).map(([kind, x]) => ({ kind, label: S.kinds[kind].label, ...x, lost: x.leaked * S.kinds[kind].harm })).sort((a, b) => b.lost - a.lost || b.met - a.met), text = part >= 0.9 && won ? t`Hardly anybody got through.` : this.advice(), row = S.fray.best, of = (a: number, b: number) => `${num(a)} / ${num(b)}`
    const stats: SiegeSummary['stats'] = { ...(won ? { [t`Lives` /* how many are left */]: of(lives, S.most) } : { [t`Wave` /* which one was reached */]: of(S.n, S.waves.length) }), [t`Beaten` /* how many foes */]: S.beaten, ...(best ? { [t`Best tower` /* the one that did most */]: best.label } : {}), ...(row > 2 ? { [t`Longest row` /* how many foes fell one right after the other */]: row } : {}) }
    const rows: ReportRowOptions[] = [{ icon: 'flag', label: t`Waves held`, value: of(won ? S.waves.length : Math.max(0, S.n - 1), S.waves.length), kind: won ? 'good' : undefined }, { icon: 'heart', label: t`Lives`, value: of(lives, S.most), kind: part >= 0.5 ? 'good' : part > 0 ? 'warn' : 'bad' }, { icon: 'check', label: t`Beaten`, value: S.beaten }, ...(best ? [{ icon: 'crosshair', label: t`Best tower: ${best.label}`, value: best.beaten, kind: 'good' as const }] : []), ...(foes[0]?.lost ? [{ icon: 'warning', label: t`Most got through: ${foes[0].label}.`, value: foes[0].leaked, kind: 'bad' as const }] : []), ...(row > 2 ? [{ icon: 'star', label: t`Longest row`, value: row }] : [])]
    return { won, wave: S.n, waves: S.waves.length, lives, most: S.most, beaten: S.beaten, leaked: S.leaked, seconds: Math.round(g.time), stars, list: this.list, towers, foes, row, together: S.fray.joined, text, stats, rows }
  }
}
const WHY: Record<Reason, (who: string) => string> = {
  none: (who) => t`${who} got through: nothing stood in the way.` /* who: 3 × Grunt */, fly: (who) => t`${who} got through: too little of yours reaches fliers.`, gap: (who) => t`${who} got through: hardly a tower could reach them.`, armour: (who) => t`${who} got through: armour stopped most of your blows.`,
  healed: (who) => t`${who} got through: they were healed as fast as you hurt them.`, fast: (who) => t`${who} got through: they ran past too fast.`, many: (who) => t`${who} got through: too many at once, your towers were busy with others.`, tough: (who) => t`${who} got through: too tough for what stands there.`,
}
