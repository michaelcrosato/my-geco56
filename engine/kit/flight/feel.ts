// What fighting in the air looks and sounds like: muzzles, wakes, sparks on a shield, warnings in the ear.
import { Color, Vector3 } from 'three'
import type { Game } from '../../game'
import { clamp } from '../../core/math'
import type { Vehicle } from '../vehicle'

const _v = new Vector3(), told = new Map<string, number>()
/** Hangs effects and sounds on the events of a craft. */
export function feel(v: Vehicle) {
  const g = v.g as any, near = () => v.player?.local && !v.player.bot ? v.player : undefined, say = (n: string, o: any = {}) => g.sfx?.(n, { at: near() ? undefined : v, range: 420, ...o })
  v.on('fire', ({ arms, from, dir, shot, speed }: any) => {
    const k = arms.o.kind, p = near(), size = clamp(v.half.x * 0.28, 0.5, 2.2); if (k !== 'bomb') g.fx?.('muzzle', from, { dir, color: arms.o.color, scale: size * (k === 'cannon' ? 0.8 : 1.1) }); const now = g.clock.time, was = told.get(arms.o.sfx) ?? -9; if (now - was > (p ? 0.066 : 0.1) || now < was) { told.set(arms.o.sfx, now); say(arms.o.sfx, { volume: (p ? 0.42 : 0.5) * (k === 'cannon' ? 0.7 : 1), pitch: k === 'pulse' ? (p ? 1.1 : 0.85) : 1 }) } // a whole squadron does not need a sound per round
    if (k === 'beam') { const end = from.clone().addScaledVector(dir, arms.o.range); g.beam?.(from, g.ray(from, dir, { max: arms.o.range, ignore: v })?.point ?? end, { color: arms.o.color, width: 0.7, seconds: 0.35, power: 3 }) }
    if (shot && (k === 'missile' || k === 'rocket')) g.trail?.(shot, { color: '#cfd6e0', kind: 'smoke', width: 0.55, seconds: 0.9 }); if (p) { const c = p.camera; c.kick(k === 'pulse' ? 0.0012 : k === 'cannon' ? 0.0008 : 0.004); if (k !== 'cannon' && k !== 'pulse') c.shake(0.16); p.input.rumble(k === 'cannon' ? 0.15 : 0.25, 0.05) } void speed
  })
  v.on('shield', ({ point, amount }: any) => { const at = point ?? v.center; g.fx?.('hit_magic', at, { color: '#6fd0ff', scale: clamp(0.5 + amount * 0.05, 0.5, 2) * (near() ? 0.4 : 1) }); say('shield', { volume: 0.45 }); const p = near(); if (p) { p.camera.shake(0.12); p.input.rumble(0.25, 0.08) } })
  v.on('hurt', (i: any) => { const p = near(); if (p) { const k = clamp(i.amount / 25); p.camera.shake(0.18 + k * 0.5); p.input.rumble(0.35 + k * 0.6, 0.14); if (g.render.rigs.length < 2) g.flash?.('#ff3a22', 0.1 + k * 0.2, 0.25); say('hit_metal', { volume: 0.5 + k * 0.5 }) } })
  v.on('roll', () => { say('whoosh', { volume: 0.8, pitch: 1.2 }); near()?.input.rumble(0.3, 0.15) }); v.on('drift', () => say('whoosh', { volume: 0.5, pitch: 0.7 })); v.on('driftend', ({ seconds }: any) => { if (seconds > 0.4) near()?.camera.punch(7) })
  v.on('locked', () => { if (near()) g.sfx?.('beep', { volume: 0.7, pitch: 1.5 }) }); v.on('target', () => { if (near()) g.sfx?.('tick', { volume: 0.35 }) }); v.on('draw', () => { if (near()) g.sfx?.('switch', { volume: 0.5 }) }); v.on('dry', () => { if (near()) g.sfx?.('empty', { volume: 0.6 }) }); v.on('overheat', () => { if (near()) g.sfx?.('powerdown', { volume: 0.5 }) }); v.on('order', () => { if (v.team && v.team === g.player?.entity?.team) g.sfx?.('beep', { volume: 0.4, pitch: 0.9 }) })
}
const DEEP: Record<string, string> = {}
interface Wake { jets: any[]; tips: any[]; smoke?: any; beep: number }
/** Light behind engines, vapour from wing tips, smoke from the wounded, and the tone of a missile on one's tail. */
export class Wakes {
  private all = new Map<Vehicle, Wake>()
  constructor(readonly g: Game) {}
  frame(dt: number) {
    const g = this.g as any
    for (const v of this.g.vehicles) {
      if (!v.flies || !v._fx) continue; let w = this.all.get(v)
      if (!w) {
        const paint = v.look.accent ?? '#7fd0ff', jet = v.kind === 'ship', c = DEEP[paint] ??= '#' + new Color(paint).lerp(new Color('#8fd8ff'), 0.6).getHexString(), size = Math.max(0.3, v.rig.size.x * 0.05); w = { jets: [], tips: [], beep: 0 }; this.all.set(v, w); v.on('remove', () => { for (const t of [...w!.jets, ...w!.tips, w!.smoke]) t?.stop(); this.all.delete(v) })
        if (jet) for (const e of v.rig.exhausts.slice(0, v.big ? 4 : 2)) w.jets.push(g.trail(v, { at: [e.x, e.y, e.z - 0.4], color: v.arms.length && v.team === 'enemy' ? '#ff7a5a' : c, width: v.big ? size * 1.6 : size * 0.7, seconds: v.big ? 1.2 : v.player ? 0.13 : 0.4, power: 1.1 })); else if (v.kind === 'plane') for (const s of [1, -1]) w.tips.push(g.trail(v, { at: [s * v.half.x * 0.96, v.mid.y, -0.3], kind: 'wind', color: '#ffffff', width: 0.12, seconds: 0.55, power: 1 }))
      }
      const fast = v.vel.length() / v.tune.speed; for (const t of w.jets) { t.on = v.alive && fast > 0.25 && !v.sliding; t.power = v.boosting > 0 ? 2.6 : 1.1 } const hard = Math.abs(v.steer) > 0.55 || v.rolling > 0 || v.sliding > 0 || v.boosting > 0; for (const t of w.tips) t.on = v.alive && !v.grounded && hard
      const hurt = v.maxHp > 0 && v.hp < v.maxHp * 0.35 || !v.alive; if (hurt && !w.smoke) { w.smoke = g.trail(v, { at: [0, v.mid.y, -v.half.z * 0.4], kind: 'smoke', color: v.alive ? '#4a4a50' : '#2a2422', width: Math.max(0.5, v.half.y * 0.9), seconds: 1.3 }); if (!v.alive) g.fx?.('fire', v, { on: v, seconds: 4, sfx: false, scale: Math.max(1, v.half.y) }) } else if (!hurt && w.smoke) { w.smoke.stop(); w.smoke = undefined }
      if (v._hunted.length && v.player?.local && !v.player.bot) { let d = 999; for (const s of v._hunted) d = Math.min(d, _v.copy(s.pos).distanceTo(v.pos)); if ((w.beep -= dt) <= 0) { w.beep = clamp(d / 700, 0.07, 0.45); g.sfx?.('beep', { volume: 0.6, pitch: 1.9 }) } }
    }
  }
  clear() { this.all.clear() }
}
