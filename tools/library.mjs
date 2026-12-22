// Searching and showing the asset library.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, UsageError, buildGame } from './build.mjs'
import { loadCatalog } from './catalog.mjs'
import { openGame } from './browser.mjs'
import { sheet } from './sheet.mjs'
const SAME = { person: 'human people character man woman', people: 'person human character', man: 'male', woman: 'female', soldier: 'guard trooper', enemy: 'monster creature skeleton zombie', monster: 'creature enemy', gun: 'pistol rifle weapon', weapon: 'sword axe gun bow', car: 'vehicle', house: 'building home', stone: 'rock', rock: 'stone boulder', wood: 'plank log', plant: 'bush fern flower', sofa: 'couch', couch: 'sofa', monitor: 'screen computer', screen: 'monitor computer', computer: 'terminal screen', box: 'crate', crate: 'box', light: 'lamp lantern torch', lamp: 'light lantern', scary: 'horror', spooky: 'horror halloween', robot: 'mech drone', spaceship: 'ship rocket', boat: 'ship', road: 'street asphalt', street: 'road', grass: 'meadow lawn', money: 'coin gold', bang: 'explosion', boom: 'explosion', punch: 'hit', steps: 'footstep stairs', tune: 'music', song: 'music' }
const stem = (w) => w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1')
export function searchLibrary(query, { kind, style, kit } = {}) {
  const c = loadCatalog(), words = query.toLowerCase().split(/[\s,_/-]+/).filter(Boolean).map(stem), out = []
  const KIND = { character: (m, k) => k === 'model' && m.type === 'character', creature: (m, k) => k === 'model' && m.type === 'creature', animal: (m, k) => k === 'model' && m.type === 'creature', move: (m, k) => k === 'clip', animation: (m, k) => k === 'clip', sound: (m, k) => k === 'sfx' }, want = kind && (KIND[kind] ?? ((m, k) => k === kind || m.type === kind))
  for (const [key, m] of c.map) {
    const i = key.indexOf(':'), k = key.slice(0, i), name = key.slice(i + 1); if (k === 'texture' && kind !== 'texture') continue
    if (want ? !want(m, k) : false) continue; if (style && m.style !== style) continue; if (kit && m.kit !== kit && !(m.src ?? '').includes(kit)) continue
    const nameWords = name.toLowerCase().split(/[_/\d]+/).filter(Boolean).map(stem), tags = `${m.tags ?? ''} ${m.type ?? ''} ${m.kit ?? ''} ${m.style ?? ''} ${m.mood ?? ''} ${k}`.toLowerCase().split(/[\s,]+/).map(stem); let score = 0, all = true
    for (const w of words) { let s = 0; if (name === query.replace(/\s+/g, '_')) s = 12; if (nameWords[0] === w) s = Math.max(s, 8); else if (nameWords.includes(w)) s = Math.max(s, 6); else if (nameWords.some((x) => x.startsWith(w) || (x.length > 3 && w.startsWith(x)))) s = Math.max(s, 4); if (tags.includes(w)) s = Math.max(s, 4); else if (tags.some((x) => x.startsWith(w))) s = Math.max(s, 2.5); if (!s) for (const a of (SAME[w] ?? '').split(' ')) if (a && (nameWords.includes(a) || tags.includes(a))) s = 2; if (!s) all = false; score += s }
    if (words.length && !score) continue
    out.push({ key, kind: k, name, m, score: score * (all ? 2 : 1) + (m.style === 'hero' ? 0.3 : 0) + (m.best ? 1.2 : 0) })
  }
  const top = Math.max(0, ...out.map((x) => x.score)); return out.filter((x) => !words.length || x.score >= top * 0.34).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'en', { numeric: true }))
}
const TAIL = /_(\d+|[a-z]|red|blue|green|yellow|orange|purple|pink|white|black|brown|grey|gray|gold|silver|small|medium|large|big|long|short|left|right|dark|light)$/
/** Folds variants of one thing into one line: barrel_1 (also _2 _3 _red). */
export function foldVariants(hits) {
  // A move is one thing, whichever bodies have it: hero.play('wave').
  const RIG = { universal: 'people and mascots', toy: 'toy_ people', toy_large: 'big toys' }, moves = new Map(), rest = []
  for (const h of hits) { const i = h.kind === 'clip' ? h.name.indexOf('/') : -1; if (i < 0) { rest.push(h); continue } const n = h.name.slice(i + 1), rig = h.name.slice(0, i), was = moves.get(n); if (was) was.who.push(RIG[rig] ?? rig); else { const x = { ...h, name: n, who: [RIG[rig] ?? rig] }; moves.set(n, x); rest.push(x) } } hits = rest
  const by = new Map(); for (const h of hits) { const base = h.kind + ':' + (h.kind === 'clip' ? h.name : h.name.replace(TAIL, '')), l = by.get(base); l ? l.push(h) : by.set(base, [h]) }
  return [...by.values()].map((l) => ({ ...l[0], more: l.slice(1).map((h) => h.name.slice(l[0].name.replace(TAIL, '').length) || h.name) }))
}
export function describeAsset({ kind, name, m, more = [], who }) {
  const s = [], kb = (m.needs ?? []).reduce((a, n) => a + (loadCatalog().get(n)?.b ?? 0), m.b ?? 0)
  if (m.size) s.push(m.size.map((v) => +v.toFixed(v < 10 ? 1 : 0)).join('×') + ' m'); if (m.tris) s.push(m.tris + ' tris'); if (m.dur) s.push(m.dur.toFixed(1) + ' s'); if (m.bpm) s.push(m.bpm + ' bpm'); if (m.loop) s.push('loops'); if (kb) s.push(Math.max(1, Math.round(kb / 1024)) + ' KB')
  if (m.type && m.type !== 'prop') s.push(m.type); if (m.style && m.style !== 'hero') s.push(m.style); if (m.parts?.length) s.push('parts: ' + m.parts.join(' ')); if (kind === 'model' && m.type === 'creature' && m.clips?.length) s.push('moves: ' + m.clips.join(' ')); if (m.kit) s.push('kit ' + m.kit); if (m.mood || m.genre) s.push([m.mood, m.genre].filter(Boolean).join(', '))
  if (who) s.push('for ' + who.join(', '))
  return `${name.padEnd(24)} ${s.join(', ')}${more.length ? `   also ${more.slice(0, 14).join(' ')}${more.length > 14 ? ' …' : ''}` : ''}`
}
/** Renders assets side by side with their names. */
export async function lookAt(names, file, { moves = [] } = {}) {
  const c = loadCatalog(), items = []
  for (const n of names) { const k = ['model', 'material', 'hdri', 'flipbook'].find((x) => c.has(x, n)); if (!k) { const near = searchLibrary(n.replace(/_/g, ' ')).filter((h) => h.kind === 'model' || h.kind === 'material').slice(0, 4).map((h) => h.name); console.log(`Nothing is called "${n}"${near.length ? `; there is ${near.join(', ')}` : ''}.`); continue } items.push({ n, k, m: c.get(`${k}:${n}`) }) }
  if (!items.length) throw new UsageError('None of these can be looked at.', 'Search first: ./geco find old door, lantern')
  const dir = path.join(ROOT, '.cache', 'look', String(process.pid)); fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'main.ts'), `import { game, THREE } from 'geco'
const items: any[] = ${JSON.stringify(items.map(({ n, k, m }) => ({ n, k, t: m.type, size: m.size, rig: m.rig })))}, moves: string[] = ${JSON.stringify(moves)}
game({ title: 'Library', assets: items.map((x) => x.n).concat(moves), play(g) {
  const x = items[(g.tool.params?.i ?? 0)], move = g.tool.params?.move
  g.sky?.({ time: 14.5, clouds: 0.2 }); g.plane({ size: [60, 0, 60], mat: '#7f8791', pos: [0, 0, 0] })
  let s = [1, 1, 1]
  if (x.k === 'model') { const animated = x.t === 'character' || x.t === 'creature'; const e: any = animated ? g.character(x.n, { pos: [0, 0, 0], rot: 0.35 }) : g.prop(x.n, { pos: [0, 0, 0], body: 'none', rot: 0.35 }); if (move) e.play(move, { loop: true }); const b = new THREE.Box3().setFromObject(e.object), z = b.getSize(new THREE.Vector3()); s = animated && x.size ? x.size : [z.x, z.y, z.z]; if (b.min.y < -0.05) e.pos.y = -b.min.y; g.box({ pos: [-(Math.max(s[0], s[2]) / 2 + 0.35), 0.9, 0], size: [0.12, 1.8, 0.12], mat: '#ff5a3c' }) }
  else if (x.k === 'material') { g.ball({ pos: [-0.9, 0.85, 0], r: 0.85, mat: x.n }); g.box({ pos: [1.05, 0.8, 0], size: 1.6, mat: x.n, rot: 0.6 }); g.plane({ size: [9, 0, 9], pos: [0, 0.004, 0], mat: x.n }); s = [3.8, 1.7, 1.7] }
  const r = Math.max(s[1], Math.hypot(s[0], s[2]) * 0.75, 0.25), d = r * 2.15 + 0.2; g.camera.look([d * 0.35, s[1] * 0.55 + r * 0.55, d], [0, s[1] * 0.46, 0], 38)
} })`)
  const built = await buildGame({ dir, entry: path.join(dir, 'main.ts'), name: 'look' }), shots = [], jobs = []
  items.forEach((it, i) => { if (moves.length && it.m.rig) for (const mv of moves) for (const t of [0.15, 0.4, 0.7]) jobs.push({ i, mv, t, label: `${it.n} ${mv} ${t}s` }); else jobs.push({ i, t: 0.4, label: `${it.n}${it.m.size ? '  ' + it.m.size.map((v) => +v.toFixed(1)).join('×') + ' m' : ''}` }) })
  const run = async (job) => { const s = await openGame(built, { page: { width: 512, height: 420 }, tool: { params: { i: job.i, move: job.mv }, scene: 'play', quality: 'medium' } }); if (s.state === 'ready') await s.page.evaluate((t) => window.__geco.run(t), job.t); const png = await s.page.screenshot(), bad = (await s.problems()).filter((p) => p.level === 'error'); await s.close(); if (bad.length) console.log(bad[0].text); return { png, label: job.label } }
  for (let i = 0; i < jobs.length; i += 6) shots.push(...await Promise.all(jobs.slice(i, i + 6).map(run)))
  fs.rmSync(dir, { recursive: true, force: true })
  return sheet(shots, file, { columns: moves.length ? 6 : Math.min(5, Math.max(2, Math.ceil(Math.sqrt(shots.length * 1.4)))) })
}
