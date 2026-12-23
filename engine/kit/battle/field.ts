// Battlefields: read from letters, or invented from a seed, an aim and a kind of place, until one is found that is fair to both sides.
import { fail, suggest } from '../../core/errors'
import { Rng } from '../../core/math'
import { GROUND, LETTERS, THINGS } from './things'
import type { Aim, BattleObj } from './rules'

export type BattlePlace = 'pass' | 'village' | 'ruins' | 'forest' | 'harbour' | 'roofs' | 'station' | 'dungeon'
export const PLACES: BattlePlace[] = ['pass', 'village', 'ruins', 'forest', 'harbour', 'roofs', 'station', 'dungeon']
export interface Field { cols: number; rows: number; hex: boolean; h: number[]; tile: string[]; obj: (BattleObj | null)[]; starts: number[]; gates: number[]; posts: number[]; exits: number[]; holds: number[]; keep: number[]; guests: number[]; named: [string, number][]; rim: boolean }
const blank = (cols: number, rows: number, hex: boolean): Field => ({ cols, rows, hex, h: new Array(cols * rows).fill(0), tile: new Array(cols * rows).fill('.'), obj: new Array(cols * rows).fill(null), starts: [], gates: [], posts: [], exits: [], holds: [], keep: [], guests: [], named: [], rim: false })
const put = (k: string): BattleObj => ({ k, hp: THINGS[k].hp })

/** Reads rows of letters. One sign a square ('.', 'T', a digit for bare ground so high), or two with spaces between: '2T 0. 1P'. */
export function readField(map: string[], heights: string[] | undefined, legend: Record<string, string>, fighters: Record<string, unknown>, hex: boolean): Field {
  const wide = map.some((r) => /\S\s+\S/.test(r.trim())), rows = map.map((r) => (wide ? r.trim().split(/\s+/) : [...r])), cols = rows[0].length
  rows.forEach((r, n) => { if (r.length !== cols) fail(`Row ${n + 1} of the battle's map has ${r.length} squares, the first has ${cols}.`, 'All rows need the same length. Use . for empty ground.') }); if (cols < 4 || rows.length < 4 || cols > 40 || rows.length > 40) fail(`The battle's map is ${cols} × ${rows.length} squares.`, 'Between 4 × 4 and 40 × 40 work; 10 × 9 to 14 × 12 play best.')
  const F = blank(cols, rows.length, hex), low: boolean[] = []
  rows.forEach((r, y) => r.forEach((s, x) => {
    const i = y * cols + x, m = /^(\d?)(\D?)$/.exec(s); if (!m) fail(`The battle's map has "${s}" in row ${y + 1}.`, 'A square is a height and a sign, such as 2T, or one of them.'); const c = m![2] || '.'; low[i] = !m![1]; F.h[i] = +(m![1] || 0)
    const own = legend[c], to = own ?? GROUND[c] ?? LETTERS[c]; if (c === 'P') F.starts.push(i); else if (c === 'E') F.posts.push(i); else if (c === 'N') F.gates.push(i); else if (c === 'X') F.exits.push(i); else if (c === 'H') F.holds.push(i); else if (c === 'G') F.guests.push(i)
    else if (to && THINGS[to]) { F.obj[i] = put(to); if (to === 'heart') F.keep.push(i) } else if (to && GROUND[to]) F.tile[i] = GROUND[to]; else if (own && own in fighters) F.named.push([own, i])
    else fail(`The battle's map has the sign "${c}" in row ${y + 1}.`, own ? `legend says "${own}", which is no ground, thing or fighter. ${suggest(own, [...Object.keys(THINGS), ...Object.keys(fighters)])}` : `Known: ${Object.keys(GROUND).join(' ')} ${Object.keys(LETTERS).join(' ')} P heroes, E foes, N where more come, X exit, H hold, G guests, digits heights. Others go into legend: { ${c}: 'wolf' }.`)
  }))
  if (heights) heights.forEach((r, y) => [...r].forEach((c, x) => { if (/\d/.test(c) && x < cols && y < rows.length) F.h[y * cols + x] = +c }))
  else if (!wide) for (let i = 0; i < F.h.length; i++) if (low[i] && F.tile[i] !== '~' && F.tile[i] !== '#') { const x = i % cols, y = (i / cols) | 0, n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => (x + a >= 0 && x + a < cols && y + b >= 0 && y + b < rows.length && !low[i + a + b * cols] ? F.h[i + a + b * cols] : -1)).filter((k) => k >= 0); if (n.length > 2 && n.every((k) => k === n[0])) F.h[i] = n[0] }
  finish(F); return F
}
const free = (F: Field, i: number) => !F.obj[i] && F.tile[i] !== '~' && F.tile[i] !== '#'
/** Where nobody said it: heroes near, foes far. */
function finish(F: Field) {
  const { cols, rows } = F, mid = (cols - 1) / 2, order = (from: number, to: number) => { const l: number[] = []; for (let y = from; from < to ? y <= to : y >= to; y += from < to ? 1 : -1) [...Array(cols).keys()].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)).forEach((x) => { const i = y * cols + x; if (free(F, i)) l.push(i) }); return l }
  if (!F.starts.length) F.starts = order(rows - 1, rows - 2).slice(0, 8); if (!F.gates.length) F.gates = F.posts.length ? F.posts.filter((i) => i < cols * 2).concat(order(0, 1).filter((_, n) => n % 3 === 0)) : order(0, 0).filter((_, n) => n % 2 === 0)
  if (!F.exits.length) F.exits = order(0, 0).slice(0, 3); if (!F.holds.length) { const c = Math.round(mid) + cols * ((rows - 1) >> 1); F.holds = [c, c + 1, c - 1, c + cols, c - cols].filter((i) => i >= 0 && i < cols * rows && free(F, i)) }
}

