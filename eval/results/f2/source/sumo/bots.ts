// How the computer fights: it looks where it steps, jumps what sweeps, eats, comes from the inside and pushes outwards.
import { THREE, type Game, type Player } from 'geco'
import type { Brawl, Fighter } from './brawl'
import { TAU } from './models'

const TURNS = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2, -2, 2.6, -2.6, Math.PI]
export function bot(g: Game, B: Brawl, p: Player, k: number) {
  p.think = (_p, dt) => {
    const f = B.of(p), I = B.island, i = p.input; if (!f || !f.c.alive || !I) return
    const c = f.c, x = c.pos.x, z = c.pos.z, v = c.vel, m = f.mind, speed = Math.hypot(v.x, v.z)
    const go = (dx: number, dz: number, o: { hold?: string[]; press?: string[] } = {}) => { const l = Math.hypot(dx, dz); i.set({ dir: l > 1e-3 ? { x: dx / l * Math.min(1, l * 3), z: dz / l * Math.min(1, l * 3) } : { x: 0, z: 0 }, hold: o.hold ?? [], press: o.press ?? [] }) }
    if (!B.running()) { go(0, 0); return }
    m.next = (m.next ?? g.range(0.1, 0.5)) - dt; m.rest = (m.rest ?? g.range(1, 3 - k)) - dt; m.jump = (m.jump ?? 0) - dt
    // Over the edge: steer back, and dash if it helps.
    if (!c.grounded && !I.safe(x, z, 0)) { const to = I.refuge(x, z); go(to[0] - x, to[1] - z, { press: v.y < 1 && c.pos.y < 0.5 && !m.dashed && g.chance(0.08 + 0.3 * k) ? (m.dashed = true, ['dash', 'jump']) : [] }); return } if (c.grounded) m.dashed = false
    // Walks towards something without stepping where nothing is.
    const steer = (dx: number, dz: number, o?: { hold?: string[]; press?: string[] }) => { const l = Math.hypot(dx, dz); if (l < 0.05) { go(0, 0, o); return true } dx /= l; dz /= l; const sx = v.x * 0.28, sz = v.z * 0.28; for (const t of TURNS) { const s = Math.sin(t), q = Math.cos(t), a = dx * q + dz * s, b = dz * q - dx * s; if (I.safe(x + a * 0.9 + sx, z + b * 0.9 + sz, 0.5) && I.safe(x + a * 1.7, z + b * 1.7, 0.4)) { go(a, b, t ? { ...o, press: (o?.press ?? []).filter((n) => n !== 'dash') } : o); return !t } } const to = I.refuge(x, z); go(to[0] - x, to[1] - z, o); return false }
    const jumpy = c.grounded && m.jump <= 0
    const late = I.sweep?.(x, z) ?? 99; if (late < 0.24 && jumpy) { m.jump = 0.5; if (g.chance(0.35 + 0.6 * k)) { go(i.dir.x, i.dir.z, { press: ['jump'] }); return } }
    // Ground that is going, or a spout about to blow.
    if (!I.safe(x, z, 1.4 - 0.5 * (1 - k)) || I.hot?.(x, z)) { const to = I.hot?.(x, z) ? [x * 4 + 0.1, z * 4] : I.refuge(x, z), dx = to[0] - x, dz = to[1] - z; const gap = Math.hypot(dx, dz) > 1.6 && !I.safe(x + dx * 0.4, z + dz * 0.4, 0.2); go(dx, dz, { press: gap && jumpy ? (m.jump = 0.6, ['jump']) : [] }); return }
    const P = B.potato, foes = B.list.filter((o) => o !== f && o.c.alive && !B.friends(f, o)); if (!foes.length) { steer(-x, -z); return }
    if (P && P.by !== f && P.t < 3.5 && Math.hypot(P.by.c.pos.x - x, P.by.c.pos.z - z) < 4.5 && k > 0.2) { steer(x - P.by.c.pos.x - x * 0.35, z - P.by.c.pos.z - z * 0.35); return }
    // People are not ganged up on, and are left alone for a moment at first.
    const manners = (o: Fighter) => { if (!o.p || o.p.bot || k > 0.8) return 0; const at = B.list.filter((q) => q !== f && q.c.alive && q.p?.bot && q.mind.foe === o).length; return (at ? 3 + 6 * B.mercy : 0) + (o.age < 6 + 7 * B.mercy ? 7 : 2 * B.mercy) }
    if (m.next <= 0 || !m.foe?.c.alive) {
      m.next = 0.7 + (1 - k) * 0.9 + g.range(0, 0.4); m.foe = foes.map((o) => [o.c.dist(c) - Math.hypot(o.c.pos.x, o.c.pos.z) * 0.45 * k + g.range(0, 2.4) + (o.frozen > 0 ? -3 : 0) + manners(o), o] as const).sort((a, b) => a[0] - b[0])[0][1]; m.want = g.range(0.25, 0.5 + 0.55 * k) * (m.foe.p && !m.foe.p.bot ? 1 - 0.35 * B.mercy : 1); m.side = g.chance(0.5) ? 1 : -1
      const food = B.drops.filter((d) => d.t > 0.3 && I.safe(d.at[0], d.at[1], 1.4) && !(d.id === 'potato' && k > 0.4) && !(f.item && d.id !== 'dumpling' && d.id !== 'potato') && !(d.id === 'dumpling' && f.belly >= 3)).sort((a, b) => a.e.dist(c) - b.e.dist(c))[0]; m.food = food && food.e.dist(c) < 4 + 4 * k && g.chance(0.45 + 0.45 * k) ? food : undefined
    }
    if (P?.by === f) { const o = foes.slice().sort((a, b) => a.c.dist(c) - b.c.dist(c))[0].c; steer(o.pos.x - x, o.pos.z - z, { press: o.dist(c) < 4 && m.rest <= 0 ? (m.rest = 0.8, ['dash']) : [] }); return }
    if (m.food?.e.alive && f.wind <= 0) { steer(m.food.at[0] - x, m.food.at[1] - z); return }
    const T: Fighter = m.foe, tx = T.c.pos.x, tz = T.c.pos.z, dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 1, near = f.c.radius + T.c.radius, tr = Math.hypot(tx, tz), r = Math.hypot(x, z)
    // Somebody winds up right in front: out of the way, or into the air.
    if (T.wind > 0.35 && d < near + 1.7 && m.rest <= 0 && T.c.forward.x * -dx + T.c.forward.z * -dz > 0.4 * d && g.chance(0.06 * k)) { m.rest = 1.2; steer(-dz * m.side, dx * m.side, { press: ['dash'] }); return }
    const long = f.item?.id === 'fan', reach = near + (long ? 4 : 0.95), out = !I.safe(tx + dx / d * 3.4, tz + dz / d * 3.4, 0.4)
    if (f.wind > 0 || d < reach + 1.5 && f.cool <= 0 && c.grounded && m.rest <= 0.4) {
      const k1 = B.power(f), ready = k1 >= (out ? Math.min(m.want, 0.45) : m.want) || f.item?.id === 'chili'; if (ready && d < reach && T.c.pos.y < 1.2) { go(dx, dz); m.rest = 0.55 + (1 - k) * 0.9; return }
      if (f.wind > 1.1 + k && d < reach + 0.5) { go(dx, dz); m.rest = 0.8; return } steer(dx, dz, { hold: ['bump'] }); return
    }
    // Now and then a belly comes down from above.
    if (d < 2.6 && d > near && jumpy && g.chance(0.006 + 0.01 * k)) { m.jump = 1; m.drop = 0.34; go(dx, dz, { press: ['jump'] }); return } if (m.drop > 0 && !c.grounded) { m.drop -= dt; go(dx, dz, { hold: ['jump'], press: m.drop <= 0 && d < 2.4 && I.safe(x, z, 0.3) ? ['bump'] : [] }); return }
    // Comes round on the inside, so that the push goes outwards.
    let gx = tx, gz = tz; if (tr > 2.2 && r > tr - 0.4 && k > 0.3) { gx = tx * 0.55 + -tz / tr * m.side * 1.4; gz = tz * 0.55 + tx / tr * m.side * 1.4 } const crowd = r > 5.6 && k > 0.35 && speed > 3
    const dash = d > reach + 0.8 && d < 5.2 && m.rest <= 0 && !crowd && c.grounded && I.safe(tx + dx / d * 2.2, tz + dz / d * 2.2, 0.4) && g.chance(0.02 + 0.03 * k); if (dash) m.rest = 1.2 + (1 - k)
    steer(gx - x, gz - z, { press: dash ? ['dash'] : [] })
  }
}
export { THREE, TAU }
