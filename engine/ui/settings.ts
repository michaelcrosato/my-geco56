// What players set for themselves: one place for the settings page, for menus of a game's own and for whoever wants to know.
import { fail } from '../core/errors'
import { machine } from '../core/device'
import type { Game } from '../game'
import type { ControlSettings } from '../input/input'

export interface PlayerSettings extends ControlSettings {
  /** How loud everything is, 0 to 1. */ volume: number
  /** Music, 0 to 1. */ music: number
  /** Effects, 0 to 1. */ effects: number
  /** Voices, 0 to 1. Follows the effects until it is set. */ voices: number
  /** Sounds are written on the screen as well. */ captions: boolean
  /** How much the graphics card has to do. 'auto' suits the device. */ quality: 'auto' | 'low' | 'medium' | 'high' | 'ultra'
  /** The whole picture, -1 darker to 1 brighter. */ brightness: number
  /** The sun, fire and lamps shine brighter than white where the display can show it. */ hdr: boolean
  /** How much the camera shakes, 0 to 1. */ shake: number
  /** Size of all texts: 1 is normal, 1.4 huge. */ textSize: number
}
interface Spec { /** Its name in the save. */ key: string; first: (g: Game) => unknown; /** Least and most of a number, or the words it may be. */ range?: [number, number]; words?: string[]; then?: (g: Game, v: any) => void }
const part = (key: string, first: (g: Game) => unknown = () => 1): Spec => ({ key, first, range: [0, 1] })
const OURS: Record<Exclude<keyof PlayerSettings, keyof ControlSettings>, Spec> = {
  volume: part('$sound'), music: part('$music'), effects: part('$sfx'), voices: part('$voice', (g) => g.save.$sfx ?? 1),
  captions: { key: '$captions', first: (g) => g.render?.lookName === 'horror' },
  quality: { key: '$quality', first: () => 'auto', words: ['auto', 'low', 'medium', 'high', 'ultra'], then: (g, v) => { if (v === 'auto') delete g.save.$quality; g.render?.setQuality(v === 'auto' ? machine().name : v); g.ui?.measure() } },
  brightness: { key: '$bright', first: () => 0, range: [-1, 1] }, hdr: { key: '$hdr', first: () => true }, shake: part('$shake'), textSize: { key: '$text', first: () => 1, range: [0.8, 1.6], then: (g) => g.ui?.measure() },
}
/** Every one can be read and written; what is written takes effect at once, is kept on this device, and is told: g.on('setting', (name, value) => …). */
export function playerSettings(g: Game): PlayerSettings {
  const out = {} as PlayerSettings, all = (): string[] => Object.keys(out)
  const tell = (name: string, v: unknown) => g.emit('setting', name, v), own = (k: string, get: () => unknown, set: (v: any) => void) => Object.defineProperty(out, k, { enumerable: true, get, set })
  for (const [k, s] of Object.entries(OURS)) own(k, () => g.save[s.key] ?? s.first(g), (v) => {
    const was = s.first(g), kind = typeof was; if (typeof v !== kind || v !== v || s.words && !s.words.includes(v)) fail(`g.settings.${k} was set to ${JSON.stringify(v) ?? v}.`, s.words ? `Use one of: ${s.words.join(', ')}.` : s.range ? `It is a number from ${s.range[0]} to ${s.range[1]}.` : 'It is true or false.')
    g.save[s.key] = s.range ? Math.min(s.range[1], Math.max(s.range[0], v)) : v; s.then?.(g, v); tell(k, v)
  })
  for (const k of Object.keys(g.inputs?.settings ?? {}) as (keyof ControlSettings)[]) own(k, () => g.inputs.settings[k], (v) => { (g.inputs.settings as any)[k] = v; tell(k, v) })
  return new Proxy(out, { set: (o, k, v) => { if (!(k in o)) fail(`g.settings has no "${String(k)}".`, `It has: ${all().join(', ')}. Settings of your own: menu: { settings: [{ id: 'hum', label: 'Hum', toggle: true }] }, read with g.option('hum').`); (o as any)[k] = v; return true } })
}
