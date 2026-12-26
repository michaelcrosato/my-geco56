// A tower that somebody has put out of action: under ice, in a web, asleep, grown over, on fire. A few presses free it, or time does.
import { Object3D } from 'three'
import type { Game } from '../game'
import type { Built } from './builder'
import type { Effect } from '../fx/effects'
import type { Maker, Sculpture } from '../render/sculpt'
import type { RecipeOptions } from '../audio/dsp'
import { check, fail, guard, pickNamed } from '../core/errors'
import { num, t } from '../ui/lines'

export type HoldLook = 'ice' | 'web' | 'vines' | 'sleep' | 'fire' | 'none'
export interface TowerHoldOptions {
  /** Seconds until it is over by itself. Default 12. */ seconds?: number
  /** Presses that free it. Default 3; 0: nothing but time does. */ taps?: number
  /** Runs with every press, with how many are still needed. */ press?: (left: number) => void
  /** Runs when it is over; freed is true if somebody has freed it. */ end?: (freed: boolean) => void
}
interface Look { /** Said when it is free. */ said: string; tint: string; make?: (m: Maker) => void; fx?: string; /** What flies about with every press, and when it breaks. */ bits: string; knock: RecipeOptions; breaks: string; clear?: number }
const LOOKS: Record<Exclude<HoldLook, 'none'>, Look> = {
  ice: { said: t`Thawed!` /* a tower that was under ice works again */, tint: '#bff0ff', bits: 'hit_spark', breaks: 'debris', clear: 0.62, knock: { body: 'glass', freq: 1300, seconds: 0.2, hit: 0.001 }, make: (m) => { m.paint('#c8f0ff', 'gloss'); m.around(7, 0.5, (i) => m.lathe([[0.02, 0], [0.34, 0.06], [0.3, 1 + (i % 3) * 0.25], [0, 1.5 + (i % 3) * 0.3]], 5).facets().turn(0.12).at(0, 0)); m.lathe([[0.3, 0.2], [0.55, 0.8], [0.4, 1.7], [0, 2.3]], 6).facets(); m.paint('#ffffff'); m.around(9, 0.78, (i) => m.rock(0.3 + (i % 3) * 0.08, 0.24).at(0, 0.08)) } },
  web: { said: t`Free again!` /* a tower that was caught in a web works again */, tint: '#f2f2ff', bits: 'feathers', breaks: 'puff', knock: { wave: 'string', freq: 330, seconds: 0.2, ring: 0.3 }, make: (m) => { m.paint('#f4f6ff'); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); m.tube([[x * 1.05, 0.02, z * 1.05], [x * 0.66, 0.9, z * 0.66], [x * 0.52, 1.5, z * 0.52], [0, 1.95, 0]], 0.022, 5) } for (const [y, r] of [[0.35, 0.92], [0.75, 0.75], [1.15, 0.62], [1.55, 0.5]]) m.ring(r, 0.018).at(0, y); m.around(4, 0.62, (i) => m.ball(0.12, 8).scale(1, 1.3, 1).at(0, 0.5 + (i % 2) * 0.6)) } },
  vines: { said: t`Free again!`, tint: '#a8e070', bits: 'leaves', breaks: 'leaves', knock: { body: 'wood', freq: 420, seconds: 0.12, hit: 0.002 }, make: (m) => { m.paint('#4f8a34'); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, at = (k: number, r: number, y: number): [number, number, number] => [Math.cos(a + k) * r, y, Math.sin(a + k) * r]; m.tube([at(0, 1, 0), at(0.5, 0.72, 0.45), at(1.1, 0.64, 0.95), at(1.8, 0.62, 1.45), at(2.4, 0.4, 1.9)], (k) => 0.085 * (1.1 - k * 0.8), 6) } m.paint('#7cc048'); for (let i = 0; i < 22; i++) { const a = i * 2.4, y = 0.15 + i * 0.08; m.ball(0.13, 7).scale(1, 0.35, 0.6).turn(0.5, a).at(Math.cos(a) * (0.86 - y * 0.16), y, Math.sin(a) * (0.86 - y * 0.16)) } m.paint('#e85a8a'); m.around(4, 0.72, (i) => m.ball(0.09, 8).at(0, 0.5 + i * 0.32)) } },
  sleep: { said: t`Awake!` /* a tower that slept works again */, tint: '#e0c8ff', fx: 'sleep', bits: 'puff', breaks: 'stars', knock: { body: 'bell', freq: 700, seconds: 0.25, ring: 0.2 } },
  fire: { said: t`Put out!` /* a tower that burned works again */, tint: '#ffd0a0', fx: 'fire', bits: 'steam', breaks: 'steam', knock: { wave: 'noise', seconds: 0.3, filter: 'high', cutoff: 3000, cutoffTo: 900 } },
}
interface Hold { how: HoldLook; left: number; until: number; o: TowerHoldOptions; look?: Look; body?: Object3D; fx?: Effect; hit: number; sign?: { remove(): void } }
const now = new WeakMap<Built, Hold>(), shells = new WeakMap<Game, Map<string, Sculpture>>()
/** @internal Says it when there is no such way. */
export const known = (how: HoldLook, where: string) => { if (how !== 'none') pickNamed(LOOKS, how, 'way to hold a tower', where) }
/** What holds a tower just now, or ''. */
export const heldBy = (b: Built): HoldLook | '' => now.get(b)?.how ?? ''

