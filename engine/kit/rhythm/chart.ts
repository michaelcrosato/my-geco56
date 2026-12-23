// Charts: which notes of a song are played, on which lane, and how hard it gets. The same song and level always give the same chart.
import { fail, warn } from '../../core/errors'
import type { Song, SongNote, SongPart } from '../../audio/songs'

export type RhythmLevel = 'easy' | 'normal' | 'hard' | 'expert'
export const LEVELS: RhythmLevel[] = ['easy', 'normal', 'hard', 'expert']
export interface ChartNote {
  /** Beat on which it is hit. */
  t: number
  /** Lane from 0, the left one. */
  lane: number
  /** Beats it is held. Leave it out for a tap. */
  d?: number
  /** A slide: the lane it ends on after d beats. A finger moves over, keys and buttons are pressed one after the other. */
  to?: number
  /** Fills the power. */
  gold?: boolean
  /** Must not be touched. */
  avoid?: boolean
}
/** What a level allows: gaps in seconds, notes a second, how fine the beat is cut. */
interface Hand { gap: number; jack: number; nps: number; grid: number; hold: number; /** One hand may hold while the other plays. */ under: boolean; double: number; slide: number; /** After how many gaps there is one to avoid. */ avoid: number; /** Seconds a note to avoid needs round it. */ room: number; /** How faint a sound may be. */ least: number; rest: number; reach: number }
const HANDS: Record<RhythmLevel, Hand> = {
  easy: { gap: 0.42, jack: 0.6, nps: 1.35, grid: 1, hold: 2, under: false, double: 0, slide: 0, avoid: 0, room: 9, least: 0.35, rest: 1, reach: 1 },
  normal: { gap: 0.24, jack: 0.42, nps: 2.3, grid: 0.5, hold: 1.5, under: false, double: 0.06, slide: 0.05, avoid: 9, room: 0.5, least: 0.35, rest: 1, reach: 2 },
  hard: { gap: 0.145, jack: 0.27, nps: 3.7, grid: 0.25, hold: 1, under: true, double: 0.13, slide: 0.07, avoid: 7, room: 0.36, least: 0.16, rest: 0.5, reach: 3 },
  expert: { gap: 0.1, jack: 0.19, nps: 5.4, grid: 0.25, hold: 0.75, under: true, double: 0.18, slide: 0.07, avoid: 5, room: 0.26, least: 0.04, rest: 0.25, reach: 4 },
}
interface Cand { t: number; d: number; p: number; w: number; hits: number }
export type ChartPart = 'all' | 'tune' | 'drums'

/** Everything that could be a note, with how much one hears it. */
function hear(song: Song, s: SongPart, part: ChartPart, k: Hand): Cand[] {
  const all = song.notes(s.at, s.at + s.beats), by = new Map<number, Cand>(), tune = all.filter((n) => n.role === 'melody'), lead = tune.length > s.beats / 4 ? tune : [...tune, ...all.filter((n) => n.role === 'riff' || n.role === 'arp' || n.role === 'comp' || n.role === 'walk' || n.role === 'bass')]
  const add = (n: SongNote, w: number, sung: boolean) => {
    const q = Math.round(n.t / k.grid) * k.grid; if (Math.abs(q - n.t) > 0.04 && Math.abs(q - n.t) * 60 / song.bpm > 0.02) { if (k.grid > 0.25 || !sung) return } // off this level's grid: left to the band
    const t = Math.abs(q - n.t) <= 0.04 ? q : n.t, id = Math.round(t * 48), c = by.get(id); if (c) { c.w += w; if (sung && n.p) { c.p = c.p ? Math.max(c.p, n.p) : n.p; c.d = Math.max(c.d, n.d) } c.hits++ } else by.set(id, { t, d: sung ? n.d : 0.25, p: sung ? n.p : 0, w, hits: 1 })
  }
  if (part !== 'drums') for (const n of lead) add(n, (n.role === 'melody' ? 1.5 : n.role === 'arp' ? 0.45 : 0.6) * (0.6 + n.v * 0.6) + Math.min(0.5, n.d * 0.2), true)
  if (part === 'all' && k.nps > 3 && lead === tune) for (const n of all) if (n.role === 'arp' || n.role === 'riff' || n.role === 'comp' || n.role === 'bass' || n.role === 'walk') add(n, 0.32 * (0.6 + n.v * 0.6), !by.has(Math.round(n.t * 48)))
  const drum = part === 'tune' ? 0.12 : part === 'drums' ? 1.2 : 0.5
  for (const n of all) if (n.role === 'drum') { const big = /kick|taiko$|djembe|frame|timpani|boom/.test(n.part), back = /snare|clap|march|small/.test(n.part); if (part === 'drums' && !big && !back && k.nps < 3) continue; add({ ...n, p: big ? 40 : back ? 64 : 80 }, drum * (big || back ? 0.8 : 0.18) * (0.5 + n.v * 0.6), part === 'drums') }
  for (const c of by.values()) { const b = c.t - s.at; c.w += b % song.meter < 0.01 ? 0.55 : b % 2 < 0.01 ? 0.35 : b % 1 < 0.01 ? 0.25 : b % 0.5 < 0.01 ? 0 : -0.35 }
  return [...by.values()].sort((a, b) => a.t - b.t)
}

