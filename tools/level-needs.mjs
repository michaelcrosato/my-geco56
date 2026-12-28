// Writes engine/needs/level.json: which library assets every style of place needs, read from the styles themselves.
// Run it after changing styles.ts, themes.ts, fixtures.ts or town.ts: node tools/level-needs.mjs
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT } from './build.mjs'
import { loadCatalog } from './catalog.mjs'
import { writeTops } from './level-tops.mjs'
const out = path.join(ROOT, '.cache', 'level-needs.mjs'), dir = path.join(ROOT, 'engine/world/level')
await build({ stdin: { contents: `export { STYLES } from './styles'; export * as themes from './themes'; export { FIXTURES } from './fixtures'; export { FURNITURE } from './furniture'; export { NEEDS } from './needs'; export { FINISH, ANYWHERE } from './finish'; export { KITS, MORE_SETS, NEXT, reach, ROOM_KIT } from './sets'; export { Maker } from '../../render/sculpt'; export { COVERS, FACES, lookOf, WALLS } from './outside/looks'; export { Rng } from '../../core/math'`, resolveDir: dir, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', absWorkingDir: ROOT })
const { STYLES, themes, FIXTURES, FURNITURE, NEEDS, FINISH, ANYWHERE, KITS, MORE_SETS, NEXT, reach, ROOM_KIT, Maker, COVERS, FACES, lookOf, WALLS, Rng } = await import(pathToFileURL(out).href), cat = loadCatalog(), src = fs.readFileSync(path.join(dir, 'themes.ts'), 'utf8')
const DOORS = { wood: ['planks_nailed'], planks: ['planks_dark'], stone: ['concrete_worn'], rusty: ['steel_white_chipped', 'steel_dark_worn'], blast: ['steel_grey_rusted', 'steel_dark_worn'], manor: ['wood_dark'], scifi: ['door_scifi_metal'], scifi_white: ['door_scifi_white'] }, missing = new Set()
// Helpers in themes.ts that a theme may call or read, by name.
const helpers = Object.fromEntries([...src.matchAll(/^(?:export )?(?:const|function) (\w+)[^\n]*(?:\n(?!^(?:export |const |function |\/\*\*)).*)*/gm)].filter((m) => m[1] !== 'THEMES').map((m) => [m[1], m[0]]))
const quoted = (text, seen = new Set()) => { const l = new Set(); for (const m of text.matchAll(/(["'`])([\w./]+)\1/g)) l.add(m[2]); for (const m of text.matchAll(/\b([A-Za-z]\w+)\b/g)) if (helpers[m[1]] && !seen.has(m[1])) { seen.add(m[1]); for (const q of quoted(helpers[m[1]], seen)) l.add(q) } else if (/^THEMES$/.test(m[1])) for (const t of text.matchAll(/THEMES\.(\w+)/g)) if (!seen.has(t[1])) { seen.add(t[1]); for (const q of quoted(themes.THEMES[t[1]].toString(), seen)) l.add(q) } return l }
const kind = (n, first = ['model', 'material']) => { for (const k of first) if (cat.has(k, n)) return [`${k}:${n}`]; if (cat.has('texture', n)) return [n, n + '_n', n + '_orm'].filter((x) => cat.has('texture', x)).map((x) => 'texture:' + x) }
const maps = (o, l = new Set(), all = false) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if ((all || k === 'map') && typeof v === 'string' && v[0] !== '#') l.add(v); else maps(v, l, all || k === 'panels' || k === 'pieces' || k === 'houses') } return l }
const collect = (names, strict) => { const l = new Set(), add = (n) => { const f = FIXTURES[n]; if (f?.model && !(f.model in FURNITURE)) names.add(f.model); const k = kind(n); if (k) k.forEach((x) => l.add(x)); else if (strict.has(n) && !(n in FURNITURE)) missing.add(n) }; for (const n of names) add(n); return [...l].sort() }
await writeTops(FURNITURE, Maker)
/** Everything the rooms of a kit put there: names, what they stand for, what lies on them. */
const real = (names, kit) => [...reach(names, kit)].filter((n) => cat.has('model', n) || n in FIXTURES), SMALL = (k) => k ? [...k.wall, ...k.isle, ...k.side ?? []] : [], strings = (o) => [...JSON.stringify(o ?? {}).matchAll(/"([a-z]\w+)"/g)].map((m) => m[1])
const words = {}, idle = new Set([...src.matchAll(/'([a-z][a-z0-9_]{3,})'/g)].map((m) => m[1]).filter((n) => /_/.test(n) && !(n in FURNITURE) && !cat.has('model', n) && !themes.THEMES[n])); if (idle.size) console.log('themes.ts names things that do not exist:', [...idle].join(' '))
for (const [name, s] of Object.entries(STYLES)) {
  const names = new Set(maps(s)); if (s.wear) names.add('real_cardboard_box'); if (s.wear || s.era === 'new' || s.era === 'next') { names.add('worn_scans'); if (s.wear || s.era === 'new') names.add('steel_dark_worn') }; const strict = new Set(names), say = (f) => { if (f) for (const q of quoted(f.toString())) names.add(q) }
  for (const d of [s.door, s.locked]) for (const a of DOORS[d] ?? []) names.add(a); say(s.light); say(s.extra); say(s.build)
  for (const t of [...Object.keys(s.rooms), s.corridor].filter(Boolean)) { if (!themes.THEMES[t]) { console.error(`style "${name}" has the unknown room "${t}"`); process.exitCode = 1; continue } const made = themes.THEMES[t].kind; if (made) { for (const m of JSON.stringify(made).matchAll(/"([a-z]\w+)"/g)) if (!(m[1] in FURNITURE) && !(m[1] in FIXTURES) && cat.has('model', m[1])) names.add(m[1]); if (made.lamp[0] === 'candelabra') names.add('candelabra'); if (made.lamp[0] in FIXTURES) names.add(made.lamp[0]) } else for (const q of quoted(themes.THEMES[t].toString())) if (!(s.era !== 'old' && s.era && isOld(q)) && !((s.era ?? 'old') === 'old' && isNew(q))) names.add(q) }
  const kit = KITS[name]; if (kit) { const rooms = [...Object.keys(s.rooms), s.corridor].filter(Boolean), used = new Set(SMALL(kit)); for (const t of rooms) { const own = kit, all = [...strings(themes.THEMES[t].kind ?? FINISH[t]), ...(MORE_SETS[t] ?? []).map((q) => q[0]), ...(themes.THEMES[t].kind ? [] : [...quoted(themes.THEMES[t].toString())].filter((n) => !(s.era !== 'old' && isOld(n))))]; for (const n of real(all, own)) used.add(n) } for (const n of real(used, kit)) names.add(n) }
  if (s.era === 'next' && !kit) for (const n of real([...Object.keys(s.rooms)].flatMap((t) => NEXT[t] ?? []))) names.add(n)
  names.add(s.star ?? 'brazier'); for (const a of NEEDS?.styles?.[name] ?? []) names.add(a)
  const l = collect(names, strict); if (s.ambience && cat.has('ambience', s.ambience)) l.push('ambience:' + s.ambience)
  const call = name === 'city' ? '.level|.city' : name === 'village' ? '.level' : '.level|.dungeon'; words[`${call}+${name}`] = l; if (name === 'dungeon') words['.level|.dungeon+'] = l; if (name === 'city') words['.city+'] = l
  const k = s.skin, part = new Set(['fabric_canvas', k.floor.map, k.wall[0].s.map, k.wall[k.wall.length - 1].s.map, k.moldings[0]?.s.map].filter(Boolean)), a = collect(part, part); words[`.arena+${name}`] = a; if (name === 'dungeon') words['.arena+'] = a
  if (s.town) { const inside = new Set(names); for (const h of [...s.town.houses, ...(NEEDS.styles[name] ?? [])]) inside.delete(h); const m = collect(inside, strict); words[`.building+:enterable+${name}`] = m; if (name === 'village') words['.building+:enterable'] = m }
}
// What houses are made of outside: only games with a land or a plane need it. What a game names in outside: { … } comes as well. A roof of slate is a surface here, not the model of that name.
const faces = (l) => [...new Set([...l].flatMap((n) => kind(n, ['material']) ?? (missing.add(n), [])))].sort(), both = (f) => maps([f(undefined, 0), f(undefined, 1)])
for (const [name, s] of Object.entries(STYLES)) if (FACES[name]) { const l = new Set(); for (let i = 0; i < 60; i++) maps(lookOf(name, {}, s.wear ?? 0, new Rng(`${i}`), () => true), l); words[`.level|.dungeon+.world|.plane+${name}`] = faces(l) }
for (const [n, w] of Object.entries(WALLS)) words[`:outside+${n}`] = faces(maps([w.main(undefined, 0), w.main(undefined, 1), w.base?.(0)]))
for (const [n, c] of Object.entries(COVERS)) if (n !== 'toy') words[`:outside+${n}`] = [...new Set([...faces(both(c.s)), ...words[`:outside+${n}`] ?? []])].sort()
for (const t of ANYWHERE) { const names = new Set(maps(FINISH[t])); for (const m of JSON.stringify(FINISH[t]).matchAll(/"([a-z]\w+)"/g)) if (cat.has('model', m[1])) names.add(m[1]); for (const n of real([...strings(FINISH[t]), ...(MORE_SETS[t] ?? []).map((q) => q[0]), ...SMALL(KITS[ROOM_KIT[t]])], KITS[ROOM_KIT[t]])) names.add(n); if (FINISH[t].lamp[0] === 'candelabra') names.add('candelabra'); words[`.level|.dungeon+${t}`] = collect(names, new Set()) }
function isOld(n) { return cat.get('model:' + n)?.src === 'fantasy-props-megakit' } function isNew() { return false }
for (const [k, l] of Object.entries(NEEDS.words)) words[k] = collect(new Set(l), new Set(l))
const kb = (l) => { const seen = new Set(), go = (k) => { if (seen.has(k)) return 0; seen.add(k); const m = cat.get(k); return (m?.b ?? 0) + (m?.needs ?? []).reduce((a, n) => a + go(n), 0) }; return Math.round(l.reduce((a, k) => a + go(k), 0) / 1024) }
fs.mkdirSync(path.join(ROOT, 'engine/needs'), { recursive: true }); fs.writeFileSync(path.join(ROOT, 'engine/needs/level.json'), JSON.stringify({ words }, null, 1) + '\n')
for (const [k, l] of Object.entries(words)) if (l && !k.startsWith('.arena')) console.log(k.padEnd(30), String(l.length).padStart(4), 'assets', String(kb(l)).padStart(6), 'KB'); if (missing.size) console.log('not in the library:', [...missing].join(' '))