export function hold(b: Built, how: HoldLook = 'ice', o: TowerHoldOptions = {}): boolean {
  check(o, 'TowerHoldOptions', 'building.hold'); known(how, 'building.hold'); if (o.seconds !== undefined && !(o.seconds > 0)) fail(`building.hold('${how}'): seconds is ${o.seconds}.`, 'Give a time above 0, or end it with building.free().')
  const g = b.g, was = now.get(b); if (!b.alive || was) return false; const look = how === 'none' ? undefined : LOOKS[how], h: Hold = { how, left: o.taps ?? 3, until: g.time + (o.seconds ?? 12), o, look, hit: 0 }; now.set(b, h); b.pause('hold', true)
  if (look) {
    const tall = b.tallNow; if (look.make) { let kept = shells.get(g); if (!kept) { shells.set(g, kept = new Map()); g.onEnd(() => { shells.delete(g) }) } let s = kept.get(how); if (!s) kept.set(how, s = g.model(look.make, { shape: 'none', shade: 0.4 })); const body = h.body = s.copy(); body.position.copy(b.pos); body.scale.set(1, tall / 1.55, 1); body.traverse((x: any) => { if (!x.isMesh) return; x.userData.noCollide = true; if (look.clear) { x.material = x.material.clone(); x.material.transparent = true; x.material.opacity = look.clear; x.castShadow = false } }); g.scene.add(body) }
    if (look.fx) h.fx = g.fx(look.fx, [b.pos.x, b.pos.y + tall * 0.8, b.pos.z], { scale: how === 'fire' ? 0.8 : 1, sfx: false }); g.fx(how === 'ice' ? 'frost' : 'puff', [b.pos.x, b.pos.y + tall * 0.5, b.pos.z], { scale: 1, color: look.tint, sfx: false }); g.sfx(look.knock, { at: b, volume: 0.8, pitch: 0.7 }); if (h.left > 0 && !g.demo) h.sign = g.hud.marker(b, { icon: g.ui.touch ? 'touch' : 'hand', color: look.tint })
  }
  let stop: (() => void) | undefined; const step = g.update(() => { if (!b.alive || g.time >= h.until) { stop?.(); free(b, false) } }), draw = g.frame((dt) => { h.hit = Math.max(0, h.hit - dt * 5); const q = h.body; if (!q) return; q.scale.x = q.scale.z = 1 + h.hit * 0.09; q.position.x = b.pos.x + Math.sin(g.time * 60) * h.hit * 0.05 }); stop = () => { step(); draw() }; ends.set(h, stop); g.emit('held', b, how); return true
}
const ends = new WeakMap<Hold, () => void>()
/** Lets go of a tower. freed: somebody did it. */
export function free(b: Built, freed = true): boolean {
  const h = now.get(b), g = b.g; if (!h) return false; now.delete(b); ends.get(h)?.(); h.body?.removeFromParent(); h.fx?.stop(); h.sign?.remove(); b.pause('hold', false); const { look } = h
  if (look && b.alive) { const at: [number, number, number] = [b.pos.x, b.pos.y + b.tallNow * 0.6, b.pos.z]; g.fx(look.breaks, at, { color: look.tint, scale: 0.9, seconds: 0.5, sfx: false }); g.sfx(h.how === 'ice' ? 'break_glass' : 'whoosh', { at: b, volume: 0.6 }); if (freed) g.hud.popup([b.pos.x, b.pos.y + b.tallNow + 0.7, b.pos.z], look.said, { color: look.tint, crit: true }) }
  if (h.o.end) guard('building.hold end', () => h.o.end!(freed)); g.emit('freed', b, freed); return true
}
/** Somebody presses on it. */
export function press(b: Built): boolean {
  const h = now.get(b), g = b.g; if (!h || h.o.taps === 0) return !!h; h.left--; h.hit = 1; const { look } = h, at: [number, number, number] = [b.pos.x, b.pos.y + b.tallNow * 0.7, b.pos.z]; g.camera.shake(0.05); if (h.o.press) guard('building.hold press', () => h.o.press!(h.left))
  if (look) { g.fx(look.bits, at, { scale: 0.8, color: look.tint, seconds: 0.4, sfx: false }); g.sfx(look.knock, { at: b, volume: 0.8, pitch: 1 + 0.18 * ((h.o.taps ?? 3) - h.left) }) } if (h.left <= 0) free(b, true); else if (look) g.hud.popup([b.pos.x, b.pos.y + b.tallNow + 0.5, b.pos.z], num(h.left), { size: 1.1, color: look.tint }); return true
}