/** Makes the chart of a song for a level. */
export function makeChart(song: Song, level: RhythmLevel, lanes: number, part: ChartPart = 'all'): ChartNote[] {
  const k = HANDS[level], spb = 60 / song.bpm, out: ChartNote[] = [], half = (lanes - 1) / 2, mid = lanes % 2 ? half : -1
  /** 0 left thumb, 1 right thumb; the middle lane belongs to whoever is free. */ const hand = (l: number, free: number) => l === mid ? free : l < lanes / 2 ? 0 : 1
  let count = 0, was = -1, wasP = 0, wasT = -9, side = 1; const lastOn: number[] = Array(lanes).fill(-9), used: number[] = Array(lanes).fill(0)
  song.sections.forEach((s, si) => {
    if (s.name === 'ending') { const n = song.notes(s.at, s.at + 0.1); if (n.length) { const near = out.filter((x) => (s.at - x.t - (x.d ?? 0)) * spb < k.jack).map((x) => x.to ?? x.lane), order = Array.from({ length: lanes }, (_, i) => i).sort((a, b) => Math.abs(a - half) - Math.abs(b - half) || a - b), [one = 0, other] = order.filter((l) => !near.includes(l)); out.push({ t: s.at, lane: one, ...(level === 'easy' ? {} : { d: Math.max(1, song.meter - 1) }) }); if (k.double && other !== undefined) out.push({ t: s.at, lane: other, d: Math.max(1, song.meter - 1) }) } return }
    const next = song.sections[si + 1], turn = next && next.name !== s.name, last = s.at + s.beats - (turn ? k.rest : 0), all = hear(song, s, part, k).filter((c) => c.t < last - 0.01 && (si || c.t >= Math.min(4, s.beats / 2)))
    // Two bars at a time: the strongest first, as many as this level and this part of the song can bear.
    const P = 2 * song.meter, take: Cand[] = [], full = 0.62 + 0.5 * s.level
    for (let b = s.at; b < s.at + s.beats; b += P) {
      const most = Math.max(2, Math.round(k.nps * full * P * spb)), got: Cand[] = []
      for (const c of all.filter((x) => x.t >= b && x.t < b + P).sort((x, y) => y.w - x.w || x.t - y.t)) { if (got.length >= most) break; if (c.w < k.least) continue; const at = song.time(c.t); if ([...got, ...take.slice(-2)].every((x) => Math.abs(song.time(x.t) - at) >= k.gap - 0.002)) got.push(c) }
      take.push(...got.sort((x, y) => x.t - y.t))
    }
    // From pitches to lanes: up is right, the same figure is the same movement, and thumbs take turns when it is fast.
    let held: { lane: number; until: number } | undefined
    take.forEach((c, i) => {
      const inBar = c.t - s.at, phrase = Math.floor(inBar / P), near = take.filter((x) => Math.floor((x.t - s.at) / P) === phrase && x.p), lo = Math.min(...near.map((x) => x.p)), hi = Math.max(...near.map((x) => x.p)), gap = (c.t - wasT) * spb, after = take[i + 1], free = after ? after.t - c.t : 4
      if (held && c.t >= held.until - 0.01) held = undefined; if (held && !k.under) return
      const aim = c.p && hi > lo ? (c.p - lo) / (hi - lo) * (lanes - 1) : c.p ? half : (was < 0 ? half : was + (count % 2 ? 1 : -1)); let lane = 0, cost = 1e9
      for (let l = 0; l < lanes; l++) {
        if (held && (l === held.lane || hand(l, 1 - hand(held.lane, 0)) === hand(held.lane, 0))) continue
        let v = Math.abs(l - aim) * 1.1 + Math.min(1.5, 0.12 * (used[l] - Math.min(...used))); const same = l === was, quick = (c.t - lastOn[l]) * spb
        if (quick < k.jack) v += 9; else if (same) v += c.p && c.p === wasP ? 0.1 : 1.6; else if (c.p && c.p === wasP && gap < 0.7) v += 0.9
        if (was >= 0 && c.p && wasP && c.p !== wasP && Math.sign(l - was) !== Math.sign(c.p - wasP)) v += 0.8
        if (was >= 0 && gap < 0.22 && hand(l, 1 - side) === side) v += 1.3 * (0.22 - gap) / 0.1; if (was >= 0) v += Math.max(0, Math.abs(l - was) - k.reach) * 1.5
        if (v < cost - 1e-6) { cost = v; lane = l }
      }
      if (cost > 8.5) return
      const n: ChartNote = { t: c.t, lane }; count++; used[lane]++
      const long = Math.min(c.d >= 0.9 ? c.d : 0, k.under ? 4 : free - 0.5), room = Math.floor((long - 0.25 + 1e-6) * 2) / 2
      if (long >= k.hold && room >= Math.min(1, k.hold) && !held && s.name !== 'intro') { n.d = Math.min(room, 4); held = { lane, until: c.t + n.d + 0.25 } }
      const beat = inBar % song.meter < 0.01, strong = c.hits > 2 && c.w > 1.6, dice = ((count * 7919 + si * 31) % 101) / 101
      // Two at once on the great accents; a slide where a long note leads on to its neighbour.
      if (!held && k.double && strong && inBar % 1 < 0.01 && free * spb > k.gap * 1.6 && gap > k.gap * 1.6 && (beat && (inBar === 0 || s.name === 'chorus') || dice < k.double)) { const o = lanes - 1 - lane; if (o !== lane && (c.t - lastOn[o]) * spb > k.jack) { out.push({ t: c.t, lane: o }); lastOn[o] = c.t } }
      else if (k.slide && n.d && n.d <= 2 && after && dice < k.slide * 6) { const to = Math.max(0, Math.min(lanes - 1, lane + (after.p >= c.p ? 1 : -1))); if (to !== lane && (take[i + 1].t - c.t - n.d) * spb > k.gap) { n.to = to; lastOn[to] = c.t + n.d; if (held) held.until = c.t + n.d + 0.5 } }
      else if (k.slide && !n.d && free >= 1 && free * spb > 0.55 && c.p && dice < k.slide * 2 && !held) { const to = lane + (lane < half ? 1 : -1); if (to >= 0 && to < lanes) { n.to = to; n.d = 0.5; lastOn[to] = c.t + 0.5 } }
      out.push(n); lastOn[lane] = c.t + (n.to === undefined ? n.d ?? 0 : 0); was = n.to ?? lane; wasP = c.p; wasT = c.t; side = hand(was, 1 - side)
    })
  })
  out.sort((a, b) => a.t - b.t || a.lane - b.lane)
  // Gold: the end of every fourth bar line, and more of it in a chorus.
  for (const s of song.sections) for (let b = s.at; b < s.at + s.beats; b += 4 * song.meter) { const l = out.filter((n) => n.t >= b && n.t < b + 4 * song.meter && !n.avoid); for (const n of l.slice(-(s.name === 'chorus' ? 4 : 3))) n.gold = true }
  const kept = clean(out, lanes); return k.avoid ? clean(thorns(kept, song, lanes, k), lanes) : kept
}
/** Something not to touch, now and then, in a gap where nobody has to be quick and on a lane that is about to be free. */
function thorns(l: ChartNote[], song: Song, lanes: number, k: Hand) {
  const out: ChartNote[] = []; let n = 0; l.forEach((a, i) => { out.push(a); const b = l[i + 1]; if (!b) return; const end = a.t + (a.d ?? 0), room = song.time(b.t) - song.time(end), s = song.section(a.t); if (s.name === 'intro' || room < k.room || l.slice(Math.max(0, i - 4), i).some((x) => x.t + (x.d ?? 0) > a.t) || ++n % k.avoid) return
    const lane = Array.from({ length: lanes }, (_, x) => x).filter((x) => x !== b.lane && x !== (a.to ?? a.lane)).sort((x, y) => Math.abs(x - b.lane) - Math.abs(y - b.lane))[0]; out.push({ t: Math.round((end + b.t) * 2) / 4, lane, avoid: true }) }); return out
}
/** No lane may have to do two things at once. */
function clean(l: ChartNote[], lanes: number) {
  const busy = Array(lanes).fill(-9); return l.filter((n) => { const end = n.t + (n.d ?? 0); if (n.t < busy[n.lane] + (n.avoid ? 0.4 : 0.05) || n.to !== undefined && n.to !== n.lane && end < busy[n.to] + 0.05) return false; busy[n.lane] = Math.max(busy[n.lane], n.to === undefined ? end + (n.d ? 0.19 : 0) : n.t + 0.25); if (n.to !== undefined) busy[n.to] = end + 0.3; return true })
}

