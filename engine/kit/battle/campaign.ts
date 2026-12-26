// A campaign: a road of battles with forks, a camp between them where people talk, heal, learn and arm themselves, and a last stand.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { check, fail, suggest, warn } from '../../core/errors'
import { esc } from '../../ui/ui'
import { iconSvg } from '../../ui/icons'
import type { AbilityOptions, FighterOptions } from './rules'
import { ABILITIES, describe, makeAbility, type BattleWorld } from './roster'
import type { BattlePlace } from './field'
import { tryOut, type Trial } from './trial'
import { makeBattle, menuLevel, parseFoes, tables, type BattleHero } from './setup'
import { openBattle, type Battle, type BattleOptions, type BattleResult } from './fight'
import { Stage } from './stage'
import { makeFigure } from './figures'
import { heroColor } from './hud'
import { styles } from '../../ui/mirror'
import { num, shown, t } from '../../ui/lines'

export interface CampaignReward { /** Who joins: a ready hero, or yours. */ join?: string | BattleHero; /** Points to learn with. Default 1, and 1 more for all stars. */ points?: number; /** Something from items. */ item?: string; /** A line about it. */ text?: string }
export interface CampaignMission extends BattleOptions {
  /** A line on the map: what it is about. */
  text?: string
  /** The missions before it, by their keys. Default the one above it in the list; [] is open from the start. */
  after?: string | string[]
  /** Choosing this one closes that one for good. */
  instead?: string
  /** Who waits gets it harder: these foes come on top if another mission was done first. */
  late?: string
  reward?: CampaignReward
  /** How many may come along. Default the campaign's squad. */
  squad?: number
  /** Heroes who have to come along. */
  needs?: string[]
  /** What is said in camp afterwards: lines, or [who, line]. */
  camp?: (string | [string, string])[]
  /** Its place on the map, 0..1 across and down. Default: along a winding road. */
  spot?: [number, number]
  /** The last one: after it the campaign is won. Default the last in the list. */
  last?: boolean
}
export interface CampaignItem { label: string; icon?: string; text?: string; hp?: number; moves?: number; power?: number; armour?: number; /** An ability it gives. */ ability?: string }
export interface CampaignOptions {
  /** Who is there at the start. */
  heroes: (string | BattleHero)[]
  /** The battles, in order: { bridge: { name: 'The Bridge', place: 'pass', foes: '3 raider', reward: { join: 'mage' } }, … }. Everything g.battle knows works here. */
  missions: Record<string, CampaignMission>
  /** How many go into a battle. Default 4. */
  squad?: number
  /** What can be learnt, by kind or name: { knight: ['whirl'], Bram: ['quake'] }. Default: something fitting for every ready hero. */
  learn?: Record<string, string[]>
  /** Things to wear, one each: { ring: { label: 'Oak ring', hp: 3 } }. */
  items?: Record<string, CampaignItem>
  /** Who falls comes back with 2 hearts less until they have rested. Default true. */
  wounds?: boolean
  /** Where the camp is. Default that of the last mission. */
  place?: BattlePlace
  fighters?: Record<string, FighterOptions>
  abilities?: Record<string, AbilityOptions>
  world?: BattleWorld
  /** What is said at the very beginning, and at the end. */
  intro?: (string | [string, string])[]
  ending?: (string | [string, string])[]
  /** Runs when the last battle is won, instead of the panel. */
  onEnd?: (run: CampaignRun) => void
}
interface Member { key: string; hero: string | BattleHero; wounds: number; learnt: string[]; item?: string }
/** What a campaign remembers; it lies in g.save.$campaign. */
export interface CampaignRun { done: Record<string, number>; closed: string[]; late: string[]; team: Member[]; points: number; items: string[]; at: string; squad: string[]; talk: (string | [string, string])[]; turns: number; kills: number; told?: boolean }
const LEARN: Record<string, string[]> = { knight: ['crash', 'quarry'], archer: ['smoke', 'bomb'], rogue: ['whirl', 'smoke'], mage: ['blink', 'gust'], priest: ['encore', 'lull'], engineer: ['bomb', 'hook'], hunter: ['pin', 'hook'], monk: ['whirl', 'mend'], witch: ['blink', 'frost'], bard: ['lull', 'ward'], berserker: ['bash', 'flykick'], stormcaller: ['frost', 'trade'] }
const CSS = `.ui-cp{position:absolute;inset:0;pointer-events:none;font-family:var(--g-font);--k:calc(var(--g-u,1)*1px);font-size:max(13px,calc(15*var(--k)));color:var(--g-ink);z-index:7;display:flex;justify-content:flex-end;align-items:stretch;padding:var(--g-top) var(--g-right) var(--g-bottom) var(--g-left);box-sizing:border-box}.ui-cp svg.ui-i,.ui-cp button svg{width:1em;height:1em;flex:none}
.ui-cp-p{pointer-events:auto;width:min(calc(560*var(--k)),60vw);display:flex;flex-direction:column;gap:calc(10*var(--k));background:var(--g-paper);border-radius:calc(16*var(--k));box-shadow:0 0 0 calc(2*var(--k)) var(--g-line),0 calc(6*var(--k)) calc(24*var(--k)) #0007;padding:calc(13*var(--k));box-sizing:border-box;margin-right:calc(58*var(--k));overflow:hidden}.ui-cp button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.ui-cp-t{display:flex;gap:calc(8*var(--k))}.ui-cp-t button{flex:1;padding:calc(8*var(--k));border-radius:calc(10*var(--k));font-weight:800;background:#0000000f;display:flex;justify-content:center;gap:.4em;align-items:center;min-height:40px;box-sizing:border-box}.ui-cp-t button.ui-now{background:var(--g-accent);color:var(--g-accent-ink,#fff)}.ui-cp button.ui-on{outline:calc(3*var(--k)) solid var(--g-accent);outline-offset:calc(2*var(--k))}
.ui-cp-map{position:relative;flex:1;min-height:calc(180*var(--k));border-radius:calc(12*var(--k));background:radial-gradient(120% 90% at 30% 20%,#f1dfb4,#dcbf88 70%,#c39f66);box-shadow:inset 0 0 calc(30*var(--k)) #7a511f66;overflow:hidden}.ui-cp-map>svg{position:absolute;inset:0;width:100%;height:100%}/*world*/.ui-cp-n{position:absolute;transform:translate(-50%,-50%);display:grid;justify-items:center;gap:calc(3*var(--k));color:#4a2f14;font-weight:800;font-size:.84em;text-align:center;line-height:1.05;max-width:calc(120*var(--k))}/*page*/.ui-cp button.ui-cp-n{position:absolute}.ui-cp-n i{width:calc(44*var(--k));height:calc(44*var(--k));min-width:36px;min-height:36px;border-radius:50%;display:grid;place-items:center;font-size:calc(25*var(--k));background:#b98d52;color:#fff6e0;box-shadow:0 0 0 calc(3*var(--k)) #fff3d6,0 3px 7px #0006}.ui-cp-n.geco-open i{background:#d2452f;animation:ui-cp-b 1.4s infinite alternate}.ui-cp-n.ui-done i{background:#3f9a56}.ui-cp-n.ui-shut{opacity:.42;filter:grayscale(1)}.ui-cp-n.ui-sel i{box-shadow:0 0 0 calc(5*var(--k)) #fff,0 0 0 calc(8*var(--k)) #d2452f}.ui-cp-n span{text-shadow:0 0 4px #f3e2bb,0 0 4px #f3e2bb}.ui-cp-n s{text-decoration:none;color:#d99a12;display:flex;font-size:1.05em}@keyframes ui-cp-b{to{transform:scale(1.09)}}
.ui-cp-c h3{margin:0;font:800 1.35em/1.1 var(--g-title,var(--g-font))}.ui-cp-c p{margin:calc(4*var(--k)) 0}.ui-cp-r{display:flex;flex-wrap:wrap;gap:calc(5*var(--k)) calc(12*var(--k));font-weight:700;font-size:.92em}.ui-cp-r span{display:flex;align-items:center;gap:.3em}.ui-cp-r em{font-style:normal;color:#c23a2a}.ui-cp-g{display:flex;gap:calc(8*var(--k));margin:calc(8*var(--k)) 0 0;align-items:center;flex-wrap:wrap}.ui-cp-d{width:calc(42*var(--k));height:calc(42*var(--k));min-width:36px;min-height:36px;border-radius:50%;display:grid;place-items:center;font-size:calc(24*var(--k));color:#fff!important;background:var(--c)!important;box-shadow:0 0 0 2px #fff,0 2px 6px #0006;position:relative}.ui-cp-d.ui-out{filter:grayscale(1) brightness(.75);opacity:.55}.ui-cp-d u{position:absolute;right:-4px;bottom:-4px;font-size:.55em;background:#c23a2a;border-radius:50%;width:1.6em;height:1.6em;display:grid;place-items:center;text-decoration:none}.ui-cp button.ui-cp-go{margin-left:auto;background:var(--g-accent);color:var(--g-accent-ink,#fff);font-weight:800;font-size:1.12em;border-radius:calc(12*var(--k));padding:calc(11*var(--k)) calc(24*var(--k));box-shadow:inset 0 calc(-4*var(--k)) 0 #0003}
.ui-cp-l{flex:1;overflow:auto;display:flex;flex-direction:column;gap:calc(9*var(--k));padding:calc(4*var(--k))}.ui-cp-h{display:grid;grid-template-columns:auto 1fr;gap:calc(4*var(--k)) calc(11*var(--k));background:#0000000d;border-radius:calc(12*var(--k));padding:calc(9*var(--k)) calc(11*var(--k))}.ui-cp-h b{font-size:1.08em}.ui-cp-h small{opacity:.8;font-weight:700}.ui-cp-h .ui-cp-g{grid-column:1/3;margin:0}.ui-cp-a{display:flex;align-items:center;gap:.4em;border-radius:99px;padding:calc(5*var(--k)) calc(11*var(--k));background:#0000000f!important;font-weight:700;font-size:.88em;min-height:32px}.ui-cp-a.ui-has{background:#3f9a5630!important}.ui-cp-a.ui-no{opacity:.45}.ui-cp-say{font-size:.88em;min-height:2.5em;margin:0;font-weight:600}
.ui-root.ui-tall .ui-cp,.ui-tall .ui-cp{align-items:flex-end;padding:calc(var(--g-top) + 60px) 8px 8px}.ui-tall .ui-cp-p{width:100%;margin:0;height:72%}@media (max-height:480px){.ui-cp-p{gap:6px;padding:9px}.ui-cp-map{min-height:112px}.ui-cp-c p{margin:2px 0;font-size:.9em}.ui-cp-n span{display:none}.ui-cp-n.ui-sel span{display:block}}`

