// Places one walks into: what happens there, and what they are called. A zone with a name greets whoever comes there for the first time, stands on the map from then on, and may have music, weather and a view of its own; g.place() tells the rules
// where somebody is.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { toVec, type Place } from '../core/math'
import type { MusicOptions } from '../audio/music'
import type { Player } from '../input/input'
import type { CameraHintOptions } from '../render/camera'
import { kept, type SkyOptions } from '../world/sky'
import { sourceOf } from '../ui/lines'
import { foundAt, type MapPlace } from './atlas'

export interface ZoneOptions {
  /** Its middle. */
  pos?: Place
  /** Radius, for a round zone. One with a name reaches as far up and down as that, at least 12 m. */
  r?: number
  /** [width, height, depth], for a box. */
  size?: [number, number, number]
  /** What the place is called. It is read at the first visit, stands on the map from then on, and g.place(hero) gives it to the rules. Of places that lie in each other the smallest counts. */
  name?: string
  /** A line under its name, on the screen and on the map. */
  text?: string
  /** Its sign on the map, an icon: './geco find icon lighthouse'. Default: a small diamond. */
  icon?: string
  /** On the map from the start. Default: only once somebody has been there. */
  known?: boolean
  /** Music while one is there: a track, { style: 'western' }, or null for silence. It fades over, and what played before comes back, or what was asked for meanwhile. Every device plays that of its own player. */
  music?: string | MusicOptions | null
  /** Weather and air of the place: { weather: 'fog', haze: 2 }. They go over softly, and what was before comes back, or what was asked for meanwhile; the weather of g.days goes on outside. With several players the place where most of them are has its way, for all alike. */
  sky?: SkyOptions
  /** How the camera sees whoever is there: { distance: 12, pitch: 0.6 }, as g.camera.hint takes it. */
  camera?: Pick<CameraHintOptions, 'distance' | 'height' | 'pitch' | 'yaw' | 'fov' | 'look' | 'share'>
  /** Seconds in which music and sky go over. Default 4. */
  seconds?: number
  /** Who sets it off. Default 'player'. */
  by?: string
  enter?: (who: any, self: any) => void
  leave?: (who: any, self: any) => void
  /** Runs on every step while they are inside. */
  stay?: (who: any, dt: number) => void
  /** Works once only. */
  once?: boolean
  tag?: string | string[]
}

/** Where somebody is who may sit in something. */ const standing = (e: Entity) => e.parent ? e.place : e.pos
/** All with a tag, but a car only if nobody with it sits in it. */ export const about = (g: Game, by: string): any[] => g.all(by).filter((w) => !w.rider?.is?.(by))
interface Zone { e: Entity; o: ZoneOptions; /** Its name as rules know it. */ name: string; /** How much ground it covers. */ wide: number; spot?: MapPlace; hints: (() => void)[] }
interface Kit { /** Those with a name or an air of their own. */ all: Zone[]; /** The name of the place where each player is. */ at: Map<Player, string | undefined>; /** Whose sky it is, all that is asked of it outside of that place, and what was asked of it when it was set last. */ sky?: Zone; out: Air; last: Air; /** The same of the music at this device. */ music?: Zone; before?: unknown[]; played?: unknown[]; next: number }
/** All that has been asked of a sky. */ type Air = Record<string, unknown>
const kits = new WeakMap<Game, Kit>(), kitOf = (g: Game) => { let k = kits.get(g); if (!k) kits.set(g, k = { all: [], at: new Map(), out: {}, last: {}, next: 0 }); return k }

function has({ e, o }: { e: Entity; o: ZoneOptions }, p: Vector3): boolean {
  const s = o.size, c = e.pos; if (s) return Math.abs(p.x - c.x) <= s[0] / 2 && Math.abs(p.z - c.z) <= s[2] / 2 && Math.abs(p.y - c.y) <= s[1]
  const r = o.r ?? 2; return o.name ? (p.x - c.x) ** 2 + (p.z - c.z) ** 2 <= r * r && Math.abs(p.y - c.y) <= Math.max(r, 12) : p.distanceTo(c) <= r
}
/** The smallest of those that somebody is in. */
function inner(g: Game, p: Vector3, want: (z: Zone) => boolean): Zone | undefined { let best: Zone | undefined; for (const z of kitOf(g).all) if (want(z) && (!best || z.wide < best.wide) && has(z, p)) best = z; return best }
const named = (z: Zone) => !!z.name, airy = (z: Zone) => !!z.o.sky, tuned = (z: Zone) => z.o.music !== undefined

