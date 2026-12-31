// Which sights a land of kilometres has, and where. Whoever explores one wants to know what lies behind the next ridge: so no kind comes a second time before every one that suits the land has been there once, each stands
// where it belongs, a tower on a hill, a wreck on the shore, a waterfall where the land falls, and one that does come again is of another size and has something beside it.
import type { Rng } from '../core/math'
import { smooth } from '../core/math'
import type { BiomeName } from './biomes'
import type { Land, XZ } from './land'

/** What suits a land, what is typical of it first. */
const KINDS: Record<BiomeName, string[]> = {
  meadow: ['giant_tree', 'windmill', 'ruin', 'stone_circle', 'tower', 'waterfall', 'camp', 'obelisk', 'farm', 'arch', 'cairn', 'hay'], forest: ['waterfall', 'ruin', 'giant_tree', 'camp', 'tower', 'stone_circle', 'hut', 'obelisk', 'arch', 'tree_circle', 'cairn'],
  pinewood: ['waterfall', 'stone_circle', 'tower', 'cabin_rocks', 'camp', 'ruin', 'hut', 'obelisk', 'arch', 'cairn'], autumn: ['giant_autumn', 'ruin', 'windmill', 'camp', 'tower', 'waterfall', 'farm', 'stone_circle', 'obelisk', 'cairn', 'hay'],
  jungle: ['temple', 'waterfall', 'giant_tree', 'arch', 'obelisk', 'ruin', 'hut', 'tower', 'stone_circle', 'camp', 'bones'], swamp: ['tree_circle', 'ruin', 'shipwreck', 'stone_circle', 'camp', 'tower', 'hut', 'obelisk', 'graves', 'cairn'],
  desert: ['arch', 'bones', 'ruin', 'oasis', 'temple', 'tower', 'obelisk', 'spires', 'camp', 'cairn'], canyon: ['arch', 'bones', 'ruin', 'spires', 'tower', 'obelisk', 'camp', 'cabin_rocks', 'cairn'],
  savanna: ['baobab_lone', 'kopje', 'bones', 'ruin', 'hut', 'waterfall', 'obelisk', 'stone_circle', 'camp', 'cairn'], beach: ['shipwreck', 'arch', 'hut', 'tower', 'ruin', 'waterfall', 'obelisk', 'camp', 'temple', 'cairn'],
  island: ['temple', 'waterfall', 'shipwreck', 'arch', 'tower', 'hut', 'giant_tree', 'ruin', 'obelisk', 'camp', 'stone_circle', 'cairn'], snow: ['ice_crystals', 'tower', 'bones', 'stone_circle', 'ruin', 'arch', 'obelisk', 'camp', 'cabin_rocks', 'cairn'],
  tundra: ['stone_circle', 'bones', 'tower', 'arch', 'ruin', 'shipwreck', 'obelisk', 'camp', 'cabin_rocks', 'cairn'], volcano: ['arch', 'temple', 'crystal_heart', 'bones', 'ruin', 'tower', 'spires', 'obelisk', 'cairn'],
  alien: ['crystal_heart', 'arch', 'bones', 'spires', 'obelisk', 'shroom_ring', 'stone_circle'], moon: ['obelisk', 'arch', 'spires', 'stone_circle', 'cabin_rocks', 'cairn'], farmland: ['farm', 'windmill', 'giant_tree', 'hay', 'ruin', 'tower', 'waterfall', 'stone_circle', 'camp', 'obelisk'],
  graveyard: ['graves', 'ruin', 'tower', 'tree_circle', 'stone_circle', 'obelisk', 'temple', 'cairn'], wasteland: ['ruin', 'bones', 'shipwreck', 'spires', 'tower', 'arch', 'obelisk', 'camp', 'cairn'],
  mushroom: ['shroom_ring', 'giant_tree', 'crystal_heart', 'waterfall', 'stone_circle', 'arch', 'ruin', 'obelisk'], crystal: ['crystal_heart', 'arch', 'spires', 'ice_crystals', 'obelisk', 'stone_circle', 'ruin'], cherry: ['torii', 'giant_cherry', 'waterfall', 'temple', 'tower', 'stone_circle', 'hut', 'camp', 'ruin', 'cairn'],
}
/** What may stand beside another one. */ const SMALL = ['cairn', 'camp', 'obelisk', 'cabin_rocks']
/** What a place is like: metres that it rises over what lies round it, how steep it is, and metres to the water. */
interface Lie { rise: number; steep: number; shore: number }
/** How well a kind stands there. Below 0 it does not at all. */
const FITS: Record<string, (l: Lie) => number> = {
  tower: (l) => l.rise * 0.35 - l.steep * 6, windmill: (l) => l.rise * 0.25 - l.steep * 12 + 1, shipwreck: (l) => l.shore > 260 ? -1 : 8 - l.shore * 0.03, arch: (l) => 2 + smooth(400, 80, l.shore) * 3 + l.rise * 0.1, obelisk: (l) => 1 + l.rise * 0.2, 
  farm: (l) => 4 - l.steep * 40, hut: (l) => 2 - l.steep * 10, camp: (l) => 2 - l.steep * 10, temple: (l) => 3 - l.steep * 18, ruin: (l) => 2 - l.steep * 12, oasis: (l) => 3 - l.rise * 0.3 - l.steep * 10, giant_tree: (l) => 2 + l.rise * 0.1, stone_circle: (l) => 2 + l.rise * 0.15 - l.steep * 12, bones: (l) => 3 - l.rise * 0.15 - l.steep * 10,
}
export interface Sight extends XZ { name: string; /** How large it is: 1 as usual. */ k: number; from?: XZ; /** Stands beside it. */ beside?: string; yaw?: number }