export class Campaign {
  run: CampaignRun; /** The battle that is being fought, if one is. */ battle?: Battle; readonly keys: string[]; private pic = ''; private tab: 'map' | 'team' = 'map'; private el?: HTMLElement; private layer: any; private told = t`Point at something to read what it does.`
  constructor(readonly g: Game, readonly o: CampaignOptions) {
    this.keys = Object.keys(o.missions); if (!this.keys.length) fail('g.campaign() has no missions.', "Example: missions: { bridge: { name: 'The Bridge', foes: '3 raider' } }."); const sv = g.save as any, fresh = g.sceneParams?.mode === 'new' && (g.session as any).$campaignFrom !== g.sceneName; this.prove()
    if (!sv.$campaign || fresh) { sv.$campaign = this.start(); delete sv.$battle } (g.session as any).$campaignFrom = g.sceneName; g.onEnd(() => { if (g.sceneName === 'title') (g.session as any).$campaignFrom = 'title' }); this.run = sv.$campaign
    if (g.demo) { this.camp(true); return } const p = g.sceneParams?.mission as string | undefined; if (p) { if (!o.missions[p]) fail(`g.campaign(): there is no mission "${p}".`, suggest(p, this.keys)); this.run.at = p; if (!this.run.squad.length) this.run.squad = this.choice(p) }
    if (this.run.at) void this.fight(this.run.at); else void this.open()
  }
  private start(): CampaignRun { return { done: {}, closed: [], late: [], team: this.team(), points: 0, items: [], at: '', squad: [], talk: [], turns: 0, kills: 0 } }
  private member(h: string | BattleHero): Member { return { key: typeof h === 'string' ? h : h.name ?? h.like ?? 'hero', hero: h, wounds: 0, learnt: [] } }
  /** Who is there from the beginning. Two of a kind are two people: each learns, rests and is chosen by a name of their own. */
  private team(): Member[] { const out: Member[] = []; for (const h of this.o.heroes) { const m = this.member(h), called = m.key; let n = 1; while (out.some((x) => x.key === m.key)) m.key = `${called} ${++n}`; if (n > 1) { m.hero = { ...(typeof h === 'string' ? { like: h } : h), name: `${this.nameOf(m)} ${n}` }; this.names.delete(m.key) } out.push(m) } return out }
  /** Finds what is wrong with missions before anybody plays them. */
  private prove() { const o = this.o, all = { ...ABILITIES, ...o.abilities }; for (const [k, m] of Object.entries(o.missions)) { check(m, 'CampaignMission', `missions.${k}`); for (const a of [m.after ?? []].flat()) if (!o.missions[a]) fail(`The mission "${k}" comes after "${a}", which does not exist.`, suggest(a, this.keys)); if (m.instead && !o.missions[m.instead]) fail(`The mission "${k}" closes "${m.instead}", which does not exist.`, suggest(m.instead, this.keys)); if (m.reward) check(m.reward, 'CampaignReward', `missions.${k}.reward`); if (m.reward?.join && o.heroes.some((h) => this.member(h).key === this.member(m.reward!.join!).key)) warn(`The mission "${k}" gives "${this.member(m.reward.join).key}", who is there from the beginning: nobody joins.`, "Give the second one a name: reward: { join: { like: 'knight', name: 'Bram' } }."); if (m.reward?.item && !o.items?.[m.reward.item]) fail(`The mission "${k}" gives "${m.reward.item}", which is not in items.`, suggest(m.reward.item, Object.keys(o.items ?? {}))) } for (const [k, l] of Object.entries(o.learn ?? {})) for (const a of l) if (!(a in all)) fail(`learn.${k} names the ability "${a}", which does not exist.`, suggest(a, Object.keys(all))) }
  private before(k: string): string[] { const m = this.o.missions[k], i = this.keys.indexOf(k); return m.after !== undefined ? [m.after].flat() : i ? [this.keys[i - 1]] : [] }
  /** Missions that can be played now. One of several before it is enough if they exclude each other. */
  open_(): string[] { const { done, closed } = this.run; return this.keys.filter((k) => !(k in done) && !closed.includes(k) && this.before(k).every((b) => b in done || closed.includes(b)) && (!this.before(k).length || this.before(k).some((b) => b in done))) }
  private size(k: string) { return this.o.missions[k].squad ?? (k === this.end() ? 8 : this.o.squad ?? 4) }
  private end() { return this.keys.find((k) => this.o.missions[k].last) ?? this.keys[this.keys.length - 1] }
  private choice(k: string): string[] { const t = this.run.team, need = this.o.missions[k].needs ?? [], l = t.filter((m) => need.includes(m.key)).concat(t.filter((m) => !need.includes(m.key) && this.run.squad.includes(m.key)), t.filter((m) => !need.includes(m.key) && !this.run.squad.includes(m.key)).sort((a, b) => a.wounds - b.wounds)); return l.slice(0, this.size(k)).map((m) => m.key) }
  /** A member as it goes into battle: what it has learnt, wears and suffers. */
  private armed(m: Member): BattleHero { const it = m.item ? this.o.items?.[m.item] : undefined, base: BattleHero = typeof m.hero === 'string' ? { like: m.hero } : { ...m.hero }, T = tables({ heroes: [m.hero], fighters: this.o.fighters, abilities: this.o.abilities, world: this.o.world }), D = T.kinds[T.heroes[0].k]; return { ...base, ...(it ? { hp: D.hp + (it.hp ?? 0), moves: D.moves + (it.moves ?? 0), power: (D.power ?? 0) + (it.power ?? 0), armour: (D.armour ?? 0) + (it.armour ?? 0) } : {}), learnt: [...m.learnt, ...(it?.ability ? [it.ability] : [])], ...(m.wounds ? { wounds: m.wounds * 2 } : {}) } }
  private async say(l: (string | [string, string])[]) { for (const x of l) { const [who, text] = Array.isArray(x) ? x : ['', x]; await (this.g as any).say(this.folk.get(who) ?? who, text) } }

