// Bodies differ: a character, a creature and a plain box walk, jump, swing and show feelings each in their own way, or not at all.
// These functions are all that minds and legs know about it. A body of your own works too: give it move(dir, run), and play() or strike() if it has them.
import type { Entity } from '../core/entity'
import { clamp, type Place } from '../core/math'

/** Made by g.creature: speed is its walk and run its run. For characters speed is the run and walkSpeed the walk. */
const beast = (e: any): boolean => typeof e.run === 'number' && typeof e.move === 'function'

/** Half its width, in metres. */
export const radiusOf = (e: any): number => e.radius ?? (beast(e) ? e.r : undefined) ?? e._legs?.r ?? e.data?.radius ?? 0.4
export const walkOf = (e: any): number | undefined => beast(e) ? e.speed : e.walkSpeed
export const runOf = (e: any): number | undefined => beast(e) ? e.run : e.speed
/** Changes how fast it runs; it never walks faster than about half of that. */
export function setRun(e: any, v: number) { if (beast(e)) { e.run = v; e.speed = Math.min(e.speed, v * 0.55) } else if ('speed' in e) { e.speed = v; if (e.walkSpeed) e.walkSpeed = Math.min(e.walkSpeed, v * 0.6) } }
/** Width, height, and what it can walk up. */
export function shapeOf(e: any): { r?: number; h?: number; step?: number; slope?: number } {
  const m = e?.mover?.s; if (m) return { r: m.radius, h: m.height, step: m.step, slope: m.slope }
  return e && beast(e) ? { r: e.r, h: e.height, step: Math.min(0.35, e.height * 0.3), slope: 0.87 } : { r: e?.radius ?? e?._legs?.r, h: e?.height ?? e?._legs?.h }
}
/** Metres above the ground at which it floats by itself, or 0. */
export const floats = (e: any): number => e.walker?.o?.hover ?? 0
/** Sets that height, for bodies that keep it by themselves. */
export function float(e: any, h: number): boolean { const o = e.walker?.o; if (!o || o.hover === undefined) return false; o.hover = h; return true }
/** How many times stronger than normal gravity pulls it on the way up and on the way down. */
export const heft = (e: any): [number, number] => e.mover ? [e.mover.heavy, e.mover.heavy * 1.26] : [1, 1]
export const jumpOf = (e: any): number | undefined => e.jumpHeight ?? e.walker?.o?.jump
/** Jumps to a height in metres. */
export function spring(e: any, h: number) { const o = e.walker?.o; if (e.jumpUp) e.jumpUp(h); else if (o?.jump !== undefined) { const was = o.jump; o.jump = h; e.jump(); o.jump = was } else e.jump?.() }
/** Bursts along a direction. False when the body has no such thing of its own. */
export function burst(e: any, x: number, z: number, speed: number, seconds: number): boolean { if (typeof e.dash !== 'function') return false; return beast(e) ? e.dash({ x, z }, { speed, seconds, rest: 0 }) === true : (e.dash({ dir: { x, z }, speed, seconds, drag: 12 }), true) }
/** Faces a place while walking another way, by itself. False when somebody has to turn it. */
export function facing(e: any, at: Place | undefined): boolean { if (!beast(e) || !('facing' in e)) return false; e.facing = at ?? null; return true }
/** Turns its head and eyes. Nothing looks ahead again. */
export function gaze(e: any, at?: Place) { if (beast(e)) e.lookAt?.(at ?? null); else if (typeof e.look === 'function' && 'watching' in e) e.look(at) }

