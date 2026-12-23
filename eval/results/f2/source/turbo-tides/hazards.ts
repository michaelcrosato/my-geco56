// What each place throws at you: crabs that cross the beach, rocks from the volcano, and the Kraken of the harbour.
import { THREE, type Game } from 'geco'

export interface Danger { tick(dt: number): void }
const yawOf = (d: { x: number; z: number }) => Math.atan2(d.x, d.z)
const hitsAt = (race: any, x: number, z: number, y: number, r: number, kind: string, toss: number) => { let n = 0; for (const q of race.racers) { const p = q.vehicle.pos; if (q.done || Math.abs(p.y - y) > 2.4 || Math.hypot(p.x - x, p.z - z) > r + q.vehicle.half.x * 0.7) continue; if (race.strike(q, { kind, toss })) n++ } return n }

/** Giant crabs that walk from edge to edge, claws up. */
export function crabs(g: Game, race: any, places: number[]): Danger {
  const T = race.track, all = places.map((t, i) => {
    const a = T.at(t), e = g.creature('crab', { pos: [a.pos.x, a.pos.y, a.pos.z], tall: 2.5, physics: 'none', color: i % 2 ? '#d8542a' : '#e2412f', seed: i + 3, name: 'Crab' } as any), h = { x: a.pos.x, z: a.pos.z, r: 1.7, s: t * T.length, side: 0 }; race.items.hazards.push(h)
    return { e, h, t, phase: i * 1.9, wide: a.width / 2 - 1.6, cool: 0 }
  })
  return { tick(dt) { for (const c of all) {
    c.cool -= dt; if (c.cool > 1.1) continue; c.phase += dt * 0.62; const side = Math.sin(c.phase) * c.wide, a = T.at(c.t, side), v = Math.cos(c.phase); c.h.side = side; c.h.x = a.pos.x; c.h.z = a.pos.z; c.e.pos.copy(a.pos); c.e.yaw = yawOf(a.dir) + Math.PI + v * 0.25
    if (c.cool <= 0 && hitsAt(race, a.pos.x, a.pos.z, a.pos.y, 1.5, 'crab', 5)) { c.cool = 1.8; void c.e.play('swipe'); g.sfx('hit_snap', { at: c.e } as any); g.fx('hit', [a.pos.x, a.pos.y + 1.2, a.pos.z], { scale: 1.6 }) }
  } } }
}

/** Glowing rocks: a mark on the road, then the rock, then a fire to steer round. */
export function rocks(g: Game, race: any): Danger {
  const T = race.track, mat = new THREE.MeshStandardMaterial({ color: '#2a1a16', emissive: '#ff5a10', emissiveIntensity: 1.6, roughness: 0.9 }), geo = new THREE.IcosahedronGeometry(1.15, 1); let wait = 6; g.onEnd(() => { geo.dispose(); mat.dispose() })
  const fall = async (t: number, side: number) => {
    const a = T.at(t, side), p: [number, number, number] = [a.pos.x, a.pos.y, a.pos.z], h = { x: p[0], z: p[2], r: 2.4, s: t * T.length, side }, drop = () => { const i = race.items.hazards.indexOf(h); if (i >= 0) race.items.hazards.splice(i, 1) }
    race.items.hazards.push(h); const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.position.set(p[0] + 34, p[1] + 58, p[2] + 20); g.scene.add(mesh); g.onEnd(() => mesh.removeFromParent()); const tail = g.fx('fireball', [0, 0, 0], { on: mesh, scale: 1.7, sfx: false } as any)
    g.telegraph({ shape: 'circle', at: p, size: 2.9, seconds: 1.5 }); g.sfx('whoosh', { at: p, pitch: 0.6, range: 90 }); void g.tween(mesh.position, { x: p[0], y: p[1] + 0.3, z: p[2] }, 1.5, { ease: 'in' }); void g.tween(mesh.rotation, { x: 7, z: 5 }, 1.5)
    await g.wait(1.5); tail?.stop?.(); mesh.removeFromParent(); g.fx('explosion', p, { scale: 1.15 }); g.shake(0.35, p); hitsAt(race, p[0], p[2], p[1], 2.9, 'rock', 6)
    h.r = 1.3; const fire = g.fx('bonfire', p, { scale: 1.1, sfx: false }); let t2 = 0; const burn = g.every(0.1, () => { t2 += 0.1; hitsAt(race, p[0], p[2], p[1], 0.85, 'fire', 3) }); await g.wait(2.6); fire?.stop?.(); (burn as any)?.stop?.(); (burn as any)?.cancel?.(); if (typeof burn === 'function') (burn as any)(); drop()
  }
  return { tick(dt) {
    if ((wait -= dt) > 0) return; const last = race.order[0]?.lap >= race.laps; wait = g.range(last ? 1.6 : 2.6, last ? 3 : 4.6); const people = race.racers.filter((r: any) => r.player && !r.done), aim: any = people.length && g.chance(0.6) ? g.pick(people) : race.order[g.int(0, race.order.length - 1)]; if (!aim || aim.done) return
    const t = (aim.vehicle.near.t + (g.range(52, 74)) / T.length) % 1; if (T.covered(t * T.length, 6)) return; void fall(t, g.range(-1, 1) * (T.widthAt(t) / 2 - 2.6))
  } }
}

