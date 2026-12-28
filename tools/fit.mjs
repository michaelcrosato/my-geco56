// ./geco play my-game --auto --fit: how much health should every wave of a tower defence have, so that each level presses as much as one at its place should? A careful and a casual builder
// play it over and over, unseen, and the waves grow or shrink with how near they came to the castle. Nothing is written into the game: the lists are for copying.
import { LEVELS, need, opening, pool, say, twice } from './run.mjs'

const mix = (a, b, k) => a + (b - a) * k, ROUNDS = 5
/** How far the first of a wave may come, from where the first shot hit somebody (0) to the castle (1; more costs lives), at the first and at the last wave of a level. place: 0 for the first level, 1 for the last. The casual builder is the measure of the early levels, the careful one of the late. */
const AIM = { careful: (place) => [mix(0.28, 0.38, place), mix(0.6, 1, place)], casual: (place) => [mix(0.42, 0.6, place), mix(0.98, 1.35, place)] }
/** What some rounds say: by how much the health of each wave should change (k), and how far all of it is from what it should be (off). runs: [who, { far, hit, lost, of }]. */
export function press(runs, waves, place) {
  const near = (f, i) => f.lost[i] ? 1.03 + f.lost[i] / f.of * 0.5 : f.far[i] === undefined ? undefined : Math.max(0, f.far[i] - f.hit[i]) / (1 - Math.min(0.9, f.hit[i])); let off = 0
  // Whoever is pressed more than he should be decides. A wave that nobody has seen comes after one that was too much.
  const k = Array.from({ length: waves }, (_, i) => { const k = Math.min(...Object.keys(AIM).map((who) => { const l = runs.filter(([w]) => w === who).map(([, f]) => near(f, i)).filter((x) => x !== undefined), [a, b] = AIM[who](place); return l.length ? mix(a, b, waves > 1 ? i / (waves - 1) : 1) / Math.max(0.05, l.reduce((s, x) => s + x, 0) / l.length) : Infinity })); if (k === Infinity) return 0.85; off += Math.abs(Math.log(k)) / waves; return k })
  return { k, off }
}
/** The next try: not all of the way at once, because every wave changes what is there against the ones after it. */
export const next = (hp, k) => hp.map((x, i) => Math.max(0.5, x * Math.min(1.5, Math.max(0.65, k[i])) ** 0.8))
/** One round in the page: with other health, if there is any, and with a note of how far each wave came. */
const RUN = (o) => `async (t, g) => {
  const o = ${JSON.stringify(o)}; await t.start(o.scene ?? 'play', o.params); const S = g.sieges[0], far = [], hit = []; if (o.hp) S.waves.forEach((w, i) => { w.hp = o.hp[i] })
  g.update(() => { if (g.over || !S.n) return; let m = far[S.n - 1] ?? 0, h = hit[S.n - 1] ?? 1; for (const f of S.foes) { const i = S.roads.indexOf(f._route?.r); if (i < 0) continue; const k = f.along / S.to[i]; m = Math.max(m, k); if (k < h && f.hp < f.maxHp) h = k } far[S.n - 1] = m; hit[S.n - 1] = h })
  const r = await t.command({ seconds: 2400, clumsy: o.who === 'clumsy', casual: o.who === 'casual' }); window.__found = { ...r, far, hit, lost: S.summary().list.map((w) => w.lost), waves: S.waves.map(({ foes, title, text, road, every, hp }) => ({ foes: foes.map(([k, n]) => n + ' ' + k).join(', '), title, text, road, every, hp })) }
}`
/** Gives what the last rounds found, with the health that fits, and whether that is all of the menu; told(line) hears each level as it is done. */
export async function fit(built, ways, flags, plain, told) {
  const found = await pool(ways, (way) => twice(async () => {
    const s = await need(built, { ...opening(flags, built), sees: false, tool: { scene: String(way.scene ?? 'play'), lenient: true, quality: 'low', ...(way.params ? { params: way.params } : {}) } }), params = { ...way.params, ...plain }
    const go = async (who, seed, hp) => { const r = await s.pilot(RUN({ scene: way.scene, params: { ...params, seed }, hp, who }), { limit: 600 }), f = s.dead ? null : await s.page.evaluate(() => { const f = window.__found; window.__found = undefined; return f }); if (!f) throw Object.assign(new Error(r.error?.message ?? 'The round did not end.'), { crashed: s.dead }); return f }
    const all = (await s.page.evaluate(LEVELS)).map((r) => r.params?.level), i = all.indexOf(way.params?.level), place = i >= 0 && all.length > 1 ? i / (all.length - 1) : 0.5 /* a level is as hard as its place in the menu asks */; let hp, best, least = Infinity
    for (let n = 0; n < ROUNDS; n++) {
      const both = [['careful', await go('careful', 1, hp)], ['casual', await go('casual', n % 2 + 1, hp)]]; hp ??= both[0][1].waves.map((w) => w.hp); const { k, off } = press(both, hp.length, place)
      if (off < least && both.every(([, f]) => f.far.length === hp.length)) { least = off; best = hp } best ??= hp; hp = next(hp, k)
    }
    best = best.map((x) => Math.round(x * 20) / 20); const last = []; for (const [who, seed] of [['careful', 1], ['casual', 1], ['casual', 2], ['clumsy', 1], ['clumsy', 2]]) last.push(await go(who, seed, best)); await s.close(); return { last, of: all.length }
  }), ({ last }, way) => {
    const list = last[0].waves.map((w) => { const o = Object.fromEntries(Object.entries(w).filter(([k, v]) => v !== undefined && !(k === 'hp' && v === 1))); return Object.keys(o).length === 1 ? quoted(o.foes) : `{ ${Object.entries(o).map(([k, v]) => `${k}: ${typeof v === 'string' ? quoted(v) : v}`).join(', ')} }` })
    told(`${say(way.params) || 'the level'}\n  waves: [${list.join(', ')}]\n  how far each came: careful ${far(last[0])} · casual ${far(last[1])}`); const much = last[0].waves.flatMap((w, i) => w.hp > 4 ? [i + 1] : []); if (much.length) told(`  Wave ${much.join(', ')}: rather more or tougher foes than so much health each.`)
    const few = last[0].waves.flatMap((w, i) => w.hp <= 0.55 ? [i + 1] : []); if (few.length) told(`  Wave ${few.join(', ')}: even with half their health too much. Send fewer, or give more gold at the start.`)
  }); return { found: found.flatMap((x) => x.last), whole: found.length >= found[0].of }
}
const quoted = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`, far = (f) => f.far.map((x, i) => f.lost[i] ? `−${f.lost[i]}` : `${Math.round(x * 100)}%`).join(' ')
