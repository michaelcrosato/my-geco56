// From what a game writes to a battle that can begin: fighters, field, waves, aims.
import { check, fail, suggest, warn } from '../../core/errors'
import { BattleRules, type Ability, type AbilityOptions, type Aim, type BattleData, type FighterOptions, type BattleKind, type BattleUnit, type BattleComing } from './rules'
import { ABILITIES, CASTS, FIGHTERS, known, makeAbility, makeKind, type BattleWorld } from './roster'
import { inventField, PLACES, readField, type BattlePlace } from './field'

export interface BattleHero extends FighterOptions {
  /** Health it begins with, if less than all. */
  wounds?: number
  /** Abilities learnt, besides its own. */
  learnt?: string[]
}
export interface BattleWave { /** The turn on which they come. */ turn: number; /** Who: '2 raider, 1 bomber'. */ foes: string; /** What is said when they come. */ text?: string }
export interface BattleStar { /** Won within so many turns. */ turns?: number; /** So many foes thrown to their end. */ falls?: number; /** Nobody lost a single heart. */ unhurt?: boolean; /** So many things broken. */ breaks?: number }
export interface BattleRulesOptions {
  /** The field in letters, a row a line, the far side first: '.' ground, digits heights, T tree, R rock, r stones, C crate, b barrel, W wall, D door, B boulder, S hanging snow, O pillar, L fire basket, K beacon, g tall grass, ~ deep and - shallow water, i ice, = bridge, # drop, / slope; P heroes, E foes, N where more come, X exit, H hold, G guests. Default: invented. */
  map?: string[]
  /** Heights as digits, in rows like the map. Or write them into the map: '2T 0. 1P'. */
  heights?: string[]
  /** Your own letters: { w: 'wolf', q: 'crate' }. */
  legend?: Record<string, string>
  /** Columns and rows of an invented field. Default by the number of fighters, about [10, 9]. */
  size?: [number, number]
  /** Hexagons instead of squares. */
  hex?: boolean
  /** What it looks like, and what stands there: 'pass' 'village' 'ruins' 'forest' 'harbour' 'roofs' 'station' 'dungeon'. */
  place?: BattlePlace
  /** Another number, another field, other luck. */
  seed?: number
  /** Who fights for the player: ['knight', 'archer', { like: 'mage', name: 'Oda' }]. */
  heroes?: (string | BattleHero)[]
  /** Who is against them: '3 raider, 2 bowman, 1 brute'. On a map with E they stand there in this order. */
  foes?: string | string[]
  /** Unarmed people to bring through or keep alive. */
  guests?: (string | FighterOptions)[]
  /** More of them later: [{ turn: 3, foes: '2 wolf', text: 'Wolves!' }]. */
  waves?: BattleWave[]
  /** What wins: 'beat' all, the 'boss', 'reach' the exit, 'escort' guests there, 'protect' the beacons (K), 'hold' a place (H), 'last' some turns, 'break' the beacons. Default 'beat'. */
  aim?: Aim
  /** For protect, last and hold: how many turns. */
  turns?: number
  /** Your own fighters, or changes to ready ones: { knight: { hp: 14 }, ogre: { like: 'brute', hp: 16, model: 'orc' } }. */
  fighters?: Record<string, FighterOptions>
  /** Your own abilities: { quake: { shape: 'around', size: 2, damage: 2, state: 'stun', wait: 4 } }. */
  abilities?: Record<string, AbilityOptions>
  /** What the ready fighters look like: 'fantasy' 'modern' 'space' 'animals'. */
  world?: BattleWorld
  /** Where the wind blows to: 'far' 'near' 'left' 'right', or 'none'. Fire and smoke go with it. */
  wind?: 'far' | 'near' | 'left' | 'right' | 'none'
  /** false: every blow lands, and cover takes damage off instead. Default true: percent. */
  luck?: boolean
  /** 'easy' 'normal' 'hard'. Default: the 'difficulty' option of the menu. */
  level?: 'easy' | 'normal' | 'hard'
}
/** '3 raider, 1 brute' → five names. */
export function parseFoes(list: string | string[] | undefined, known: Record<string, unknown>, where: string): string[] {
  const out: string[] = []; for (const part of (Array.isArray(list) ? list : (list ?? '').split(',')).map((s) => String(s).trim()).filter(Boolean)) { const m = /^(\d+)?\s*[x×]?\s*([a-z]\w*)$/i.exec(part); if (!m) fail(`${where}: "${part}" is not understood.`, "Write a number and a kind: '3 raider, 1 brute'."); let k = m![2]; if (!(k in known) && k.endsWith('s') && k.slice(0, -1) in known) k = k.slice(0, -1); if (!(k in known)) fail(`${where}: there is no fighter "${k}".`, suggest(k, Object.keys(known))); for (let n = 0; n < +(m![1] ?? 1); n++) out.push(k) } return out
}
export const LEVELS = { easy: 0, normal: 1, hard: 2 }
/** Everything that is fixed while a battle runs, made from its options: the same for a saved one. */
export function tables(o: BattleRulesOptions): { kinds: Record<string, BattleKind>; abilities: Record<string, Ability>; heroes: { k: string; o: BattleHero }[]; guests: string[]; own: Record<string, FighterOptions> } {
  const cast = o.world ?? 'fantasy'; known(cast, CASTS, 'cast'); const own: Record<string, FighterOptions> = { ...o.fighters }; for (const [k, f] of Object.entries(own)) check(f, 'FighterOptions', `fighters.${k}`); for (const [k, a] of Object.entries(o.abilities ?? {})) check(a, 'AbilityOptions', `abilities.${k}`)
  const name = (h: string | FighterOptions, n: number, what: string) => { if (typeof h === 'string') { known(h, { ...FIGHTERS, ...own }, 'fighter'); return h } check(h, 'BattleHero', what); if (!h.like && !h.hp) fail(`${what} number ${n + 1} says neither whom it is like nor its health.`, "Example: { like: 'knight', name: 'Bram' }."); const { wounds: _, learnt: __, ...rest } = h as BattleHero, plain = `${what}_${(h.name ?? h.like ?? n + '').toLowerCase()}`, id = plain in own ? `${plain}_${n + 1}` : plain /* two knights without names are still two */; own[id] = rest; return id }
  const heroes = (o.heroes ?? ['knight', 'archer', 'mage']).map((h, n) => ({ k: name(h, n, 'hero'), o: typeof h === 'string' ? {} : h })), guests = (o.guests ?? (o.aim === 'escort' ? ['villager'] : [])).map((h, n) => name(h, n, 'guest'))
  for (const k of guests) own[k] = { ...(own[k] ?? { like: k }), guest: true, abilities: own[k]?.abilities ?? [] }
  const kinds: Record<string, BattleKind> = {}, all = { ...ABILITIES, ...o.abilities }, abilities: Record<string, Ability> = {}; for (const k of Object.keys({ ...FIGHTERS, ...own })) kinds[k] = makeKind(k, own, cast)
  for (const id of Object.keys(all)) abilities[id] = makeAbility(id, all)
  for (const [k, d] of Object.entries(kinds)) for (const a of [...d.abilities, ...(d.rage ?? []), ...(d.bursts ? [d.bursts] : [])]) if (!abilities[a]) fail(`The fighter "${k}" has the ability "${a}", which does not exist.`, suggest(a, Object.keys(abilities))); for (const a of Object.values(abilities)) if (a.summon && !kinds[a.summon]) fail(`The ability "${a.id}" calls "${a.summon}", which is no fighter.`, suggest(a.summon, Object.keys(kinds)))
  return { kinds, abilities, heroes, guests, own }
}
/** Sets a battle up. */
export function makeBattle(o: BattleRulesOptions, saved?: BattleData): BattleRules {
  const { kinds, abilities, heroes, guests } = tables(o); if (saved) return new BattleRules(saved, kinds, abilities)
  const place = o.place ?? 'pass'; if (!PLACES.includes(place)) fail(`There is no battlefield "${place}".`, suggest(place, PLACES)); const seed = o.seed ?? 1, aim: Aim = o.aim ?? (o.turns ? 'last' : 'beat'), names = Object.fromEntries(Object.keys(kinds).map((k) => [k, 1])); let foes = parseFoes(o.foes, names, 'foes'); const named = o.map ? Object.values(o.legend ?? {}).some((k) => k in kinds) : false
  if (!o.foes && !o.waves && !named) foes = ['raider', 'raider', 'bowman', 'wolf', 'brute'].slice(0, 2 + heroes.length); const n = heroes.length + guests.length + foes.length, size = o.size ?? [Math.min(14, Math.max(9, 8 + (n >> 2))), Math.min(12, Math.max(8, 7 + (n >> 2)))]; if (!(size[0] >= 6 && size[1] >= 6 && size[0] <= 24 && size[1] <= 24)) fail(`size: [${size}] is not usable.`, 'Between 6 and 24 squares each way; 9 to 14 plays best.')
  const F = o.map ? readField(o.map, o.heights, o.legend ?? {}, kinds, !!o.hex) : inventField(place, aim, size[0], size[1], seed, !!o.hex); if (o.map && (place === 'roofs' || place === 'station')) F.rim = true
  if (o.map && (aim === 'protect' || aim === 'break') && !F.keep.length) fail(`The aim is to ${aim} something, but the map has no K.`, 'Put a K where it stands.'); if (aim === 'escort' && !guests.length) fail("The aim is 'escort', but nobody is to be escorted.", "Add guests: ['villager'].")
  const turns = o.turns ?? (aim === 'hold' ? 3 : aim === 'last' || aim === 'protect' ? 6 : 0), W = o.wind ?? (F.obj.some((x) => x?.k === 'hay') || F.tile.includes('g') ? (['left', 'right', 'near', 'far'] as const)[seed % 4] : 'none'), wind = W === 'none' ? -1 : o.hex ? { far: 0, right: 2, near: 3, left: 5 }[W] : { far: 0, right: 1, near: 2, left: 3 }[W]
  if (wind === undefined) fail(`wind: '${W}' is not known.`, "Use 'far', 'near', 'left', 'right' or 'none'.")
  const S: BattleData = { cols: F.cols, rows: F.rows, hex: F.hex, rim: F.rim, h: F.h, tile: F.tile, obj: F.obj, fire: F.h.map(() => 0), smoke: F.h.map(() => 0), units: [], marks: [], wind: wind!, turn: 1, side: 'hero', seed, rng: (seed * 2654435761) >>> 0, nid: 1, aim, turns, held: 0, exits: F.exits, holds: F.holds, keep: F.keep, starts: F.starts, gates: F.gates, waves: (o.waves ?? []).map((w): BattleComing => ({ turn: w.turn, foes: parseFoes(w.foes, names, `the wave of turn ${w.turn}`), text: w.text })), level: LEVELS[o.level ?? 'normal'] ?? 1, luck: o.luck !== false, over: '', why: '', kills: 0, falls: 0, fallen: 0, broke: 0, hurt: 0, saved: 0, leaks: 0 }
  const r = new BattleRules(S, kinds, abilities), at = (l: number[], n: number) => l[n % Math.max(1, l.length)] ?? 0; if (heroes.length > 10) warn(`${heroes.length} heroes are a long turn.`, 'Three to six play best.')
  heroes.forEach((h, n) => { const u = r.add(h.k, 'hero', at(F.starts, n)); if (!u) return; if (h.o.wounds) { u.max = Math.max(2, u.max - h.o.wounds); u.hp = u.max } if (h.o.learnt) u.more = h.o.learnt.filter((a) => abilities[a] || fail(`The hero has learnt "${a}", which is no ability.`, suggest(a, Object.keys(abilities)))) }); guests.forEach((k, n) => r.add(k, 'hero', at(F.guests.length ? F.guests : F.starts, F.guests.length ? n : heroes.length + n)))
  // Shooters look for high places, the others stand nearer.
  const far = (k: string) => abilities[kinds[k].abilities[0]]?.max > 1 || kinds[k].boss, posts = F.posts.length ? F.posts.slice() : F.gates.slice(); if (o.map) foes.forEach((k, n) => r.add(k, 'foe', at(posts, n))); else for (const k of foes) { posts.sort((a, b) => (far(k) ? F.h[b] - F.h[a] + (((a / F.cols) | 0) - ((b / F.cols) | 0)) * 0.4 : ((b / F.cols) | 0) - ((a / F.cols) | 0)) || a - b); const i = posts.length ? posts.splice(posts.length > 3 ? Math.floor(r.rand() * 2) : 0, 1)[0] : at(F.gates, 0); r.add(k, 'foe', i) }
  for (const [k, i] of F.named) r.add(k, 'foe', i); for (const u of S.units) if (u.side === 'foe') u.act = 1; r.ev = []; if (!S.units.some((u) => u.side === 'foe') && !S.waves.length && aim !== 'reach' && aim !== 'break') fail('The battle has nobody to fight against.', "Give it foes: '3 raider, 1 brute', E on the map, or waves."); return r
}
/** Unit for unit: health, for the end of a mission. */
export const standing = (r: BattleRules): BattleUnit[] => r.S.units.filter((u) => u.side === 'hero' && !u.owner && !r.def(u).guest)
/** What the players chose in the menu, if the game asks how hard it should be. */
export const menuLevel = (g: any): 'easy' | 'normal' | 'hard' => { if (!g.config.menu?.options?.difficulty) return 'normal'; const v = String(g.option('difficulty')).toLowerCase(); return v === 'easy' || v === 'hard' ? v : 'normal' }
