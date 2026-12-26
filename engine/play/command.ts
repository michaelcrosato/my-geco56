// How a bot plays games of building and choosing, seen from above, with nobody to walk about: tower defence (g.builder, g.siege, g.picker), towns, battles.
import type { Game } from '../game'
import type { Bot } from './bot'

export interface CommandOptions {
  /** Seconds of game time. Default 900, for a town 5400. */
  seconds?: number
  /** Builds at random, slowly, and seldom upgrades. */
  clumsy?: boolean
  /** Builds what it can pay near the road, follows the hints of the game, and raises something now and then. */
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
  let spent = 0, tap = 0, luck = 7919 + Math.abs(Math.round(Number(g.seed) || 1)) % 1e6, wait = g.campaigns?.length ? 2.5 : 0 /* the camp is worth a look */, was = 0; const rnd = () => (luck = Math.imul(luck, 48271) % 2147483647, Math.abs(luck) / 2147483647), any = <T>(l: T[]) => l[Math.floor(rnd() * l.length)]
  const out = (end: string): Commanded => {
    const S = g.sieges?.[0], B = g.builders?.[0], tally = S ? Object.entries(S.tally) : []
    return { end, seconds: Math.round(spent), clumsy, ...(casual ? { casual } : {}), stage: g.sceneParams?.level, ...(S ? { level: S.level, wave: S.n, waves: S.waves.length, lives: g.state.lives, of: S.most, foes: Object.fromEntries(tally.map(([k, x]) => [S.kinds[k].label, { met: x.met, beaten: x.beaten, seconds: 0, dealt: 0, taken: x.leaked * S.kinds[k].harm }])) } : {}), ...(B ? { built: B.built.length, gold: Math.round(g.state[B.purse]) } : {}), ...(S ? { why: S.summary().text } : {}), ...(end === 'lost' && S ? { killedBy: tally.map(([k, x]) => [S.kinds[k].label, x.leaked * S.kinds[k].harm] as const).sort((a, b) => b[1] - a[1])[0]?.[0] } : {}) }
  }
  /** Metres of road that a place sees. */
  const sees = new Map<string, number>(), cover = (p: { x: number; z: number }, r: number) => { const key = `${p.x.toFixed(1)}/${p.z.toFixed(1)}/${r}`; let n = sees.get(key); if (n === undefined) { n = 0; for (const w of g.sieges?.[0]?.roads ?? g.boards?.[0]?.routes ?? []) for (let d = 0; d < w.length; d += 0.4) { const q = w.at(d).pos; if (Math.hypot(q.x - p.x, q.z - p.z) <= r) n += 0.4 } sees.set(key, n) } return n }
  for (;;) {
    if (g.time < was - 0.001) sees.clear(); was = g.time; if (g.over) return out(g.won ? 'won' : 'lost'); if (until && (typeof until === 'function' ? until() : g.sceneName === until)) return out(typeof until === 'function' ? 'until' : until); if (spent >= most) return out('time'); await bot.wait(0.25); spent += 0.25
    const W = war(); if (g.ui?.busy && !W) { if (bot.quick) bot.answer(); continue }
    // The power of the castle for many at once, or for one who is nearly through.
    const siege = g.sieges?.[0]; if (siege?.o.power && siege.rest <= 0 && siege.foes.length && (siege.foes.length > 5 || siege.foes.some((f) => f._route && f.along > f._route.r.length * 0.75)) && (!clumsy || rnd() < 0.1)) { siege.power(); continue }
    const wish = g.abilities.wish(player, clumsy ? 0.2 : casual ? 0.5 : 0.9); if (wish && (!clumsy || rnd() < 0.1)) { const t = g.time; await bot.cast(wish.name, wish.at, wish.power).catch(() => { /* the ground was no good, or it was all over meanwhile */ }); spent += g.time - t; continue }
    { const B = g.builders?.[0], b = B?.built.find((b) => b.held); if (!b) tap = clumsy ? 6 : casual ? 2.5 : 0.8; else if ((tap -= 0.25) <= 0) { tap = clumsy ? 1.2 : casual ? 0.7 : 0.35; void B!.open(b, player); continue } } // something holds a tower: it is pressed free, by some sooner than by others
    if ((wait -= 0.25) > 0) continue; if (W) { wait = W.lead() ? 0.4 : 0; continue }
    wait = clumsy ? 8 + rnd() * 9 : casual ? 3 + rnd() * 5 : 1; const B = g.builders?.[0]
    if (!B) { const P = g._pickers?.[0], l = P?.list() ?? []; if (l.length) P.choose(player, any(l)); continue } if (!B.enabled) continue
    const on = B.o.on ?? 'plot', board = typeof on === 'object' && 'cells' in on ? on : undefined, sites = ((typeof on === 'string' ? g.all(on) : board?.cells ?? on) as Site[]).filter((s) => !B.on(s) && (!board?.o.can || board.o.can(s as never))), gold: number = g.state[B.purse], kinds = Object.values(B.kinds), S = g.sieges?.[0]
    const raise = B.built.filter((b) => B.next(b) !== undefined && B.next(b)! <= gold), pays = kinds.filter((k) => k.stages[0].cost <= gold)
    if (clumsy) { const up = (b: typeof raise[number]) => { const f = B.paths(b); B.upgrade(b, player, false, f.length ? any(f) : undefined) }; if (raise.length && rnd() < 0.2) { up(any(raise)); continue } if (pays.length && sites.length) B.build(any(sites), any(pays).id, player); else if (raise.length) up(any(raise)); continue }
    if (casual) { // near the road, by what he can pay; he does what the card and the lines after a wave tell him, and puts up nothing for neighbours that are not there
      const guns = B.built.filter((b) => b.gun).length, near = sites.map((s) => [s, cover(s.pos, 4.2)] as const).sort((a, b) => b[1] - a[1]).slice(0, Math.max(2, Math.ceil(sites.length * 0.6))).map((x) => x[0]), hint = S?.notes.hinted(), told = pays.find((k) => k.id === hint), fit = pays.filter((k) => k.stages[0].turret || guns > 2 && !B.built.some((b) => b.kind === k.id)), up = raise.filter((b) => b.ready && !b.held)
      if (up.length && (!sites.length || rnd() < 0.45)) { const b = any(up), f = B.paths(b); B.upgrade(b, player, false, f.length ? any(f) : undefined) } else if (near.length && fit.length) B.build(any(near), (told && rnd() < 0.7 ? told : any(fit)).id, player); continue
    }
    // What a step is worth: how much of what the next waves bring it hurts along the road it sees, for its price. What works on many counts for several where many come; what holds, marks or helps counts by what stands beside it.
    type Step = NonNullable<ReturnType<typeof B.step>>; type Gun = Step['turret']; const like = (k: typeof kinds[number]) => k.like ?? k.id, has = (id: string) => B.built.filter((b) => like(B.kinds[b.kind]) === id).length, help = (h: Step['helps']) => Array.isArray(h) ? { r: h[0], rate: h[1] } as { r: number; rate?: number; range?: number; damage?: number; leaves?: unknown; price?: number } : h
    /** Who comes with this wave and the next three: how much health on the road, how much in the air. */ const next = S ? S.waves.slice(S.n ? S.n - 1 : 0, S.n + 3).flatMap((w) => w.foes.map(([k, n]) => ({ f: S.kinds[k], n, hp: S.kinds[k].hp * n * w.hp }))) : [], all = next.reduce((n, x) => n + x.hp, 0) || 1
    const flies = (t: Gun) => !!t && (!t.can || !!t.can({ is: (x: string) => x === 'flying' })), many = (t: NonNullable<Gun>) => 1 + (t.splash ?? 0) * 0.8 + (t.bursts ?? 0) * 0.1 + Math.min(t.jumps ?? 0, 6) * 0.4 + (t.round ? 1.2 : 0) + (Math.min(t.shots ?? 1, 5) - 1) * 0.7
    /** Health a second it takes from those who come, in the air and on the road. */
    const harm = (t: Gun): [number, number] => { if (!t) return [0, 0]; const one = (t.damage ?? 10) * (t.rate ?? 1) * (t.salvo ?? 1) * (1 + ((t.grows ?? 1) - 1) * 0.5), M = many(t); if (!next.length) return [0, one * M]; const out: [number, number] = [0, 0]; for (const { f, n, hp } of next) { if (f.fly && !flies(t)) continue; const armour = /magic|fire|lightning|frost/.test(t.kind ?? '') ? 0 : f.armour * (t.kind === 'pierce' ? 0.4 : 1); out[f.fly ? 0 : 1] += hp / all * one * (f.boss || n < 3 ? 1 + (M - 1) * 0.25 : M) * (1 - armour) * (f.fly ? t.against?.flying ?? 1 : 1) } return out }
    const stands = B.built.reduce(([a, l], b) => { const [x, y] = harm(b.gun?.o), c = b.gun ? cover(b.pos, b.gun.o.range) : 0; return [a + x * c, l + y * c] }, [0, 0]), share = next.reduce((n, x) => n + (x.f.fly ? x.hp : 0), 0) / all, lacks = [share, 1 - share].map((s, i) => s ? Math.min(4, Math.max(0.4, s * (stands[0] + stands[1] + 60) / (stands[i] + 20))) : 0), total = (t: Gun) => { const [a, l] = harm(t); return a * lacks[0] + l * lacks[1] }
    /** What the towers do that stand within some metres. */ const beside = (p: Site['pos'], r: number, but?: object) => B.built.reduce((n, b) => n + (b !== but && b.gun && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) <= r ? total(b.gun.o) * cover(b.pos, b.gun.o.range) : 0), 0)
    const worth = (s: Step, p: Site['pos'], me?: object): number => {
      const t = s.turret, h = help(s.helps); let v = 0; if (s.earns) v += S ? S.n < S.waves.length * 0.35 ? s.earns[0] / s.earns[1] * 26 : 0 : 0; if (h) v += beside(p, h.r, me) * ((h.rate ?? 1) * (h.range ?? 1) * (h.damage ?? 1) - 1 + (h.leaves ? 0.25 : 0) + (1 - (h.price ?? 1)) * 0.2); if (!t) return v
      const r = t.range ?? 0, ill = typeof t.leaves === 'string' ? [t.leaves, undefined] as const : t.leaves ?? [], secs = ill[1]?.seconds ?? 1.5, rate = t.rate ?? 1, stops = /freeze|stun/.test(ill[0] ?? '') ? Math.min(0.5, secs * rate * 0.8) : ill[0] === 'slow' ? 0.3 : 0, holds = Math.min(0.6, stops + (t.spills && t.spills[0] !== 'fire' ? 0.25 : 0) + (t.pushes ?? 0) * rate * 0.12) / (1 + has('frost') * 0.7)
      return total(t) * cover(p, r) + beside(p, r, me) * (holds + ((t.marks ?? 1) - 1) * 0.6 + (share > 0.2 && t.grounds ? 0.15 : 0))
    }
    interface Deed { cost: number; act(): void } let best: Deed | undefined, top = 0, now: Deed | undefined, high = 0; const see = (value: number, cost: number, act: () => void) => { const q = value / cost; if (q > top) { top = q; best = { cost, act } } if (cost <= gold && q > high) { high = q; now = { cost, act } } }
    for (const k of kinds) { const s = k.stages[0], more = 1 / (1 + has(like(k)) * 0.2); for (const p of sites) if (!B.refuses(p, k.id, player)) see(worth(s, p.pos) * more, s.cost, () => B.build(p, k.id, player)) }
    for (const b of B.built) if (b.ready && !b.held) for (const f of B.paths(b).length ? B.paths(b) : [b.path]) { const s = B.step(b, 1, f), c = B.next(b, f); if (s && c !== undefined) see((worth(s, b.pos, b) - worth(B.step(b)!, b.pos, b)) * (sites.length && B.built.length < 6 ? 0.55 : 1.05), c, () => B.upgrade(b, player, false, f || undefined)) }
    // Saving for the best step is fine while nobody comes; under attack the best one that can be paid is better than none.
    if (best && best.cost > gold && now && high > top * (S?.foes.length ? 0.45 : 0.8)) best = now; if (best && best.cost <= gold) { best.act(); wait = 0.5 }
  }
}
/** A town (g.town) is run by a careful mayor, or by a careless one, many times as fast. Its seconds are those of the town at normal speed. */
async function mayor(bot: Bot, { seconds: most = 5400, clumsy = false, until }: CommandOptions): Promise<Commanded> {
  const { g } = bot, T = g.towns[0], t0 = T.sim.days, passed = () => (T.sim.days - t0) * T.sim.o.day; T.mayor(clumsy ? 'careless' : 'careful'); const out = (end: string): Commanded => ({ end, clumsy, stage: g.sceneParams?.level, level: String(g.sceneParams?.difficulty ?? 'normal').toLowerCase(), seconds: Math.round(passed()), town: T.report(), killedBy: T.report().killedBy })
  for (;;) { if (g.over) return out(g.won ? 'won' : 'lost'); if (until && (typeof until === 'function' ? until() : g.sceneName === until)) return out(typeof until === 'function' ? 'until' : until); if (passed() >= most) return out('time'); await bot.wait(0.5); if (g.ui?.busy && bot.quick) { const l = g.ui.nav.top, b = l?.el.querySelector<HTMLElement>('[data-f]:not(.ui-off)'); if (l?.ears) l.ears(); else b?.click(); await bot.wait(0.1) } }
}
