// When feet come down in the clips that go, and how fast these really are: measured from the bones, looked at, and written into the catalogue.
//   node pipeline/characters/marks.mjs                       measures all of them, writes feet and asks into assets/catalog and says what is new
//   node pipeline/characters/marks.mjs --sheet a.png run walk …      draws them. In a row: the left foot as it comes down, halfway, as it leaves, the
//                                                            right foot, then the way of both balls over the ground if he goes as fast as asks says.
//                                                            One tick is 5 cm of a grown body: a foot that stands is a heap of dots, not a line
//   node pipeline/characters/marks.mjs --hits a.png throw interact …  a tenth of a second before the catalogue's hit, the moment itself, and after
// A name may have its family in front: toy/walk. Without names: all that have such marks.
//   feet    left foot down and up again, right foot down and up again, in shares of the round. A foot is down while its ball goes back with
//           the ground, faster than a third of its pace, and stays within 3 cm of the height at which it mostly is
//   asks    m/s at which standing feet do not slide: their way from down to up, by the time; or how fast hands pull him that climb. For a body
//           of the family's own size
//   speed   is older and often wrong; today's look and the walk of creatures go by it until poser.ts and runner.ts draw and move everybody
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { along, mul, readBones, readClip, back } from './pack.mjs'

const ASSETS = path.resolve(import.meta.dirname, '../../assets'), FILES = ['characters.json', 'characters-real.json'].map((f) => path.join(ASSETS, 'catalog', f)), N = 240
const assets = Object.assign({}, ...FILES.map((f) => JSON.parse(fs.readFileSync(f, 'utf8')).assets)), { rigs } = JSON.parse(fs.readFileSync(FILES[0], 'utf8'))
/** On whose bones it is measured. */
const BODY = { universal: 'adventurer_f', toy: 'toy_knight', toy_large: 'toy_golem' }
/** They go, and no foot carries them, or feet drag so much that there is no moment to mark. */
const NONE = /\/(crawl|slide_loop|climb\w*|swim\w*|doll_walk|moonwalk)$|^toy\w*\/strafe_\w+_walk$/
/** Those that hands pull: the way these go while they hold, 1 down or 2 back, and what holds. In a crawl feet push as well. */
const HANDS = { climb: [1, 'handL handR'], climb_wall: [1, 'handL handR'], climb_pipe: [1, 'handL handR'], crawl: [2, 'handL handR toeL toeR'] }

const turned = (q, v) => mul(mul(q, [...v, 0]), back(q)).slice(0, 3), middle = (l) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1] ?? 0 }
const bodies = new Map()
/** A body at rest, and its bones by what they are: hips, chest, footL … */
function bodyOf(rig) {
  if (bodies.has(rig)) return bodies.get(rig); const { bones, places } = readBones(path.join(ASSETS, assets['model:' + BODY[rig]].f)), of = Object.fromEntries(Object.entries(rigs[rig].bones).map(([k, n]) => [k, bones.findIndex(([b]) => b === n)])), b = { bones, places, of, size: rigs[rig].hips / 0.9167, scale: 1.83 / rigs[rig].tall }
  b.rest = pose(b, { curves: [] }, 0); bodies.set(rig, b); return b
}
/** Turns and places of all bones in the space of the model at a picture of a clip. */
function pose({ bones, places }, { curves }, f) {
  const G = [], P = [], of = (n, kind) => curves.find((c) => c.bone === n && c.path === kind)
  bones.forEach(([n, up, ...q], i) => { const r = of(n, 'rotation'), p = of(n, 'translation'), l = r ? along(r, f) : q, d = p ? along(p, f) : places[i]; G[i] = up < 0 ? l : mul(G[up], l); P[i] = up < 0 ? d : turned(G[up], d).map((x, j) => x + P[up][j]) }); return { G, P }
}
const load = (key) => { const [rig, name] = key.split('/'), m = assets['clip:' + key], c = readClip(path.join(ASSETS, m.f)); return { key, name, m, c, body: bodyOf(rig), dur: (c.frames - 1) / 30 } }
const at = (x, u) => pose(x.body, x.c, (u % 1 + 1) % 1 * (x.c.frames - 1))