/** Plays a move if the body knows it. Returns the seconds it takes, or 0. */
export function act(e: any, name: string, o: { seconds?: number; speed?: number; upper?: number; fade?: number } = {}): number {
  if (typeof e.play !== 'function') return 0
  if (beast(e)) {
    if (!e.moves?.includes(name)) return 0
    e.play(name, { upper: !!o.upper, ...(o.fade === undefined ? {} : { fade: o.fade }), ...(o.speed === undefined ? {} : { speed: o.speed }) }); if (o.seconds) e.g.after(o.seconds, () => { if (e.alive) e.stop(name) }); return o.seconds ?? 0.6
  }
  if (e.can && !e.can(name)) return 0
  e.play(name, o); return o.seconds ?? (e.timing ? e.timing(name).seconds / (o.speed ?? 1) : 0.6)
}
export interface Swing { move: string; lands: number; rest: number; damage: number; range: number; push: number; arc: number; more: Record<string, any>; later: (seconds: number, fn: () => void) => void; target: Entity }
/** Swings with the body's own strike() so that it lands after some seconds. Returns when it really will, or 0 when it cannot. */
export function swing(e: any, o: Swing): number {
  if (beast(e)) {
    // Creatures crouch and tremble first, then let go.
    const move = o.move === 'attack2' ? 'attack' : o.move, hit = Math.max(0.05, e.hitTime?.(move) ?? 0.2), speed = clamp(hit / o.lands, 1, 1.9), wait = Math.max(0, o.lands - hit / speed), { damage, at, recover, lunge, ...more } = o.more
    const go = () => { if (wait > 0.08) e.charge?.(0); e.strike({ power: damage ?? o.damage, range: o.range, push: o.push, arc: o.arc, speed, ...more, move }) }
    if (wait > 0.08) { e.charge?.(1); o.later(wait, go) } else go(); return wait + hit / speed
  }
  const t = e.timing?.(o.move) ?? { hit: 0.3 }, speed = clamp(t.hit / o.lands, 0.42, 1.9), lands = Math.max(0.12, t.hit / speed); e.target = o.target
  return e.strike({ damage: o.damage, range: o.range + radiusOf(o.target), push: o.push, arc: o.arc, lunge: 0.7, ...o.more, move: o.move, speed, at: lands, recover: lands + o.rest }) ? lands : 0
}
/** Keeps the gun up while it is on the alert: the arms aim, the legs go on walking. Pass in what it returned the last time. */
export function level(e: any, on: boolean, was?: any): any {
  if (!on) { if (was && !was.ending) e.anim.stop(was, 0.25); return undefined }
  const kind = e.gun?.o?.kind, A = e.anim?.actions; if (!A || !kind || kind === 'melee' || !e.can || (was && !was.ending) || A.some((a: any) => !a.ending)) return was
  const move = kind === 'pistol' || kind === 'revolver' ? 'aim' : 'rifle_aim'; return e.can(move) ? e.play(move, { upper: 1, loop: true, fade: 0.15 }).action : undefined
}
/** Characters that fly or swim show it, in place of falling. */
export function wings(e: any, water = false) { if (!e.opts || !e.clipOf || !e.can || e.opts.moves?.fall) return; const up = (water ? ['swim'] : ['fly', 'hover', 'glide']).find((m) => e.can(m)); if (up) { e.opts.moves = { ...e.opts.moves, jump: up, fall: up }; e.clipOf.clear() } }
/** Shuffles like the dead, unless the game gave it moves of its own. */
export function shamble(e: any) { if (e.opts && e.clipOf && !e.opts.moves) { e.opts.moves = { idle: 'zombie_idle', walk: 'zombie_walk', run: 'zombie_walk', sprint: 'zombie_run', attack: 'zombie_attack' }; e.clipOf.clear() } }
/** Sees stars for some seconds. */
export function daze(e: any, seconds: number) { if (typeof e.stun === 'function') e.stun(seconds); else if (beast(e)) e.emote?.('dizzy', seconds) }
/** Knock-back for whoever can cope with it. A plain thing without weight or legs would drift away for ever. */
export const knock = (t: any, push: number): number => t.body?.kind === 'dynamic' || t.mover || t.walker || t._legs || t._move ? push : 0
/** Low behind cover, or up again. */
export function crouch(e: any, on: boolean) { if ('crouching' in e) e.crouching = on }

const FACE: Record<string, [string, string]> = { calm: ['neutral', 'neutral'], suspicious: ['surprised', 'surprised'], alert: ['angry', 'scared'], lost: ['worried', 'worried'] }
/** Shows a mood by the way it stands or by its face, unless the game chose that itself. Returns what it set, to be passed in the next time. */
export function wear(e: any, mood: string, peaceful: boolean, last?: string): string | undefined {
  if (beast(e)) { const now = e._pose?.faceName ?? 'neutral', want = FACE[mood]?.[peaceful ? 1 : 0]; if (!want || !e.expression || (now !== 'neutral' && now !== last)) return last; e.expression(want); return want }
  if (typeof e.rest !== 'string' || !e.can || (e.rest !== 'idle' && e.rest !== last)) return last
  const want = mood === 'alert' && !peaceful ? 'idle_fight' : mood === 'suspicious' || mood === 'lost' ? 'idle_look' : 'idle'; return e.rest = want !== 'idle' && e.can(want) ? want : 'idle'
}
