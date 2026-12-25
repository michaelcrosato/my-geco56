// How a bot plays games of building and choosing, seen from above, with nobody to walk about: tower defence (g.builder, g.siege, g.picker), towns, battles.
import type { Game } from '../game'
import type { Bot } from './bot'

export interface CommandOptions {
  /** Seconds of game time. Default 900, for a town 5400. */
  seconds?: number
  /** Builds at random, slowly, and seldom upgrades. */
  clumsy?: boolean
  /** Builds what it can pay near the road without much thought, and raises something now and then. */
  casual?: boolean
  /** A scene or a test: it stops there. */
  until?: string | (() => unknown)
}
/** How it went for a bot that commanded: end is 'won', 'lost' or 'time'. The rest is there where the game has it. */
export interface Commanded { end: string; seconds: number; clumsy: boolean; [more: string]: unknown }

/** A plot, or a cell of a grid. */
interface Site { pos: { x: number; z: number } }
/** Is this such a game? */
export const builds = (g: Game) => !!(g.towns?.length || g.sieges?.length || g.builders?.length || g._pickers?.length || g.battles?.length || g.campaigns?.length)

/** Spends the money on what does most for it at the places that see most of the road, and lets the waves come. */
export async function command(bot: Bot, o: CommandOptions = {}): Promise<Commanded> {
  const odd = Object.keys(o).find((k) => !['until', 'seconds', 'clumsy', 'casual'].includes(k)); if (odd) throw new Error(`command() has no option "${odd}". It takes seconds, clumsy, casual and until.`)
  const { g, player } = bot, { seconds: most = 900, clumsy = false, casual = false, until } = o; if (g.towns?.length) return mayor(bot, o)
  const war = () => g.campaigns?.[0] ?? g.battles?.at(-1), tried = bot.quick && war()?.trial(clumsy) // many times over, without pictures; where somebody watches it is fought once, order by order
  if (tried) return { end: tried.every((m) => m.won >= 0.5) ? 'won' : 'lost', seconds: Math.round(tried.reduce((a, m) => a + m.turns * 25, 0)), clumsy, stage: g.sceneParams?.level, level: g.config.menu && g.config.menu.options?.difficulty ? String(g.option('difficulty')).toLowerCase() : 'normal', missions: tried }
  let spent = 0, luck = 7919 + Math.abs(Math.round(Number(g.seed) || 1)) % 1e6, wait = g.campaigns?.length ? 2.5 : 0 /* the camp is worth a look */, was = 0; const rnd = () => (luck = Math.imul(luck, 48271) % 2147483647, Math.abs(luck) / 2147483647), any = <T>(l: T[]) => l[Math.floor(rnd() * l.length)]
  const out = (end: string): Commanded => {
    const S = g.sieges?.[0], B = g.builders?.[0], tally = S ? Object.entries(S.tally) : []
    return { end, seconds: Math.round(spent), clumsy, ...(casual ? { casual } : {}), stage: g.sceneParams?.level, ...(S ? { level: S.level, wave: S.n, waves: S.waves.length, lives: g.state.lives, of: S.most, foes: Object.fromEntries(tally.map(([k, x]) => [S.kinds[k].label, { met: x.met, beaten: x.beaten, seconds: 0, dealt: 0, taken: x.leaked * S.kinds[k].harm }])) } : {}), ...(B ? { built: B.built.length, gold: Math.round(g.state[B.purse]) } : {}), ...(end === 'lost' && S ? { killedBy: tally.map(([k, x]) => [S.kinds[k].label, x.leaked * S.kinds[k].harm] as const).sort((a, b) => b[1] - a[1])[0]?.[0] } : {}) }
  }
  /** Metres of road that a place sees. */
  const sees = new Map<string, number>(), cover = (p: { x: number; z: number }, r: number) => { const key = `${p.x.toFixed(1)}/${p.z.toFixed(1)}/${r}`; let n = sees.get(key); if (n === undefined) { n = 0; for (const w of g.sieges?.[0]?.roads ?? g.boards?.[0]?.routes ?? []) for (let d = 0; d < w.length; d += 0.4) { const q = w.at(d).pos; if (Math.hypot(q.x - p.x, q.z - p.z) <= r) n += 0.4 } sees.set(key, n) } return n }
  for (;;) {
    if (g.time < was - 0.001) sees.clear(); was = g.time; if (g.over) return out(g.won ? 'won' : 'lost'); if (until && (typeof until === 'function' ? until() : g.sceneName === until)) return out(typeof until === 'function' ? 'until' : until); if (spent >= most) return out('time'); await bot.wait(0.25); spent += 0.25
    const W = war(); if (g.ui?.busy && !W) { if (bot.quick) bot.answer(); continue }
    // The power of the castle for many at once, or for one who is nearly through.
    const siege = g.sieges?.[0]; if (siege?.o.power && siege.rest <= 0 && siege.foes.length && (siege.foes.length > 5 || siege.foes.some((f) => f._route && f.along > f._route.r.length * 0.75)) && (!clumsy || rnd() < 0.1)) { siege.power(); continue }
    const wish = g.abilities.wish(player, clumsy ? 0.2 : casual ? 0.5 : 0.9); if (wish && (!clumsy || rnd() < 0.1)) { const t = g.time; await bot.cast(wish.name, wish.at, wish.power).catch(() => { /* the ground was no good, or it was all over meanwhile */ }); spent += g.time - t; continue }
    if ((wait -= 0.25) > 0) continue; if (W) { wait = W.lead() ? 0.4 : 0; continue }
    wait = clumsy ? 8 + rnd() * 9 : casual ? 3 + rnd() * 5 : 1; const B = g.builders?.[0]; if (!clumsy) B?.built.find((b) => b.data.$held)?.data.$held() // something huge holds a tower: push it off
    if (!B) { const P = g._pickers?.[0], l = P?.list() ?? []; if (l.length) P.choose(player, any(l)); continue } if (!B.enabled) continue
    const on = B.o.on ?? 'plot', board = typeof on === 'object' && 'cells' in on ? on : undefined, sites = ((typeof on === 'string' ? g.all(on) : board?.cells ?? on) as Site[]).filter((s) => !B.on(s) && (!board?.o.can || board.o.can(s as never))), gold: number = g.state[B.purse], kinds = Object.values(B.kinds), S = g.sieges?.[0]
    const ahead = S ? S.waves.slice(S.n ? S.n - 1 : 0, S.n + 3).flatMap((w) => w.foes.map(([k]) => S.kinds[k])) : [], air = ahead.some((f) => f.fly), hard = ahead.some((f) => f.armour >= 0.4), raise = B.built.filter((b) => B.next(b) !== undefined && B.next(b)! <= gold), pays = kinds.filter((k) => k.stages[0].cost <= gold)
    if (clumsy) { if (raise.length && rnd() < 0.2) { B.upgrade(any(raise), player); continue } if (pays.length && sites.length) B.build(any(sites), any(pays).id, player); else if (raise.length) B.upgrade(any(raise), player); continue }
    if (casual) { const up = raise.filter((b) => b.ready), near = sites.map((s) => [s, cover(s.pos, 4.2)] as const).sort((a, b) => b[1] - a[1]).slice(0, Math.max(2, Math.ceil(sites.length * 0.6))).map((x) => x[0]); if (up.length && (!sites.length || rnd() < 0.4)) B.upgrade(any(up), player); else if (pays.length && near.length) B.build(any(near), any(pays).id, player); continue }
    // What a step is worth: harm a second along the road it sees, for its price; what the next waves call for counts more.
    type Kind = typeof kinds[number]; const crowd: Record<string, number> = { cannon: 2.2, mortar: 2.4, tesla: 2, fire: 2.2 }, magic = ['mage', 'tesla', 'fire', 'frost'], ground = ['cannon', 'mortar', 'fire'], like = (k: Kind) => k.like ?? '', has = (names: string[]) => B.built.filter((b) => names.includes(like(B.kinds[b.kind]))).length
    const worth = (k: Kind, s: Kind['stages'][number], p: { x: number; z: number }) => { const t = s.turret; if (!t) return s.earns ? S && S.n < S.waves.length * 0.35 ? s.earns[0] / s.earns[1] * 26 : 0 : 0; let v = (t.damage ?? 10) * (t.rate ?? 1) * (crowd[like(k)] ?? 1) * cover(p, t.range ?? 0); if (k.like === 'frost') v = has(['frost']) ? v : v * 2.5; v /= 1 + has([like(k)]) * 0.25; if (air && !ground.includes(like(k)) && !B.built.some((b) => !ground.includes(like(B.kinds[b.kind])) && b.gun)) v *= 3; if (hard && magic.includes(like(k)) && k.like !== 'frost' && !has(['mage', 'tesla', 'fire'])) v *= 2.5; return v }
    interface Step { cost: number; act(): void } let best: Step | undefined, top = 0, now: Step | undefined, high = 0; const see = (value: number, cost: number, act: () => void) => { const q = value / cost; if (q > top) { top = q; best = { cost, act } } if (cost <= gold && q > high) { high = q; now = { cost, act } } }
    for (const k of kinds) for (const p of sites) if (!B.refuses(p, k.id, player)) see(worth(k, k.stages[0], p.pos), k.stages[0].cost, () => B.build(p, k.id, player)); for (const b of B.built) { const k = B.kinds[b.kind], c = B.next(b); if (c !== undefined && b.ready) see((worth(k, k.stages[b.stage], b.pos) - worth(k, k.stages[b.stage - 1], b.pos)) * (sites.length && B.built.length < 6 ? 0.55 : 1.05), c, () => B.upgrade(b, player)) }
    // Saving for the best step is fine while nobody comes; under attack the best one that can be paid is better than none.
    if (best && best.cost > gold && now && high > top * (S?.foes.length ? 0.45 : 0.8)) best = now; if (best && best.cost <= gold) { best.act(); wait = 0.5 }
  }
}
/** A town (g.town) is run by a careful mayor, or by a careless one, many times as fast. Its seconds are those of the town at normal speed. */
async function mayor(bot: Bot, { seconds: most = 5400, clumsy = false, until }: CommandOptions): Promise<Commanded> {
  const { g } = bot, T = g.towns[0], t0 = T.sim.days, passed = () => (T.sim.days - t0) * T.sim.o.day; T.mayor(clumsy ? 'careless' : 'careful'); const out = (end: string): Commanded => ({ end, clumsy, stage: g.sceneParams?.level, level: String(g.sceneParams?.difficulty ?? 'normal').toLowerCase(), seconds: Math.round(passed()), town: T.report(), killedBy: T.report().killedBy })
  for (;;) { if (g.over) return out(g.won ? 'won' : 'lost'); if (until && (typeof until === 'function' ? until() : g.sceneName === until)) return out(typeof until === 'function' ? 'until' : until); if (passed() >= most) return out('time'); await bot.wait(0.5); if (g.ui?.busy && bot.quick) { const l = g.ui.nav.top, b = l?.el.querySelector<HTMLElement>('[data-f]:not(.ui-off)'); if (l?.ears) l.ears(); else b?.click(); await bot.wait(0.1) } }
}