  // ---- a battle
  private async fight(k: string) {
    const g = this.g, o = this.o, r = this.run, m = o.missions[k], { text: _t, after: _a, instead: _i, late, reward: _r, squad: _s, needs: _n, camp: _c, spot: _p, last: _l, ...b } = m, squad = r.squad.map((n) => r.team.find((x) => x.key === n)).filter((x): x is Member => !!x), foes = [b.foes ?? [], r.late.includes(k) && late ? late : []].flat().join(', '), n = this.keys.indexOf(k)
    this.battle = openBattle(g, { fighters: o.fighters, abilities: o.abilities, world: o.world, seed: n + 1, name: k, ...b, ...(foes ? { foes } : {}), heroes: squad.map((x) => this.armed(x)), onWin: (x) => { if (b.onWin) b.onWin(x); void this.won(k, x) }, onLose: (x) => { if (b.onLose) b.onLose(x); void this.lost(k, x) } }); (g as any).battles.push(this.battle)
  }
  private async lost(k: string, x: BattleResult) { const g = this.g, id = await (g as any).menu({ title: t`The day is lost`, text: x.why, items: [{ id: 'again', label: t`Try again`, icon: 'restart' }, { id: 'camp', label: t`Back to the camp`, icon: 'campfire' }] }); void k; if (id !== 'again') this.run.at = ''; g.go(g.sceneName, {}) }
  private async won(k: string, x: BattleResult) {
    const g = this.g, r = this.run, m = this.o.missions[k], was = this.open_(), R = m.reward ?? {}, rows: any[] = [{ icon: 'star', label: t`Stars`, value: `${num(x.stars)} / ${num(3)}`, kind: 'good' }]; const best = Math.max(r.done[k] ?? 0, x.stars); r.done[k] = best; r.at = ''; r.turns += x.turns; r.kills += x.kills
    for (const u of r.team) { if (r.squad.includes(u.key)) { const name = typeof u.hero === 'string' ? undefined : u.hero.name; if (this.o.wounds !== false && x.fallen.some((f) => f === name || f === this.nameOf(u))) { u.wounds = Math.min(2, u.wounds + 1); rows.push({ icon: 'bandage', label: t`${this.nameOf(u)} is wounded`, value: `−${num(2)}`, kind: 'bad' }) } } else if (u.wounds) { u.wounds--; rows.push({ icon: 'heal', label: t`${this.nameOf(u)} has rested`, value: `+${num(2)}`, kind: 'good' }) } }
    if (m.instead && !(m.instead in r.done)) r.closed.push(m.instead); for (const w of was) if (w !== k && this.o.missions[w].late && !r.late.includes(w)) r.late.push(w); const points = (R.points ?? 1) + (x.stars === 3 ? 1 : 0); r.points += points; rows.push({ icon: 'book', label: t`Points to learn with`, value: `+${num(points)}`, kind: 'good' })
    if (R.item) { r.items.push(R.item); const it = this.o.items![R.item]; rows.push({ icon: it.icon ?? 'gem', label: it.label, value: t`new` /* beside a thing somebody has found */, kind: 'good' }) } if (R.join) { const u = this.member(R.join); if (!r.team.some((q) => q.key === u.key)) { r.team.push(u); rows.push({ icon: 'user', label: t`${this.nameOf(u)} joins you`, value: '', kind: 'good' }) } } r.talk = [...(R.text ? [R.text] : []), ...(m.camp ?? [])]
    if (k === this.end()) { const stars = Object.values(r.done).reduce((a, n) => a + n, 0), most = Object.keys(r.done).length * 3; if (this.o.ending) await this.say(this.o.ending); (g.save as any).$campaignWon = true; if (this.o.onEnd) this.o.onEnd(r); else g.win({ title: t`The last stand held` /* the last battle is won */, stars: stars > most * 0.85 ? 3 : stars > most * 0.6 ? 2 : 1, stats: { [t`Stars`]: `${num(stars)} / ${num(most)}`, [t`Turns`]: r.turns, [t`Foes beaten`]: r.kills } } as any); delete (g.save as any).$campaign; return }
    await (g as any).report({ title: x.stars === 3 ? t`Beautifully done` : t`The day is won`, next: t`To the camp` /* button */, rows }); g.go(g.sceneName, {})
  }
  private names = new Map<string, any>()
  private kind(m: Member) { let D = this.names.get(m.key); if (!D) { const T = tables({ heroes: [m.hero], fighters: this.o.fighters, abilities: this.o.abilities, world: this.o.world }); this.names.set(m.key, D = T.kinds[T.heroes[0].k]) } return D }
  private nameOf(m: Member): string { const D = this.kind(m); return D.name ?? D.title }

