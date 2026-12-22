// The sound of a place: a bed that never repeats noticeably, and now and then something in the distance.
import type { Game } from '../game'
import { Vector3 } from 'three'
import { closest, report } from '../core/errors'
import { clamp, fxRng } from '../core/math'
import type { Mixer, Sound } from './mixer'
import { PLACE_LIKE } from './names'

type Bed = [sound: string, volume: number, pitch?: number]
/** What, how often on average (seconds), volume, nearest and farthest in metres, pitch range. */
type Spot = [sound: string, every: number, volume: number, near: number, far: number, low?: number, high?: number]
interface Place { beds: Bed[]; spots?: Spot[] }
const birds: Spot[] = [['chirp', 3.2, 0.8, 8, 26, 0.8, 1.25], ['chirp', 6, 0.6, 14, 30, 0.45, 0.65]]
/** Used when the library has no ambience of that name in the build. */
export const PLACES: Record<string, Place> = {
  meadow: { beds: [['wind', 0.45, 1.15]], spots: birds }, forest: { beds: [['wind', 0.6, 0.95]], spots: birds }, pinewood: { beds: [['wind', 0.75, 0.8]], spots: [birds[1]] }, autumn: { beds: [['wind', 0.7, 0.9]], spots: [birds[1]] }, cherry: { beds: [['wind', 0.4, 1.2]], spots: birds },
  jungle: { beds: [['crickets', 1.2, 1.1], ['wind', 0.35, 0.9]], spots: [['chirp', 1.8, 0.8, 6, 24, 0.5, 1.4], ['squeak', 7, 0.35, 14, 30, 0.6, 1]] }, swamp: { beds: [['crickets', 1, 0.85], ['wind', 0.3, 0.7]], spots: [['bubbles', 5, 0.7, 5, 14, 0.5, 0.8], ['growl', 9, 0.14, 12, 26, 1.7, 2.3]] },
  desert: { beds: [['wind', 0.8, 0.85]] }, canyon: { beds: [['wind', 0.85, 0.75]] }, savanna: { beds: [['wind', 0.5, 1], ['crickets', 0.6]], spots: [['chirp', 6, 0.6, 14, 30, 0.5, 0.8]] }, farmland: { beds: [['wind', 0.45, 1.05], ['crickets', 0.35]], spots: birds },
  beach: { beds: [['ocean', 1]], spots: [['chirp', 8, 0.5, 14, 30, 0.35, 0.5]] }, island: { beds: [['ocean', 0.9], ['wind', 0.3]], spots: [birds[0]] }, snow: { beds: [['wind', 0.7, 1.1]] }, tundra: { beds: [['wind', 1, 0.9]] }, volcano: { beds: [['fire', 0.8, 0.45], ['wind', 0.5, 0.55]], spots: [['explosion', 13, 0.12, 24, 40, 0.4, 0.6]] },
  graveyard: { beds: [['wind', 0.8, 0.75], ['crickets', 0.3, 0.8]], spots: [['moan', 19, 0.12, 20, 34, 0.8, 1]] }, wasteland: { beds: [['wind', 0.9, 0.7]], spots: [['clank', 15, 0.2, 18, 34, 0.6, 0.9]] }, mushroom: { beds: [['crickets', 0.5, 1.3], ['wind', 0.3, 1.2]], spots: [['drip', 4, 0.6, 5, 16, 0.6, 1.2]] }, crystal: { beds: [['wind', 0.4, 1.4]], spots: [['gem', 9, 0.16, 10, 26, 0.6, 1.2]] },
  alien: { beds: [['hum', 0.6, 0.55], ['wind', 0.6, 1.5]], spots: [['sonar', 13, 0.12, 14, 34, 0.5, 0.9]] }, moon: { beds: [['hum', 0.5, 0.4]] }, night: { beds: [['crickets', 1], ['wind', 0.3, 0.85]] },
  cave: { beds: [['wind', 0.45, 0.5], ['hum', 0.3, 0.4]], spots: [['drip', 2.6, 0.9, 4, 18, 0.7, 1.3]] }, dungeon: { beds: [['wind', 0.4, 0.5], ['hum', 0.25, 0.45]], spots: [['drip', 4.5, 0.7, 6, 20, 0.7, 1.2], ['clank', 21, 0.12, 18, 34, 0.6, 0.9]] }, crypt: { beds: [['wind', 0.5, 0.45]], spots: [['moan', 23, 0.12, 18, 34, 0.7, 0.9], ['drip', 7, 0.6, 8, 20]] },
  sewer: { beds: [['river', 0.5, 0.8]], spots: [['drip', 1.8, 0.9, 4, 16, 0.7, 1.3]] }, station: { beds: [['hum', 1, 0.8]], spots: [['beep', 11, 0.1, 10, 24, 0.7, 1.1], ['clank', 17, 0.12, 16, 32, 0.5, 0.8]] }, spaceship: { beds: [['hum', 1.1, 0.6]], spots: [['beep', 12, 0.08, 8, 20, 0.9, 1.4]] }, lab: { beds: [['hum', 0.8, 1.2]], spots: [['beep', 7, 0.1, 8, 20, 0.8, 1.5]] }, factory: { beds: [['hum', 1.2, 0.7]], spots: [['clank', 3, 0.3, 12, 30, 0.5, 1]] },
  space: { beds: [['hum', 0.5, 0.35]] }, city: { beds: [['hum', 0.4, 0.7], ['wind', 0.4, 0.8]], spots: [['horn', 14, 0.09, 22, 40, 0.8, 1.2], ['siren', 60, 0.03, 34, 44]] }, horror: { beds: [['hum', 0.8, 0.4], ['wind', 0.5, 0.45]], spots: [['clank', 13, 0.18, 14, 34, 0.4, 0.8], ['door_open', 23, 0.2, 14, 30, 0.5, 0.8], ['moan', 31, 0.1, 20, 36, 0.6, 0.9]] },
  rain: { beds: [['rain', 1]] }, storm: { beds: [['rain', 1.5, 0.95], ['wind', 1.2, 0.9]], spots: [['thunder', 12, 0.55, 20, 40, 0.7, 1.1]] }, wind: { beds: [['wind', 1]] }, blizzard: { beds: [['wind', 1.6, 1.25]] }, fire: { beds: [['fire', 1]] }, river: { beds: [['river', 1]] }, waterfall: { beds: [['river', 1.4, 0.7], ['rain', 0.8, 0.7]] }, ocean: { beds: [['ocean', 1]] }, underwater: { beds: [['hum', 0.6, 0.5]], spots: [['bubbles', 3.5, 0.6, 4, 16, 0.5, 1]] },
  crowd: { beds: [], spots: [['cheer', 4, 0.35, 14, 30, 0.8, 1.1], ['applause', 7, 0.35, 14, 30]] }, tavern: { beds: [['fire', 0.6]] },
}
/** Plays and cross-fades ambiences. */
/** @internal Can this place be heard in this build? For parts of the engine that would like a background sound but do not insist. */
export const placeReady = (g: Game, n: string) => g.assets.has('ambience', n) || g.assets.has('ambience', PLACE_LIKE[n]) || n in PLACES
export class Ambience {
  /** What is playing now. */ now: string[] = []
  private beds: Sound[] = []; private spots: { s: Spot; at: number }[] = []
  constructor(private m: Mixer) {}
  play(names: string | string[] | null, volume = 1, fade = 1.5) {
    const list = names === null ? [] : Array.isArray(names) ? names : [names]
    if (list.join() === this.now.join() && this.beds.some((b) => b.playing) === list.length > 0) return
    for (const b of this.beds) b.stop(fade); this.beds = []; this.spots = []; this.now = list
    for (const n of list) {
      const a = this.m.g.assets, lib = a.has('ambience', n) ? n : a.has('ambience', PLACE_LIKE[n]) ? PLACE_LIKE[n] : undefined, p = PLACES[n]
      if (lib) { this.beds.push(this.m.play(lib, { loop: true, fade, volume, bus: 'ambience', vary: 0, priority: 10 }, 'g.ambience')); continue }
      if (!p && this.m.g.tool.catalog?.ambience?.includes(n)) { report(this.m.g.assets.missing('ambience', n, 'g.ambience()')); continue }
      if (!p) { const all = [...Object.keys(PLACES), ...(this.m.g.tool.catalog?.ambience ?? [])], near = closest(n, all, 4); report(new Error(`g.ambience('${n}'): there is no ambience called "${n}".\n  Fix: ${near.length ? `Did you mean ${near.map((x) => `"${x}"`).join(', ')}?` : `Choose one of: ${Object.keys(PLACES).join(', ')}.`}`)); continue }
      for (const [s, v, pitch] of p.beds) this.beds.push(this.m.play(s, { loop: true, fade, volume: v * volume, pitch, bus: 'ambience', vary: 0, priority: 10 }, 'g.ambience'))
      for (const s of p.spots ?? []) this.spots.push({ s: [s[0], s[1], s[2] * volume, s[3], s[4], s[5], s[6]], at: this.m.time + fxRng.range(0.3, 1.5) * s[1] })
    }
  }
  private falls = new Map<string, { s: Sound; v: number }>()
  /** Rain and wind come with the sky by themselves, softer and duller under a roof, unless the game has chosen such a sound itself. */
  private weather() {
    const m = this.m, now = (m.g as any).sky?.now as { rain: number; wind: number } | undefined, own = !now || this.now.some((n) => /rain|storm|blizzard|wind|underwater|space|moon/.test(n))
    m.graph.roof.frequency.setTargetAtTime(m.cover ? 1100 : 20000, m.ctx.currentTime, 0.3)
    for (const [kind, much, recorded] of [['rain', now?.rain ?? 0, ['rain_heavy', 'rain_light']], ['wind', ((now?.wind ?? 1) - 1.4) / 2.2, ['blizzard']]] as [string, number, string[]][]) {
      const v = own ? 0 : clamp(much) ** 0.7 * (1 - 0.45 * m.cover), w = this.falls.get(kind)
      if (!w) { if (v > 0.05) this.falls.set(kind, { v, s: m.play(Object.hasOwn(m.bank.custom, kind) ? kind : recorded.find((n) => m.g.assets.has('ambience', n)) ?? kind, { loop: true, fade: 1.5, volume: v, bus: 'outside' as 'ambience', vary: 0, priority: 9 }, 'the weather') }) }
      else if (v < 0.02) { w.s.stop(2); this.falls.delete(kind) } else if (Math.abs(v - w.v) > 0.03) { w.v = v; w.s.set({ volume: v }) }
    }
  }
  /** @internal a new scene has its own weather */ clear() { this.play(null, 1, 0.6); for (const w of this.falls.values()) w.s.stop(0.6); this.falls.clear() }
  private turn = 0
  /** @internal */ update() {
    if (++this.turn % 12 === 0) this.weather()
    if (!this.spots.length || this.m.g.paused) return
    for (const x of this.spots) if (this.m.time > x.at) {
      const [name, every, volume, near, far, lo = 0.9, hi = 1.1] = x.s, a = fxRng.next() * Math.PI * 2, d = fxRng.range(near, far), e = this.m.earAt; x.at = this.m.time + every * fxRng.range(0.35, 1.9)
      this.m.play(name, { at: new Vector3(e.x + Math.sin(a) * d, e.y + fxRng.range(0, 5), e.z + Math.cos(a) * d), volume: volume * 1.6, pitch: fxRng.range(lo, hi), range: far * 2.4, bus: 'ambience', priority: 1 }, 'g.ambience')
    }
  }
}