function lieOf(land: Land, { x, z }: XZ): Lie {
  const p = land.plan!, low = land.o.level, y = p.height(x, z), e = 24, dx = p.height(x + e, z) - p.height(x - e, z), dz = p.height(x, z + e) - p.height(x, z - e); let round = 0, shore = Infinity; for (let i = 0; i < 8; i++) round += p.height(x + Math.cos(i * 0.785) * 70, z + Math.sin(i * 0.785) * 70) / 8
  if (low !== null) for (let r = 30; r <= 400 && shore === Infinity; r += 30) for (let i = 0; i < 16; i++) if (p.height(x + Math.cos(i * 0.3927) * r, z + Math.sin(i * 0.3927) * r) < low) { shore = r; break } return { rise: y - round, steep: Math.sqrt(dx * dx + dz * dz) / (2 * e), shore }
}
/** The nearest place in some direction that is as low as a shore. */
function ashore(land: Land, at: XZ): XZ | undefined { const p = land.plan!, low = land.o.level!; for (let r = 10; r < 330; r += 10) for (let i = 0; i < 24; i++) { const x = at.x + Math.cos(i * 0.2618) * r, z = at.z + Math.sin(i * 0.2618) * r, y = p.height(x, z); if (y > low - 0.2 && y < low + 1.3 && p.slope(x, z) < 0.14 && !land.rivers.some((q) => q.some((e, k) => k % 6 === 0 && (e.x - x) ** 2 + (e.z - z) ** 2 < 900))) return { x: Math.round(x), z: Math.round(z) } } return undefined }
/** A place for a waterfall: a hillside as high as one, above ground on which its pool can lie. */
function fallIn(land: Land, rng: Rng): Sight | undefined {
  const p = land.plan!, low = land.o.level ?? -1e9, half = land.t.half; let best: Sight | undefined, most = -Infinity
  for (let i = 0; i < 900; i++) {
    const a = rng.range(0, 6.283), d = rng.range(220, half * 0.85), x = Math.round(Math.sin(a) * d), z = Math.round(Math.cos(a) * d), e = Math.max(12, p.step * 0.6), dx = p.height(x + e, z) - p.height(x - e, z), dz = p.height(x, z + e) - p.height(x, z - e), l = Math.sqrt(dx * dx + dz * dz); if (l / (2 * e) < 0.38) continue
    const ux = -dx / l, uz = -dz / l, foot = p.height(x + ux * 14, z + uz * 14), up = p.height(x - ux * 22, z - uz * 22) - foot, on = foot - p.height(x + ux * 60, z + uz * 60); if (up < 12 || up > 34 || on > 14 || on < -1 || foot < low + 2 || land.out(x, z) > -40) continue
    if ((land.o.flat ?? []).some((f) => (f.x - x) ** 2 + (f.z - z) ** 2 < (f.r + 50) ** 2) || land.rivers.some((r) => r.some((q, k) => k % 6 === 0 && (q.x - x) ** 2 + (q.z - z) ** 2 < 3600)) || land.sights.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 14400)) continue
    const score = up * 0.4 - Math.abs(d - half * 0.4) / half * 20 - on * 0.4 + rng.range(0, 3); if (score > most) { most = score; best = { x, z, name: 'waterfall', k: 1, yaw: Math.atan2(ux, uz) } }
  } return best
}
/** The way that water takes from a place downhill, or up to where it comes from: a point every eight metres. */
export function runs(land: Land, x: number, z: number, wx: number, wz: number, steps: number, up: boolean): XZ[] {
  const p = land.plan!, low = land.o.level ?? -1e9, out: XZ[] = [{ x, z }]; for (let i = 0; i < steps; i++) { const e = 12, s = up ? 1 : -1, gx = (p.height(x + e, z) - p.height(x - e, z)) * s, gz = (p.height(x, z + e) - p.height(x, z - e)) * s, g = Math.sqrt(gx * gx + gz * gz); if (g < 0.5) break; wx = wx * 0.55 + gx / g * 0.45; wz = wz * 0.55 + gz / g * 0.45; const l = Math.sqrt(wx * wx + wz * wz) || 1; x += wx / l * 8; z += wz / l * 8; out.push({ x, z }); if (p.height(x, z) < low + 0.3) break } return out
}
/** Gives every place that the land has found worth seeing something to be seen. asked: what a game wants, each once, wherever it stands best. */
export function sightsOf(land: Land, biome: BiomeName, rng: Rng, spots: (XZ & { from?: XZ })[], asked?: string[]): Sight[] {
  const all = asked ?? KINDS[biome], fall = all.includes('waterfall') ? fallIn(land, rng) : undefined, kinds = all.filter((n) => n !== 'waterfall' || asked && !fall), left = spots.map((s) => ({ s, lie: lieOf(land, s) })), out: Sight[] = []
  for (let round = 0; left.length && round < (asked ? 1 : 6); round++) for (const name of round ? [...kinds].sort((a, b) => +SMALL.includes(a) - +SMALL.includes(b)) : kinds) {
    if (!left.length) break; let best = -1, most = asked ? -Infinity : 0; left.forEach(({ lie }, i) => { const fit = FITS[name]?.(lie) ?? 1.5, v = fit + rng.range(0, 2.5); if ((asked || fit > 0) && v > most) { most = v; best = i } }); if (best < 0) continue
    const [{ s, lie }] = left.splice(best, 1), at = name === 'shipwreck' ? ashore(land, s) ?? (asked && s) : s; if (!at) { left.push({ s, lie }); continue }
    const again = out.some((o) => o.name === name), other = !asked && rng.next() < (again ? 0.85 : 0.3) ? rng.pick(SMALL.filter((n) => n !== name && kinds.includes(n))) : undefined; out.push({ x: at.x, z: at.z, from: s.from, name, k: again ? rng.range(0.72, 1.4) : 1, beside: other, yaw: name === 'shipwreck' ? rng.range(0, 6.28) : undefined })
  } if (fall) out.push(fall); return out
}