/** Both feet of a clip that goes, and which way the ground goes under him. */
function measure(x) {
  const { of, size } = x.body, film = Array.from({ length: N }, (_, i) => at(x, i / N)), balls = [of.toeL, of.toeR].map((b) => film.map((p) => p.P[b])), k = N / 2 / x.dur
  const speed = balls.map((p) => p.map((_, i) => { const a = p[(i + N - 1) % N], b = p[(i + 1) % N]; return [(a[0] - b[0]) * k, (a[2] - b[2]) * k] })), low = balls.map((p) => Math.min(...p.map((q) => q[1])))
  const near = balls.flatMap((p, j) => speed[j].filter((_, i) => p[i][1] < low[j] + 0.03 * size)), ground = [0, 1].map((a) => middle(near.map((v) => v[a]))), l = Math.hypot(...ground), way = ground.map((v) => v / l)
  const feet = balls.map((p, j) => {
    const back = speed[j].map((v) => v[0] * way[0] + v[1] * way[1]), pace = middle(back.filter((v, i) => v > 0 && p[i][1] < low[j] + 0.035 * size)), down = (i, top) => back[i] > pace * 0.35 && p[i][1] < top
    /** The longest time at a stretch below a height. */ const longest = (top) => { let best = [0, 0]; for (let a = 0; a < N; a++) if (down(a, top) && !down((a + N - 1) % N, top)) { let n = 1; while (n < N && down((a + n) % N, top)) n++; if (n > best[1]) best = [a, n] } return best }
    const most = low[j] + 0.06 * size; let [a, n] = longest(most); [a, n] = longest(Math.min(most, middle(Array.from({ length: n }, (_, i) => p[(a + i) % N][1])) + 0.03 * size)); const from = p[a], to = p[(a + n) % N]
    return { down: a / N, up: (a + n) % N / N, stands: n / N, asks: ((from[0] - to[0]) * way[0] + (from[2] - to[2]) * way[1]) / (n / N * x.dur) }
  }); return { way, feet, asks: (feet[0].asks + feet[1].asks) / 2 }
}
/** How fast hands pull him: at every moment what those do that hold, which is whoever goes against his way faster than four tenths of its pace, and nothing while all reach out. */
function pulled(x) {
  const [axis, list] = HANDS[x.name], film = Array.from({ length: N }, (_, i) => at(x, i / N)), k = N / 2 / x.dur
  const holds = list.split(' ').map((b) => { const p = film.map((q) => q.P[x.body.of[b]][axis]), v = p.map((_, i) => (p[(i + N - 1) % N] - p[(i + 1) % N]) * k), pace = middle(v.filter((s) => s > 0.1)); return v.map((s) => s > pace * 0.4 ? s : 0) })
  return film.reduce((sum, _, i) => { const now = holds.map((h) => h[i]).filter(Boolean); return sum + (now.length ? now.reduce((s, v) => s + v) / now.length : 0) }, 0) / N
}
const goes = Object.keys(assets).filter((k) => /^clip:(universal|toy|toy_large)\//.test(k) && assets[k].loop && (assets[k].speed || assets[k].feet)).map((k) => k.slice(5)), marked = goes.filter((k) => !NONE.test(k))

// ---- to be looked at ----
const W = 116, H = 205, PX = 90, BLUE = '#2a62d8', RED = '#d8452a', text = (x, y, t) => `<text x="${x}" y="${y}" font-size="10" font-family="DejaVu Sans">${t}</text>`
/** A figure of capsules, left limbs blue, right limbs red. aside: seen from before him, else from his right side. Feet named in firm stand. */
function figure({ body: { of, rest, size, scale } }, { G, P }, cx, ground, aside, firm = '') {
  const s = PX * scale, X = (v) => (cx + (aside ? v[0] : v[2]) * s).toFixed(1), Y = (v) => (ground - v[1] * s).toFixed(1), deep = (v) => aside ? v[2] : v[0], line = (a, b, w, c) => `<path d="M${X(a)} ${Y(a)}L${X(b)} ${Y(b)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`, on = (b, v) => turned(G[b], turned(back(rest.G[b]), v.map((x, j) => x - rest.P[b][j]))).map((x, j) => x + P[b][j])
  const limbs = [['hips', 'chest', 14, '#888'], ['chest', 'head', 8, '#999'], ...['L', 'R'].flatMap((k) => { const c = k === 'L' ? BLUE : RED; return [['chest', 'arm' + k, 7, '#888'], ['arm' + k, 'forearm' + k, 7, c], ['forearm' + k, 'hand' + k, 6, c], ['hips', 'thigh' + k, 9, '#777'], ['thigh' + k, 'calf' + k, 10, c], ['calf' + k, 'foot' + k, 8, c]] })].map(([a, b, ...m]) => [P[of[a]], P[of[b]], ...m]).sort((a, b) => deep(a[0]) + deep(a[1]) - deep(b[0]) - deep(b[1]))
  const soles = ['L', 'R'].map((k) => { const f = of['foot' + k], t = of['toe' + k], F = rest.P[f], T = rest.P[t], c = k === 'L' ? BLUE : RED, l = [P[f], on(f, [F[0], 0, F[2] - 0.055 * size]), on(t, [T[0], 0, T[2]]), on(t, [T[0], 0, T[2] + 0.075 * size])]; return `<path d="M${l.map((v) => X(v) + ' ' + Y(v)).join('L')}Z" fill="${c}" fill-opacity="${firm.includes(k) ? 0.95 : 0.3}" stroke="${c}"/>` }), h = of.head, up = on(h, rest.P[h].map((v, j) => v + [0, 0.09, 0.02][j] * size)), nose = on(h, rest.P[h].map((v, j) => v + [0, 0.08, 0.15][j] * size))
  return limbs.map(([a, b, w, c]) => line(a, b, w + 2, '#fff') + line(a, b, w, c)).join('') + soles.join('') + `<circle cx="${X(up)}" cy="${Y(up)}" r="10" fill="#555"/>` + line(up, nose, 3, '#e0a000')
}
const floor = (x, y, w) => `<path d="M${x + 4} ${y}H${x + w - 4}" stroke="#999"/>`, save = (svg, w, h, file) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#f4f4f0"/>${svg}</svg>`)).png().toFile(file)
/** How many of so wide a kind stand beside each other, so that the sheet is about square. */
const beside = (n, wide) => Math.max(1, Math.round(Math.sqrt(n * H / wide)))
async function sheet(file, keys) {
  const wide = 6 * W + 236, across = beside(keys.length, wide); let svg = ''; keys.forEach((key, i) => {
    const x = load(key), { way, feet, asks } = measure(x), x0 = i % across * wide, y = Math.floor(i / across) * H, g = y + H - 14, aside = Math.abs(way[0]) > 0.7; let left = x0
    feet.forEach((f, j) => [0, 0.5, 1].forEach((u) => { const t = f.down + f.stands * u; svg += floor(left, g, W) + figure(x, at(x, t), left + W / 2, g, aside, 'LR'[j]) + text(left + 4, y + 11, `${left > x0 ? '' : key.replace('universal/', '') + ' '}${'LR'[j]} ${(t % 1).toFixed(3)}`); left += W }))
    svg += `<rect x="${left}" y="${y + 18}" width="230" height="${H - 34}" fill="#fff" stroke="#ddd"/>` + text(left, y + 12, `asks ${asks.toFixed(2)} (${feet.map((f) => f.asks.toFixed(2)).join(', ')}), speed ${x.m.speed}`)
    feet.forEach((f, j) => {
      const g2 = y + 80 + j * 75, ball = x.body.of[j ? 'toeR' : 'toeL'], spot = (u) => { const p = at(x, f.down + f.stands * u).P[ball], gone = asks * f.stands * u * x.dur; return [p[0] * way[0] + p[2] * way[1] + gone, p[1]] }, [mid] = spot(0.5), cm = 400 * x.body.scale
      svg += `<path d="M${left + 4} ${g2}h222" stroke="#ccc"/>` + Array.from({ length: 11 }, (_, i) => `<path d="M${left + 15 + i * 20} ${g2}v4" stroke="#999"/>`).join('')
      for (let i = -6; i <= 26; i++) { const [q, h] = spot(i / 20), on = i >= 0 && i <= 20, cx = left + 115 + (q - mid) * cm, cy = g2 - (h - x.body.rest.P[ball][1]) * cm; if (Math.abs(cx - left - 115) < 112 && cy > y + 20) svg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${on ? 2.4 : 1.5}" fill="${j ? RED : BLUE}" fill-opacity="${on ? 1 : 0.35}"/>` }
    })
  }); await save(svg, across * wide, Math.ceil(keys.length / across) * H, file)
}
async function hits(file, keys) {
  const wide = 3 * W + 12, across = beside(keys.length, wide); let svg = ''; keys.forEach((key, i) => { const x = load(key), y = Math.floor(i / across) * H, x0 = i % across * wide, g = y + H - 14; [-0.1, 0, 0.1].forEach((d, k) => { const t = Math.min(x.dur, Math.max(0, x.m.hit + d)); svg += (k === 1 ? `<rect x="${x0 + W}" y="${y}" width="${W}" height="${H}" fill="#fff3d0"/>` : '') + floor(x0 + k * W, g, W) + figure(x, pose(x.body, x.c, t * 30), x0 + k * W + W / 2, g, false) }); svg += text(x0 + 4, y + 11, `${key.replace('universal/', '')} ${x.m.hit} ${x.m.by ?? ''}`) })
  await save(svg, across * wide, Math.ceil(keys.length / across) * H, file)
}

const args = process.argv.slice(2), option = (k) => { const i = args.indexOf(k); return i < 0 ? undefined : args.splice(i, 2)[1] }, drawn = option('--sheet'), struck = option('--hits'), named = args.map((n) => n.includes('/') ? n : 'universal/' + n)
if (drawn) await sheet(drawn, named.length ? named : marked)
else if (struck) await hits(struck, named.length ? named : Object.keys(assets).filter((k) => k.startsWith('clip:universal/') && assets[k].hit !== undefined).map((k) => k.slice(5)))
else {
  const about = new Map(); for (const key of goes) { if (key.startsWith('universal/') && HANDS[key.slice(10)]) about.set(key, { asks: +pulled(load(key)).toFixed(2) }); else if (!NONE.test(key)) { const { feet, asks } = measure(load(key)); about.set(key, { feet: feet.flatMap((f) => [f.down, f.up]).map((v) => +v.toFixed(3)), asks: +asks.toFixed(2) }) } }
  for (const file of FILES) {
    const lines = fs.readFileSync(file, 'utf8').split('\n'); lines.forEach((l, i) => {
      const key = /^"clip:([^"]+)": /.exec(l)?.[1]; if (!key || !/^(universal|toy|toy_large)\//.test(key)) return; const end = l.endsWith(',') ? ',' : '', { feet, asks, src, ...m } = JSON.parse(l.slice(l.indexOf(': ') + 2, l.length - end.length)), now = about.get(key)
      lines[i] = `"clip:${key}": ${JSON.stringify({ ...m, ...now, src })}${end}`; if (lines[i] !== l) console.log(key.padEnd(28), now ? `feet ${now.feet?.join(' ') ?? '-'}, asks ${now.asks}` : 'none', asks === undefined ? `(speed ${m.speed})` : `(was ${feet?.join(' ') ?? '-'}, ${asks})`)
    }); fs.writeFileSync(file, lines.join('\n'))
  }
}