function make(g: Game, o: ZoneOptions): Entity {
  check(o, 'ZoneOptions', 'g.zone'); const by = o.by ?? 'player', e = new Entity(g, { pos: o.pos, tag: o.tag, data: { $zone: by } }), inside = new Set<Entity>(), z = { e, o }
  const watch = (dt: number) => {
    if (!e.alive) return; const now = about(g, by).filter((w) => has(z, standing(w)))
    for (const w of now) { if (!inside.has(w)) { inside.add(w); o.enter?.(w, e); if (o.once) { e.remove(); return } } o.stay?.(w, dt) } for (const w of [...inside]) if (!now.includes(w)) { inside.delete(w); o.leave?.(w, e) }
  }; watch.of = e; if (o.enter || o.leave || o.stay || o.once) e.on('remove', g.update(watch))
  if (o.name === undefined && !o.sky && o.music === undefined && !o.camera) return e
  if (o.name !== undefined && (typeof o.name !== 'string' || !o.name)) fail('g.zone(): name is empty.', "Give what the place is called: g.zone({ pos: [0, 40], r: 30, name: 'The old mill' })."); if (o.sky && (o.sky.time !== undefined || o.sky.cycle !== undefined)) fail('g.zone(): sky has a time of day.', 'The hour is the same everywhere. Give weather and air: sky: { weather: \'fog\' }, and change the hour with g.sky.set({ time }, seconds).')
  const kit = kitOf(g), zone: Zone = { e, o, name: o.name ? sourceOf(o.name) : '', wide: o.size ? o.size[0] * o.size[2] : Math.PI * (o.r ?? 2) ** 2, hints: [] }; kit.all.push(zone)
  if (o.name) { const same = kit.all.find((z) => z !== zone && z.name === zone.name)?.spot /* one place may have several zones */; zone.spot = same ?? g.map.place(o.name, e.pos, { text: o.text, icon: o.icon, known: o.known }); zone.spot.entered = true }
  if (o.camera) for (const rig of g.render.rigs) zone.hints.push(rig.hint({ at: e.pos, ...(o.size ? { size: o.size } : { r: o.r ?? 2 }), ...o.camera }))
  e.on('remove', () => { const i = kit.all.indexOf(zone); if (i >= 0) kit.all.splice(i, 1); if (!kit.all.some((z) => z.spot === zone.spot)) zone.spot?.remove(); for (const f of zone.hints) f() }); return e
}
/** Whose sky it is: that of the place where most of those who play are, of two the first player's. */
function skies(g: Game, K: Kit) {
  let best: Zone | undefined, most = 0; const votes = new Map<Zone | undefined, number>(); for (const p of g.players) if (p.entity && !p.bot) { const z = inner(g, standing(p.entity), airy), n = (votes.get(z) ?? 0) + 1; votes.set(z, n) } for (const [z, n] of votes) if (n > most) { most = n; best = z }
  if (!most || best === K.sky) return; const now = since(g, K), seconds = best?.o.seconds ?? K.sky?.o.seconds ?? 4; K.sky = best; shows(g, K, now, seconds)
}
/** What a sky is when this is asked of it as well. */
const over = (was: Air, o: Air): Air => ({ ...kept(was, o), ...o })
/** What is not the same any more, but for the hour, which is no place's own. */
const differs = (was: Air, now: Air): Air => { const to: Air = {}; for (const k in { ...was, ...now }) if (k !== 'time' && was[k] !== now[k]) to[k] = now[k]; return to }
/** What has been asked of the sky while somebody was in a place with an air of its own counted there at once, and it counts outside. Gives all that is asked of it now. */
function since(g: Game, K: Kit): Air { const now = g.sky._said() as Air; K.out = K.sky ? over(K.out, differs(K.last, now)) : now; return now }
/** Brings the sky from what it is now to what it is outside, with the air of the place over that. */
function shows(g: Game, K: Kit, now: Air, seconds: number, o?: SkyOptions) { const air = K.sky?.o.sky as Air | undefined; g.sky.set({ ...differs(now, air ? over(K.out, air) : K.out), ...o }, seconds); K.last = g.sky._said() as Air }
/** @internal The weather of the whole land, which changes by itself: a place with an air of its own keeps that, and whoever leaves it finds the weather outside. */
export function weathers(g: Game, o: SkyOptions, seconds: number) { const K = kits.get(g); if (!K?.sky) { g.sky.set(o, seconds); return } const now = since(g, K), { time, ...rest } = o; K.out = over(K.out, rest); shows(g, K, now, seconds, { time }) }
/** What the player at this device hears. What a game asks for while he is in a place with music of its own is heard at once, and goes on when he leaves. */
function tunes(g: Game, K: Kit) {
  const p = g.players.find((q) => q.local && !q.bot && q.entity); if (!p) return; const z = inner(g, standing(p.entity!), tuned); if (z === K.music) return; const seconds = z?.o.seconds ?? K.music?.o.seconds ?? 4, now = g.music._asked(), newer = now !== K.played; if (newer) K.before = now; K.music = z
  if (z) g.music(z.o.music!, { fade: seconds }); else if (!newer) { const [name, o] = K.before ?? []; g.music((name ?? null) as string | null, { ...(o as object), fade: seconds }) } K.played = z && g.music._asked()
}
/** @internal The music of the whole land, which changes by itself: a place with its own goes on playing that, and whoever leaves it hears the other. */
export function plays(g: Game, music: MusicOptions, o: { fade: number }) { const K = kits.get(g); if (!K?.music) { g.music?.(music, o); return } K.before = [music, o]; K.played = g.music._asked() }

