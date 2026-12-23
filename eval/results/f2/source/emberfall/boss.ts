import { type Brain, type Game } from 'geco'
import { AT, COL, type State } from './data'
import { type Foes } from './foes'
import { mount, type Models } from './models'

export interface Pit { x: number, z: number, lit: boolean, light(on: boolean): void }

/** Vaelgrim: he kept the beacons, until he could not bear to watch them any more. */
export function guardian(g: Game, F: Foes, pits: Pit[], m: Models) {
  const s = g.state as State, [cx, cz] = AT.arena, hurt = F.lv.hurt
  const boss: any = g.character('knight_dark', { pos: [cx, cz + 9], rot: Math.PI, tall: 3.5, hp: Math.round(1000 * F.lv.hp), lasts: true, team: 'ash', tag: ['enemy', 'boss'], name: 'Vaelgrim, Warden of Ash', voice: { voice: 'onyx', as: 'giant', pace: 0.9 }, hold: { right: 'hammer_war' }, speed: 4, corpse: 30 } as any)
  mount(boss, /head$/i, F.faces[2].copy(), 0.26, 0.24, 2.7); for (const [b, y] of [[/upper_?arm.*l$|l.*upper_?arm|shoulder.*l$/i, 0.12], [/upper_?arm.*r$|r.*upper_?arm|shoulder.*r$/i, 0.12]] as [RegExp, number][]) mount(boss, b, m.pauldron.copy(), y, 0, 2.3); mount(boss, /spine_?0?3|spine2|chest|spine/i, m.breast.copy(), 0.12, 0.1, 2.2); { const w = boss.holding('right'); if (w) w.scale.multiplyScalar(1.7) } boss.immune = ['freeze', 'stun', 'slow']; boss.data.kind = 'boss'; boss.weight = 8
  const douse = () => { for (const p of pits) p.light(false); g.sfx('steam_hiss', { at: boss }); g.shockwave(boss.pos, { r: 16 }); g.fx('wind', boss.pos, { seconds: 2, scale: 3 }) }
  const inside = (x: number, z: number): [number, number] => { const d = Math.hypot(x - cx, z - cz), k = d > 19 ? 19 / d : 1; return [cx + (x - cx) * k, cz + (z - cz) * k] }

  async function meteors(b: Brain) {
    b.play('cast', { upper: 0 }); g.sfx('roar', { at: boss })
    for (let i = 0; i < 7; i++) {
      const t = b.target; if (!t) return; const at = i % 2 ? inside(t.pos.x + g.range(-6, 6), t.pos.z + g.range(-6, 6)) : inside(t.pos.x + (t.vel?.x ?? 0) * 0.6, t.pos.z + (t.vel?.z ?? 0) * 0.6)
      const y = g.groundAt(at[0], at[1]), m = b.mark({ at: [at[0], y, at[1]], size: 2.7, seconds: 1.15 })
      void (async () => { g.after(0.55, () => g.fx('fireball', [at[0], y + 9, at[1]], { dir: [0, -1, 0] as any, seconds: 0.5, scale: 1.5 })); await m; g.fx('explosion', [at[0], y + 0.4, at[1]], { scale: 1.1 }); g.decal('scorch', [at[0], y, at[1]], { size: 4, seconds: 10 }); b.hit(m, { damage: 22 * hurt, push: 7 }) })()
      await b.wait(0.42)
    }
    await b.wait(1.4)
  }
  async function cross(b: Brain) {   // lines of fire through the whole arena, turned towards you
    const t = b.target; if (!t) return; b.play('heavy', { upper: 0 }); const a0 = Math.atan2(t.pos.x - boss.pos.x, t.pos.z - boss.pos.z), marks = [0, 1, 2, 3].map((i) => b.mark({ shape: 'line', at: boss.pos.clone(), dir: [boss.pos.x + Math.sin(a0 + i * Math.PI / 2) * 5, boss.pos.y, boss.pos.z + Math.cos(a0 + i * Math.PI / 2) * 5] as any, size: [2.4, 18], seconds: 1.15 }))
    await marks[0]; g.fx('slam', boss.pos, { scale: 1.8 }); g.shake(0.6); g.hitstop(0.05)
    marks.forEach((m, i) => { b.hit(m, { damage: 24 * hurt, push: 8 }); for (let d = 2; d < 18; d += 3) { const p = inside(boss.pos.x + Math.sin(a0 + i * Math.PI / 2) * d, boss.pos.z + Math.cos(a0 + i * Math.PI / 2) * d); g.fx('explosion_small', [p[0], g.groundAt(p[0], p[1]) + 0.3, p[1]], { sfx: false, shake: 0 }) } }); g.sfx('explosion_big', { at: boss })
    await b.wait(1.5)
  }
  const cone = { kind: 'cone' as const, r: 6, arc: 2.3, windup: 0.85, damage: 20 * hurt, rest: 0.7 }, ring = { kind: 'ring' as const, r: 9, hole: 3.2, windup: 1.2, damage: 20 * hurt, rest: 1.1 }, charge = { kind: 'charge' as const, r: 15, w: 2.8, windup: 0.95, damage: 24 * hurt, rest: 1.2 }, leap = { kind: 'leap' as const, r: 4, windup: 1, damage: 24 * hurt, rest: 1.1 }
  let phase = 1
  g.brain(boss, 'boss', { damage: 16 * hurt, sight: 60, phases: [
    { below: 1, pattern: [cone, 'rest', charge, 'combo', 'rest', ring, cone, 'rest'] },
    { below: 0.68, pace: 1.1, pattern: [ring, 'combo', 'rest', leap, cone, 'rest', { kind: 'fan', count: 7, windup: 0.9, damage: 13 * hurt, shot: { color: COL.ember, speed: 12 } }, charge, 'rest'], enter: () => {
      phase = 2; douse(); F.shroud(boss); boss.data.bare = 0; boss.play('roar'); g.shake(0.6); g.hud.banner('The fires go out', 'Relight a brazier. Fight him in its light.'); void g.say(boss, 'No more light. No more watching.', { seconds: 3 })
      for (const x of [-9, 9]) { const f = F.spawn('husk', [cx + x, cz + 3], { tag: 'minion' }); g.fx('summon', f.pos) }
    } },
    { below: 0.34, pace: 1.25, pattern: [meteors, 'rest', charge, 'combo', cross, 'rest', leap, cone, 'rest'], enter: () => {
      phase = 3; douse(); F.shroud(boss); boss.data.bare = 0; boss.play('roar'); g.shake(0.9); g.flash('#ff6a20', 0.4, 0.4); g.sky.set({ time: 19.1, weather: 'ash', haze: 1 } as any, 3); g.fx('burn', [0, 1.6, 0], { on: boss, scale: 1.4, sfx: false }); g.hud.banner('The Warden burns', 'Fire strips his armour. Do not stand in the marks.'); void g.say(boss, 'Then burn. Burn with me!', { seconds: 3 })
    } },
  ] })
  boss.brain.on = false
  boss.update = () => {
    if (s.boss !== 'on') return; const d = Math.hypot(boss.pos.x - cx, boss.pos.z - cz); if (d > 19.5) { boss.pos.x = cx + (boss.pos.x - cx) * 19.5 / d; boss.pos.z = cz + (boss.pos.z - cz) * 19.5 / d }
    if (phase > 1 && !boss.data.shroud && boss.data.bare && g.time > boss.data.bare && boss.hp > 1) { F.shroud(boss); for (const p of pits) if (p.lit && Math.hypot(p.x - boss.pos.x, p.z - boss.pos.z) < 11) { p.light(false); g.fx('puff', [p.x, g.groundAt(p.x, p.z) + 1.4, p.z], { scale: 2 }) } }
  }
  return { boss, get phase() { return phase }, wake() { boss.brain.on = true } }
}