  /** Plays the whole road without pictures, mission after mission with whoever has joined by then. */
  trial(careless = false): Trial[] {
    const o = this.o, team = this.team(), level = menuLevel(this.g); let points = 0; return this.keys.map((k, n) => {
      const m = o.missions[k], need = m.needs ?? [], squad = team.filter((x) => need.includes(x.key)).concat(team.filter((x) => !need.includes(x.key)).reverse()).slice(0, this.size(k)), S0 = { turn: 0 }; void S0; const s = m.star, opts = { fighters: o.fighters, abilities: o.abilities, world: o.world, seed: n + 1, level, ...m, heroes: squad.map((x) => this.armed(x)) }
      const t = tryOut(m.name ?? k, opts, careless, (S) => (s?.falls ? S.falls >= s.falls : s?.unhurt ? !S.hurt : s?.breaks ? S.broke >= s.breaks : S.turn <= (s?.turns ?? 8))); if (m.reward?.join) team.push(this.member(m.reward.join)); points += m.reward?.points ?? 1
      for (const x of team) { const like = typeof x.hero === 'string' ? x.hero : x.hero.like ?? '', a = (o.learn?.[x.key] ?? o.learn?.[like] ?? LEARN[like] ?? []).find((y) => !x.learnt.includes(y)); if (a && points > 0 && !careless) { x.learnt.push(a); points-- } } if (m.reward?.item) { const x = team.find((y) => !y.item); if (x) x.item = m.reward.item } return t
    })
  }