declare module '../game' {
  interface Game {
    /**
     * A place that something happens in: g.zone({ pos: [0, 20], r: 4, enter: (who) => …, leave, stay }). With a name it is a place of the world, read at the first visit and then on the map: g.zone({ pos: [0, 80], r: 40, name: 'The old mill', text: 'Nobody has ground here for years', music, sky, camera }).
     */
    zone(o: ZoneOptions): Entity
    /** The name of the place where somebody is, that of the smallest g.zone({ name }) around him: if (g.place(hero) === 'The old mill') …. g.on('place', (who, name, was) => …) hears of every change of a player's. */
    place(who?: Place): string | undefined
  }
}
export const zonePlugin: Plugin = {
  name: 'zone', order: 5,
  install(g) { g.zone = (o) => make(g, o ?? {}); g.place = (who) => { const at = who ?? g.player?.entity; if (!at) return undefined; return inner(g, at instanceof Entity ? standing(at) : toVec(at, _v, (x, z) => g.groundAt(x, z), 'g.place'), named)?.name } },
  sceneStart(g) { kits.delete(g) },
  tick(g) {
    const K = kits.get(g); if (!K?.all.length) return; const { tick } = g.clock; if (tick % 6 === 3 && !g.demo) for (const p of g.players) {
      const e = p.entity; if (!e?.alive) continue; const z = inner(g, standing(e), named), name = z?.name, was = K.at.get(p); if (name === was) continue; K.at.set(p, name); g.emit('place', e, name, was); if (z && !p.bot && !z.spot!.found) foundAt(g, z.spot!, p)
    } if (tick % 30 === 9 && (K.sky || K.all.some(airy))) skies(g, K)
  },
  frame(g) { const K = kits.get(g); if (!K?.all.length && !K?.music || g.demo || K.next-- > 0) return; K.next = 15; if (K.music || K.all.some(tuned)) tunes(g, K) },
}
const _v = new Vector3()