interface Style { hills: number; band?: '~' | '#' | '-'; bandOdds: number; ford?: boolean; cover: [string, number][]; grass: number; rooms?: number; path?: boolean; rim?: boolean; walls?: number }
const STYLES: Record<BattlePlace, Style> = {
  pass: { hills: 2.6, band: '#', bandOdds: 0.7, cover: [['tree', 4], ['rock', 3], ['stones', 4], ['boulder', 1.4], ['snow', 1.2], ['barrel', 0.6]], grass: 0.05, path: true },
  village: { hills: 0.9, band: '-', bandOdds: 0.3, cover: [['fence', 4], ['hay', 3], ['crate', 3], ['barrel', 1.2], ['tree', 2], ['stones', 1]], grass: 0.12, path: true, walls: 3 },
  ruins: { hills: 2, bandOdds: 0, cover: [['pillar', 5], ['stones', 4], ['wall', 2], ['rock', 1], ['brazier', 1.2]], grass: 0.14, walls: 3 },
  forest: { hills: 1.7, band: '~', bandOdds: 0.55, ford: true, cover: [['tree', 8], ['log', 2], ['rock', 1.6], ['stones', 2]], grass: 0.24 },
  harbour: { hills: 0.4, band: '~', bandOdds: 0.8, cover: [['crate', 6], ['barrel', 2.6], ['fence', 2], ['stones', 1]], grass: 0, walls: 2 },
  roofs: { hills: 2, band: '#', bandOdds: 1, cover: [['crate', 3], ['wall', 2], ['stones', 4], ['barrel', 1.2], ['fence', 2]], grass: 0, rim: true },
  station: { hills: 0.7, band: '#', bandOdds: 0.35, cover: [['crate', 5], ['barrel', 2], ['pillar', 2], ['stones', 3]], grass: 0, rim: true, walls: 4 },
  dungeon: { hills: 1, band: '#', bandOdds: 0.4, cover: [['pillar', 4], ['stones', 3], ['brazier', 2], ['crate', 2], ['barrel', 1]], grass: 0, walls: 5 },
}
/** Invents a field. The same seed gives the same one. */
export function inventField(place: BattlePlace, aim: Aim, cols: number, rows: number, seed: number, hex: boolean): Field {
  let best: Field | undefined, top = -1e9; for (let n = 0; n < 26; n++) { const F = sketch(place, aim, cols, rows, new Rng(`${place}/${aim}/${seed}/${n}`), hex), s = judge(F); if (s > top) { top = s; best = F } } return best!
}
function sketch(place: BattlePlace, aim: Aim, cols: number, rows: number, rng: Rng, hex: boolean): Field {
  const F = blank(cols, rows, hex), T = STYLES[place], N = cols * rows, at = (x: number, y: number) => (x < 0 || y < 0 || x >= cols || y >= rows ? -1 : y * cols + x); F.rim = !!T.rim
  // soft hills, then steps
  const bumps = Array.from({ length: 5 }, () => [rng.range(-1, cols), rng.range(1, rows - 2), rng.range(1.6, 3.4), rng.range(-0.4, 1)]); for (let i = 0; i < N; i++) { const x = i % cols, y = (i / cols) | 0; let v = 0; for (const [a, b, r, k] of bumps) v += k * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (r * r)); if (place === 'pass') v += Math.max(0, 1.2 - Math.min(x, cols - 1 - x) * 0.75); const edge = Math.min(1, Math.min(y, rows - 1 - y) / 2); F.h[i] = Math.max(0, Math.min(3, Math.round(v * T.hills * edge))) }
  if (place === 'roofs') { const cuts = [rng.int(3, Math.max(3, cols - 5))], a = rng.int(0, 2), b = rng.int(0, 2); for (let i = 0; i < N; i++) F.h[i] = i % cols < cuts[0] ? a : b; for (let y = 2; y < rows - 2; y++) F.tile[at(cuts[0], y)] = '#'; for (const y of [rng.int(2, 3), rows - rng.int(3, 4)]) { F.tile[at(cuts[0], y)] = '='; F.h[at(cuts[0], y)] = Math.max(a, b) - (Math.abs(a - b) > 1 ? 1 : 0) } }
  // a band across the middle with two ways over it
  if (T.band && rng.next() < T.bandOdds) {
    const y0 = place === 'harbour' ? (rows >> 1) : (rows >> 1) - (rng.next() < 0.4 ? 1 : 0), wide = rng.next() < 0.45 ? 2 : 1, ways = [rng.int(1, Math.max(1, (cols >> 1) - 2)), rng.int((cols >> 1) + 1, cols - 2)]; let y = y0, w = 0
    for (let x = 0; x < cols; x++) { if (rng.next() < 0.28 && !ways.includes(x)) w = Math.max(-1, Math.min(1, w + rng.pick([-1, 1]))); y = y0 + w; for (let k = 0; k < wide; k++) { const i = at(x, y + k); if (i < 0) continue; const way = ways.indexOf(x); F.tile[i] = way < 0 ? T.band! : T.band === '-' ? '-' : way === 1 && T.ford ? '-' : '='; F.h[i] = 0 } for (const k of [-1, wide]) { const i = at(x, y + k); if (i >= 0) F.h[i] = Math.min(F.h[i], 1) } if (ways.includes(x)) for (const k of [-1, wide]) { const i = at(x, y + k); if (i >= 0) F.h[i] = 0 } }
  }
  if (T.path) { let x = cols >> 1; for (let y = rows - 1; y >= 0; y--) { const i = at(x, y); if (i >= 0 && F.tile[i] === '.') F.tile[i] = ','; if (rng.next() < 0.45) { x = Math.max(1, Math.min(cols - 2, x + rng.pick([-1, 1]))); const j = at(x, y); if (F.tile[j] === '.') F.tile[j] = ',' } } }
  // short walls with a door, or a corner
  for (let n = 0; n < (T.walls ?? 0); n++) { const len = rng.int(2, 4), flat = rng.next() < 0.6, x = rng.int(1, cols - 2 - (flat ? len : 0)), y = rng.int(3, rows - 4 - (flat ? 0 : len > 2 ? 1 : 0)), door = rng.next() < 0.45 ? rng.int(1, len - 1) : -1, base = F.h[at(x, y)] ?? 0; for (let k = 0; k < len; k++) { const i = at(x + (flat ? k : 0), y + (flat ? 0 : k)); if (i < 0 || F.tile[i] === T.band || F.tile[i] === '=' || F.obj[i] || Math.abs(F.h[i] - base) > 0) continue; F.obj[i] = put(k === door && len > 2 ? 'door' : 'wall') } }
  const total = T.cover.reduce((a, c) => a + c[1], 0), want = Math.round(N * (place === 'forest' ? 0.17 : 0.13))
  for (let n = 0, made = 0; n < 300 && made < want; n++) { const i = rng.int(0, N - 1), y = (i / cols) | 0, x = i % cols; if (y > rows - 3 || y < 1 || F.obj[i] || F.tile[i] !== '.' && F.tile[i] !== ',') continue; let near = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const j = at(x + a, y + b); if (j >= 0 && F.obj[j]) near++ } if (near > (place === 'forest' ? 2 : 1)) continue; let r = rng.next() * total, k = T.cover[0][0]; for (const [name, w] of T.cover) if ((r -= w) <= 0) { k = name; break } if (k === 'snow' && !(F.h[i] > 0 && [at(x, y + 1), at(x + 1, y), at(x - 1, y)].some((j) => j >= 0 && F.h[j] < F.h[i]))) continue; F.obj[i] = put(k); made++ }
  for (let n = 0; n < N * T.grass / 3; n++) { let i = rng.int(cols, N - cols * 2); for (let k = 0; k < 4; k++) { if (i > 0 && i < N && F.tile[i] === '.' && !F.obj[i]) F.tile[i] = 'g'; i += rng.pick([1, -1, cols, -cols]) } }
  if (T.rim && !T.walls) for (let i = 0; i < N; i++) if (F.obj[i]?.k === 'tree') F.obj[i] = null
  const mid = (cols - 1) / 2, clear = (i: number, h?: number) => { if (i < 0) return; F.obj[i] = null; if ('~#'.includes(F.tile[i])) F.tile[i] = '.'; if (h !== undefined) F.h[i] = h }
  // ramps where somebody would have to climb two
  for (let i = 0; i < N; i++) if (!F.obj[i] && F.tile[i] === '.') { const x = i % cols, up = [at(x, ((i / cols) | 0) - 1), at(x, ((i / cols) | 0) + 1), x ? i - 1 : -1, x < cols - 1 ? i + 1 : -1].filter((j) => j >= 0 && '.,g'.includes(F.tile[j])); if (up.some((j) => F.h[j] === F.h[i] + 1) && up.some((j) => F.h[j] === F.h[i]) && rng.next() < 0.12) F.tile[i] = '/' }
  for (let k = 0; k < 6; k++) { const i = at(Math.round(mid) + [0, -1, 1, -2, 2, 0][k], rows - 1 - (k === 5 ? 1 : 0)); clear(i, 0); F.starts.push(i) } for (const k of [-1, 0, 1, 2]) clear(at(Math.round(mid) + k - 1, rows - 2), 0)
  if (aim === 'protect') { const i = at(Math.round(mid), Math.round(rows * 0.62)); clear(i); F.obj[i] = put('heart'); F.keep = [i] } if (aim === 'break') for (const x of [Math.round(cols * 0.25), Math.round(cols * 0.75) - (cols % 2 ? 0 : 1)]) { const i = at(x, rng.int(1, 2)); clear(i); F.obj[i] = put('heart'); F.keep.push(i) }
  if (aim === 'hold') { const c = at(Math.round(mid), rows >> 1); F.holds = [c, c + 1, c - 1, c + cols, c - cols]; for (const i of F.holds) clear(i, F.h[c]) } if (aim === 'escort') F.guests = [at(Math.round(mid), rows - 2), at(Math.round(mid) + 1, rows - 2)]
  if (aim === 'reach' || aim === 'escort') { const x = rng.int(1, cols - 4); F.exits = [at(x, 0), at(x + 1, 0), at(x + 2, 0)]; for (const i of F.exits) clear(i, 0) }
  // foes: free places in the far half, spread out, some of them high
  const spots = [...Array(N).keys()].filter((i) => ((i / cols) | 0) < rows * 0.48 && free(F, i) && !F.exits.includes(i)).map((i) => [i, rng.next() + F.h[i] * 0.22] as const).sort((a, b) => b[1] - a[1]); for (const gap of [2.2, 1.4, 0]) for (const [i] of spots) if (!F.posts.includes(i) && F.posts.every((j) => Math.hypot(i % cols - j % cols, ((i / cols) | 0) - ((j / cols) | 0)) >= gap)) F.posts.push(i)
  F.posts = F.posts.slice(0, 24); finish(F); return F
}
/** Can everybody get everywhere, is there enough cover on both halves, is nobody much higher? */
function judge(F: Field): number {
  const { cols, rows } = F, N = cols * rows, seen = new Int16Array(N).fill(-1), open = [F.starts[0]]; seen[open[0]] = 0
  const next = (i: number) => { const x = i % cols, y = (i / cols) | 0, odd = x & 1; return (F.hex ? [[0, -1], [0, 1], [1, odd ? 0 : -1], [1, odd ? 1 : 0], [-1, odd ? 1 : 0], [-1, odd ? 0 : -1]] : [[0, -1], [1, 0], [0, 1], [-1, 0]]).filter(([a, b]) => x + a >= 0 && y + b >= 0 && x + a < cols && y + b < rows).map(([a, b]) => i + a + b * cols) }
  for (let q = 0; q < open.length; q++) for (const j of next(open[q])) if (seen[j] < 0 && (free(F, j) || F.obj[j]?.k === 'door') && Math.abs(F.h[j] - F.h[open[q]]) < 2) { seen[j] = seen[open[q]] + 1; open.push(j) }
  let s = 0; const walk = [...Array(N).keys()].filter((i) => free(F, i)); s -= walk.filter((i) => seen[i] < 0).length * 1.5; for (const l of [F.starts, F.gates, F.exits, F.holds]) for (const i of l) if (seen[i] < 0) s -= 60; for (const i of F.posts.slice(0, 10)) if (seen[i] < 0) s -= 30; for (const k of F.keep) if (!next(k).some((j) => seen[j] >= 0)) s -= 80
  const half = (near: boolean) => { let c = 0, h = 0, n = 0; for (let i = 0; i < N; i++) { const y = (i / cols) | 0; if (near ? y < rows / 2 : y >= rows / 2) continue; if (F.obj[i]) c++; h += F.h[i]; n++ } return [c, h / n] }, [c1, h1] = half(true), [c2, h2] = half(false); s -= Math.abs(c1 - c2) * 1.2 + Math.max(0, h2 - h1 - 0.15) * 14 + Math.max(0, h1 - h2 - 0.4) * 6; s += Math.min(c1, 7) * 1.5
  const d = seen[F.gates[0]] < 0 ? 99 : seen[F.gates[0]]; s -= Math.max(0, d - rows * 1.9) * 2; let edges = 0, steps = 0; for (const i of walk) for (const j of next(i)) { if (F.tile[j] === '#' || F.tile[j] === '~') edges++; if (F.h[j] !== F.h[i]) steps++ } return s + Math.min(edges, 16) * 0.5 + Math.min(steps, 26) * 0.3
}