/** It rises with the tide, looks at the leader, and lays an arm across the road. */
export function kraken(g: Game, race: any, tide: { k: number }, home: [number, number, number], from: number, to: number): Danger {
  const T = race.track, k: any = g.creature('octopus', { pos: home, tall: 17, physics: 'none', color: '#ff3fa4', material: 'slimy', name: 'Kraken' } as any); k.pos.set(home[0], home[1] - 19, home[2]); k.expression('furious'); let wait = 3, up = 0, busy = false, roared = false
  return { tick(dt) {
    const goal = tide.k > 0.5 ? 1 : 0; up += Math.sign(goal - up) * Math.min(Math.abs(goal - up), dt * 0.45); k.pos.y = home[1] - 19 * (1 - up * up * (3 - 2 * up)) + Math.sin(g.time * 1.3) * 0.3; k._ob.visible = up > 0.02
    if (up > 0.6 && !roared) { roared = true; g.sfx('roar', { at: k, pitch: 0.6, range: 160 }); g.fx('splash', [home[0], home[1] + 1, home[2]], { scale: 7 }); g.shake(0.3, k.pos); g.emit('kraken') } if (up < 0.1) roared = false
    let best: any, bd = 1e9; const len = T.length; for (const r of race.racers) { if (r.done) continue; const d = ((from - r.vehicle.near.t + 1) % 1) * len - (r.player ? 14 : 0); if (d < bd) { bd = d; best = r } }
    const near = race.racers.find((r: any) => r.player && r.vehicle.near.t > from - 0.08 && r.vehicle.near.t < to) ?? best; if (near) { const p = near.vehicle.pos; const want = Math.atan2(p.x - k.pos.x, p.z - k.pos.z), d = Math.atan2(Math.sin(want - k.yaw), Math.cos(want - k.yaw)); k.yaw += d * Math.min(1, dt * 1.5) }
    if ((wait -= dt) > 0 || busy || up < 0.95 || !best) return
    const t = from + g.range(0, 1) * (to - from), side = g.range(-1, 1) * (T.widthAt(t) / 2 - 2.4), a = T.at(t, side), p: [number, number, number] = [a.pos.x, a.pos.y, a.pos.z], h = { x: p[0], z: p[2], r: 3, s: t * len, side }
    wait = g.range(2.2, 3.6); busy = true; race.items.hazards.push(h); g.telegraph({ shape: 'circle', at: p, size: 3.2, seconds: 1.4, color: '#ff2fa8' }); void Promise.resolve(k.reach(p, { warn: 1.4, seconds: 1.1, damage: 0, size: 3, mark: false, tag: 'nobody' }))
    void (async () => { await g.wait(1.4); g.fx('slam', p, { scale: 1.3 }); g.shake(0.45, p); let left = 1.1; hitsAt(race, p[0], p[2], p[1], 3.1, 'kraken', 7); while (left > 0) { await g.wait(0.1); left -= 0.1; hitsAt(race, p[0], p[2], p[1], 1.9, 'kraken', 5) } const i = race.items.hazards.indexOf(h); if (i >= 0) race.items.hazards.splice(i, 1); busy = false })()
  } }
}