  // ---- the camp
  private folk = new Map<string, any>()
  private camp(title = false) {
    const g = this.g, r = this.run, last = Object.keys(r.done).pop(), place = this.o.place ?? this.o.missions[last ?? this.keys[0]].place ?? 'pass', T = makeBattle({ map: ['.........', '.........', '.........', '.........', '.........', '.........', '.........'], place, foes: 'raider', heroes: ['knight'], wind: 'none', seed: 7 }); T.S.units = []
    const st = new Stage(g, T, { place, ...(place === 'station' || place === 'dungeon' ? {} : { time: 20.2, weather: 'clear' }) }), n = r.team.length, y = 0; st.models('camp').put({ pos: [0, y, 0], body: 'none' }); g.fx('fire', [0, y + 0.12, 0], { scale: 1.1, light: false }); g.light({ pos: [0, 1.7, -0.3], color: '#ffab58', power: 2.2, range: 13, flicker: 0.25 }); for (const [x, z, a] of [[-4.6, 2.6, -0.7], [4.4, 3, 0.8], [0.4, 4.6, 0]]) st.models('tent', Math.abs(Math.round(x))).put({ pos: [x, y, z], rot: a, body: 'none' })
    r.team.forEach((m, i) => { const b = (i - (n - 1) / 2) * Math.min(0.62, 3.4 / n), a = b + (b < -0.01 ? -0.36 : 0.36), x = Math.sin(a) * 2.7, z = Math.cos(a) * 1.7 - 0.2, e = makeFigure(g, this.kind(m), 'hero', st.models, { pos: [x, y, z], rot: Math.PI + a }); try { if (e.can?.(i % 3 === 1 ? 'sit_idle' : 'idle')) e.rest = i % 3 === 1 ? 'sit_idle' : 'idle' } catch { /* stands */ } this.folk.set(m.key, e); this.folk.set(this.nameOf(m), e); if (m.wounds) g.fx('dizzy', e, { scale: 0.7, sfx: false }) })
    g.frame(() => { const w = g.render.width, h = g.render.height, tall = w < h, s = Math.sin(g.time * 0.13) * 0.9, off = title ? 0 : tall ? 0 : -2.3; g.camera.look([off + s, 3.1, -9.4], [off + s * 0.2, tall && !title ? -1.4 : 1.15, 0.4], tall ? 52 : 40); st.frame() }); const eye = new Vector3(0, 3, -9), mid = new Vector3(), none = new Set<number>(); g.update((dt) => st.tick(dt, eye, mid, none)); try { (g as any).music?.(title ? st.P.music : { style: 'calm' }) } catch { /* not packed */ } try { (g as any).ambience?.(['campfire', 'night']) } catch { /* not packed */ }
  }
  private async open() {
    const g = this.g, r = this.run; if (!r.told && this.o.intro) { this.camp(); await g.wait(0.6); await this.say(this.o.intro); r.told = true } else this.camp(); r.told = true; const only = this.open_(); if (!Object.keys(r.done).length && only.length === 1 && r.team.length <= this.size(only[0])) { this.march(only[0]); return }
    if (r.talk.length) { await g.wait(0.6); const l = r.talk.map((x) => (typeof x === 'string' ? x : [x[0], x[1]] as [string, string])); r.talk = []; await this.say(l) } this.pic = only[0] ?? ''; r.squad = this.pic ? this.choice(this.pic) : []
    styles('geco-campaign', CSS); this.el = document.createElement('div'); this.el.className = 'ui-cp'; g.ui.el.append(this.el); g.onEnd(() => { this.shut() }); this.draw(true)
  }
  private shut() { if (this.layer) { this.g.ui.nav.close(this.layer); this.layer = undefined } this.el?.remove() }
  /** @internal The same as battle.lead(): from the camp it sets out for the next battle. */
  lead(): boolean { if (this.battle) return this.battle.lead(); const k = this.layer && this.open_()[0]; if (k) this.march(k); return !!k }
  private march(k: string) { const r = this.run; if (!r.squad.length || r.squad.length > this.size(k)) r.squad = this.choice(k); r.at = k; this.shut(); (this.g as any).sfx?.('horn', { volume: 0.5 }); this.g.go(this.g.sceneName, {}) }
  private spot(k: string): [number, number] { const s = this.o.missions[k].spot; if (s) return s; const depth = (x: string): number => { const b = this.before(x); return b.length ? 1 + Math.max(...b.map(depth)) : 0 }, d = depth(k), row = this.keys.filter((x) => depth(x) === d), most = Math.max(1, ...this.keys.map(depth)); return [0.12 + 0.75 * d / most, 0.5 + (row.length > 1 ? (row.indexOf(k) / (row.length - 1) - 0.5) * 0.56 : Math.sin(d * 2.1) * 0.2)] }
  private draw(first = false) {
    const g = this.g, r = this.run, ui = g.ui, ic = (n: string) => iconSvg(g, n), el = this.el!, open = this.open_(), M = this.o.missions[this.pic], at = el.querySelector('.ui-on')?.getAttribute('data-k'); if (!M) this.tab = 'team'
    const nodes = this.keys.map((k) => { const [x, y] = this.spot(k), st = k in r.done ? 'done' : r.closed.includes(k) ? 'shut' : open.includes(k) ? 'open' : 'shut'; return `<button class="ui-cp-n ${st === 'open' ? 'geco-open' : `ui-${st}`} ${k === this.pic ? 'ui-sel' : ''}" ${st === 'open' ? `data-f data-k="m:${k}"` : ''} style="left:${x * 100}%;top:${y * 100}%"><i>${ic(st === 'done' ? 'check' : st === 'open' ? (this.o.missions[k].aim === 'boss' || k === this.end() ? 'crown' : 'crossed_swords') : 'lock')}</i><span>${esc(this.o.missions[k].name ?? k)}</span>${st === 'done' ? `<s>${ic('star').repeat(r.done[k])}</s>` : ''}</button>` }).join(''), road = this.keys.flatMap((k) => this.before(k).map((b) => { const [a, c] = this.spot(b), [x, y] = this.spot(k), mx = (a + x) * 50, w = b in r.done && !r.closed.includes(k); return `<path d="M${a * 100} ${c * 100} C${mx} ${c * 100} ${mx} ${y * 100} ${x * 100} ${y * 100}" fill="none" stroke="${w ? '#8a4a24' : '#a98452'}" stroke-width="${w ? 1.5 : 1}" stroke-dasharray="${w ? '3.2 2' : '1.2 2.4'}" stroke-linecap="round" vector-effect="none"/>` })).join('')
    let body = ''; if (this.tab === 'map' && M) {
      const T = tables({ fighters: { ...this.o.fighters, ...M.fighters }, abilities: { ...this.o.abilities, ...M.abilities }, world: M.world ?? this.o.world }), foes = new Map<string, number>(); for (const f of parseFoes([M.foes ?? [], ...(M.waves ?? []).map((w) => w.foes), r.late.includes(this.pic) && M.late ? M.late : []].flat().join(','), T.kinds, 'foes').concat(Object.values(M.legend ?? {}).filter((x) => x in T.kinds))) foes.set(f, (foes.get(f) ?? 0) + 1); const R = M.reward ?? {}, max = this.size(this.pic)
      body = `<div class="ui-cp-map"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${road}</svg>${nodes}</div><div class="ui-cp-c"><h3>${esc(M.name ?? this.pic)}</h3>${M.text ? `<p>${ui.rich(M.text)}</p>` : ''}${M.instead && !(M.instead in r.done) ? `<p><b>${esc(t`If you go here, ${this.o.missions[M.instead].name ?? M.instead} is lost.` /* another place on the map */)}</b></p>` : ''}<div class="ui-cp-r">${[...foes].map(([k, n]) => `<span>${ic(T.kinds[k].icon ?? 'user')}${n > 1 ? num(n) + '× ' : ''}${esc(T.kinds[k].title)}</span>`).join('')}</div><div class="ui-cp-r">${R.join ? `<span>${ic('user')}+ ${esc(this.nameOf(this.member(R.join)))}</span>` : ''}${R.item ? `<span>${ic(this.o.items![R.item].icon ?? 'gem')}${esc(this.o.items![R.item].label)}</span>` : ''}${r.late.includes(this.pic) ? `<em>${esc(t`They have had time to dig in.` /* the foes: there are more of them now */)}</em>` : ''}</div><div class="ui-cp-g">${r.team.map((m, i) => `<button class="ui-cp-d ${r.squad.includes(m.key) ? '' : 'ui-out'}" data-f data-k="s:${m.key}" style="--c:${heroColor(i)}" aria-label="${esc(this.nameOf(m))}">${ic(this.kind(m).icon ?? 'user')}${m.wounds ? `<u>${ic('bandage')}</u>` : ''}</button>`).join('')}<small>${ui.rich(t`*${r.squad.length} of ${Math.min(max, r.team.length)}* go` /* so many fighters go into battle */)}</small><button class="ui-cp-go" data-f data-first data-k="go">${esc(t`March` /* button: into battle, max 12 */)}</button></div></div>`
    } else { const all = { ...ABILITIES, ...this.o.abilities }; body = `<div class="ui-cp-l">${r.team.map((m, i) => { const D = this.kind(m), like = typeof m.hero === 'string' ? m.hero : m.hero.like ?? '', l = this.o.learn?.[m.key] ?? this.o.learn?.[like] ?? LEARN[like] ?? []; return `<div class="ui-cp-h"><div class="ui-cp-d" style="--c:${heroColor(i)}">${ic(D.icon ?? 'user')}</div><div><b>${esc(this.nameOf(m))}</b> <small>${D.name ? esc(D.title) : ''} · ${num(D.hp)}${ic('heart').replace('<svg', '<svg class="ui-i" style="display:inline;vertical-align:-.1em"')}${m.wounds ? ` ${esc(t`−${m.wounds * 2} wounded` /* so many hearts fewer */)}` : ''}</small></div><div class="ui-cp-g">${l.map((a) => `<button class="ui-cp-a ${m.learnt.includes(a) ? 'ui-has' : r.points ? '' : 'ui-no'}" data-f data-k="l:${m.key}:${a}">${ic(m.learnt.includes(a) ? 'check' : makeAbility(a, all).icon!)}${esc(makeAbility(a, all).label)}${m.learnt.includes(a) ? '' : ` · ${num(1)}`}</button>`).join('')}${r.items.length ? `<button class="ui-cp-a ${m.item ? 'ui-has' : ''}" data-f data-k="i:${m.key}">${ic(m.item ? this.o.items![m.item].icon ?? 'gem' : 'backpack')}${m.item ? esc(this.o.items![m.item].label) : esc(t`Nothing worn` /* a fighter has no amulet or armour on */)}</button>` : ''}</div></div>` }).join('')}</div><p class="ui-cp-say">${this.told}</p>` }
    el.innerHTML = `<div class="ui-cp-p"><div class="ui-cp-t"><button data-f data-k="t:map" class="${this.tab === 'map' ? 'ui-now' : ''}">${ic('map')}${esc(t`The road` /* a tab: the map of the campaign */)}</button><button data-f data-k="t:team" class="${this.tab === 'team' ? 'ui-now' : ''}">${ic('people')}${esc(t`Fighters` /* a tab: one's own people */)}${r.points ? ` (${num(r.points)})` : ''}</button></div>${body}</div>`
    for (const b of el.querySelectorAll<HTMLElement>('[data-k]')) { b.addEventListener('pick', () => this.act(b.dataset.k!)); b.addEventListener('light', () => this.explain(b.dataset.k!)) } if (!this.layer) this.layer = ui.nav.open({ el, at: null, light: true, picks: true } as any); else { this.layer.at = null; const b = at && el.querySelector<HTMLElement>(`[data-k="${at}"]`); if (b) ui.nav.focus(b, true) } void first
  }
  private explain(k: string) { const [what, , a] = k.split(':'), p = this.el?.querySelector('.ui-cp-say'), all = { ...ABILITIES, ...this.o.abilities }; if (what === 'l' && p) p.innerHTML = this.told = this.g.ui.rich(`*${shown(makeAbility(a, all).label)}*: ${shown(makeAbility(a, all).text ?? describe(makeAbility(a, all)))}`); else if (what === 'i' && p) { const m = this.run.team.find((x) => x.key === k.slice(2)), it = m?.item ? this.o.items![m.item] : undefined; p.innerHTML = this.told = this.g.ui.rich(it ? `*${shown(it.label)}*: ${it.text !== undefined ? shown(it.text) : [it.hp && t.n(it.hp, { one: '{count} more heart', other: '{count} more hearts' }) /* what an amulet does */, it.moves && t.n(it.moves, { one: '{count} more square', other: '{count} more squares' }) /* how far somebody walks */, it.power && t`${it.power} more damage`, it.armour && t`${it.armour} armour`, it.ability && `*${shown(makeAbility(it.ability, all).label)}*`].filter(Boolean).join(' · ')}` : t`Press to put something on.` /* an amulet, armour */) } }
  private act(k: string) {
    const r = this.run, [t, a, b] = k.split(':'), g = this.g, find = (n: string) => r.team.find((x) => x.key === n)!; if (t === 'go') { this.march(this.pic); return } if (t === 't') this.tab = a as any; else if (t === 'm') { this.pic = a; r.squad = this.choice(a) } else if (t === 's') { const need = this.o.missions[this.pic].needs?.includes(a), max = this.size(this.pic); if (r.squad.includes(a)) { if (need || r.squad.length < 2) (g as any).sfx('ui_error'); else r.squad = r.squad.filter((x) => x !== a) } else r.squad = [...r.squad.slice(r.squad.length >= max ? 1 : 0), a] }
    else if (t === 'l') { const m = find(a); if (m.learnt.includes(b)) { m.learnt = m.learnt.filter((x) => x !== b); r.points++ } else if (r.points > 0) { m.learnt = [...m.learnt, b]; r.points--; g.fx('levelup', this.folk.get(a)) } else (g as any).sfx('ui_error') } else if (t === 'i') { const m = find(a), free = ['', ...r.items.filter((x) => x === m.item || !r.team.some((q) => q.item === x))], n = free[(free.indexOf(m.item ?? '') + 1) % free.length]; if (n) m.item = n; else delete m.item } this.draw()
  }
}
export function openCampaign(g: Game, o: CampaignOptions): Campaign { check(o, 'CampaignOptions', 'g.campaign'); if (!o?.heroes?.length || !o.missions) fail('g.campaign() needs heroes and missions.', "Example: g.campaign({ heroes: ['knight', 'archer'], missions: { bridge: { name: 'The Bridge', foes: '3 raider' } } })."); return new Campaign(g, o) }