/** Looks over a chart somebody wrote, and says what is wrong with it. */
export function checkChart(list: ChartNote[], song: Song, lanes: number, where = 'g.rhythm({ chart })'): ChartNote[] {
  if (!Array.isArray(list)) fail(`${where} is not a list of notes.`, 'Example: [{ t: 4, lane: 0 }, { t: 5, lane: 2, d: 1 }]: t is the beat, d how many beats it is held.')
  const KNOWN = ['t', 'lane', 'd', 'to', 'gold', 'avoid'], out = list.map((n) => ({ ...n })).sort((a, b) => a.t - b.t || a.lane - b.lane), end = Array(lanes).fill(-1), named = (n: ChartNote) => `the note on beat ${n.t}`, whole = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < lanes
  for (const n of out) {
    const odd = Object.keys(n).find((k) => !KNOWN.includes(k)); if (odd) fail(`${where}: ${named(n)} has "${odd}", which is not part of a note.`, `A note has ${KNOWN.join(', ')}.`)
    if (typeof n.t !== 'number' || !Number.isFinite(n.t) || n.t < 0) fail(`${where}: a note has t: ${n.t}.`, 't is the beat it is hit on, counted from 0 at the start of the song.')
    if (!whole(n.lane)) fail(`${where}: ${named(n)} is on lane ${n.lane}.`, `The game has ${lanes} lanes: 0 to ${lanes - 1}.`)
    if (n.to !== undefined && !whole(n.to)) fail(`${where}: ${named(n)} slides to lane ${n.to}.`, `The game has ${lanes} lanes: 0 to ${lanes - 1}.`)
    if (n.to !== undefined && !(n.d! > 0)) fail(`${where}: ${named(n)} slides, but not for how long.`, 'Give it d, the beats it takes: { t: 8, lane: 1, to: 2, d: 0.5 }.')
    if (n.d !== undefined && !(n.d >= 0)) fail(`${where}: ${named(n)} has d: ${n.d}.`, 'd is how many beats it is held. Leave it out for a tap.')
    if (n.avoid && n.d) fail(`${where}: ${named(n)} is to be avoided and held.`, 'Notes to avoid have no d.')
    if (n.t < end[n.lane] - 1e-6) fail(`${where}: ${named(n)} comes on lane ${n.lane} while the one before it there is still held (until beat ${end[n.lane]}).`, 'Shorten that one, or use another lane.')
    if (n.t === end[n.lane] && n.t) fail(`${where}: two notes on lane ${n.lane} at beat ${n.t}.`, 'Leave one out, or move it to another lane.')
    if (n.t + (n.d ?? 0) > song.beats + 1e-6) fail(`${where}: ${named(n)} ends on beat ${n.t + (n.d ?? 0)}, but the song has ${song.beats} beats.`, 'song.sections tells where each part begins, song.beats how long it is.')
    end[n.to ?? n.lane] = n.t + (n.d ?? 0)
  }
  const at = new Map<number, number>(); for (const n of out) if (!n.avoid) at.set(n.t, (at.get(n.t) ?? 0) + 1); const three = [...at].find(([, c]) => c > 2); if (three) warn(`${where}: ${three[1]} notes at once on beat ${three[0]}.`, 'On a phone two thumbs play: two at once is the most.')
  return out
}
/** How hard a chart is, from 1 to 10, by its busiest eight seconds. */
export function hardness(l: ChartNote[], song: Song) { const t = l.filter((n) => !n.avoid).map((n) => song.time(n.t)); let top = 0; for (let i = 0, j = 0; i < t.length; i++) { while (t[i] - t[j] > 8) j++; top = Math.max(top, i - j + 1) } return Math.max(1, Math.min(10, Math.round(top / 8 * 1.55))) }
