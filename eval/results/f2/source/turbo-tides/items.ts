// What comes out of the boxes: the kit's ten with names of the sea, and two of our own.
import { THREE, type Game } from 'geco'
import type { Tide } from './tide'

const svg = (inside: string) => `<svg viewBox="0 0 64 64" width="100%" height="100%">${inside}</svg>`
const WAVE = svg('<path d="M4 52C6 26 22 10 40 12c14 2 20 14 14 24-4 7-14 7-16 0 6 1 9-4 6-8-7-6-18 2-18 14 0 6 3 10 8 10z" fill="#26c3ee" stroke="#0c4c78" stroke-width="3" stroke-linejoin="round"/><path d="M8 48c4-20 16-32 32-31 8 1 13 6 13 12" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><circle cx="55" cy="14" r="3" fill="#fff"/><circle cx="49" cy="7" r="2" fill="#fff"/>')
const PEARL = svg('<path d="M6 38c4 14 14 20 26 20s22-6 26-20c-8 4-44 4-52 0z" fill="#ff9ac0" stroke="#7a2350" stroke-width="3" stroke-linejoin="round"/><circle cx="32" cy="27" r="18" fill="#f4f0ff" stroke="#5a4a9a" stroke-width="3"/><path d="M38 14a14 14 0 1 0 0 26 11 11 0 0 1 0-26z" fill="#b9a8ff"/><circle cx="25" cy="21" r="4" fill="#fff"/>')

export function seaItems(g: Game, tide: () => Tide | undefined) {
  const straight = (race: any, r: any) => { const n = r.vehicle.near.i, L = race.track.line; for (let k = 0; k < 14; k += 3) if (Math.abs(L.bend[(n + k) % L.n]) > 1 / 50) return false; return true }
  return { add: {
    boost: { label: 'Fizz', text: 'Shake it, open it, hold on' }, triple: { label: 'Triple Fizz', text: 'Three bursts of speed' }, shot: { label: 'Skimmer', text: 'Skips straight ahead and bounces off walls' }, homing: { label: 'Torpedo', text: 'Finds the racer in front' },
    trap: { label: 'Ink', text: 'Leave a puddle behind you' }, shield: { label: 'Bubble', text: 'Pops instead of you, once' }, star: { label: 'Starfish', text: 'Fast, and nothing hurts you' }, lightning: { label: 'Squall', text: 'Lightning for everybody ahead' }, bomb: { label: 'Sea mine', text: 'Thrown over those ahead' }, swap: { label: 'Whirlpool', text: 'Change places with the one in front' },
    wave: { label: 'Big wave', text: 'Rolls down the road and sweeps all before it. Jump to get over', color: '#1a8fc4', art: WAVE, odds: [0, 0.9, 1.2] as [number, number, number], use: (race: any, me: any) => wave(g, race, me), when: (race: any, me: any) => me.place > 1 && race.racers.some((o: any) => { const d = race.gap(me, o); return o !== me && d > 6 && d < 55 }) && straight(race, me) },
    pearl: { label: 'Moon pearl', text: 'Turns the tide, now', color: '#6a4fd0', art: PEARL, odds: [0.8, 0.6, 0.4] as [number, number, number], use: (race: any, me: any) => {
      const t = tide(); if (!t || t.moving) return false; t.turn(); const at = me.vehicle.pos; g.fx('levelup', me.vehicle, { color: '#b9a8ff', scale: 1.3 }); g.sfx('magic', { at }); if (race.racers.some((r: any) => r.player?.local)) g.flash('#b9a8ff', 0.35, 0.4); g.emit('pearl', me); return true as any },
      when: (_: any, me: any) => { const t = tide(); return !!t && !t.moving && t.left > 6 && (me.place <= 2 ? t.to === 'low' : t.to === 'high') && me.heldFor > 5 && g.chance(0.004) } },
  } }
}

let shape: THREE.BufferGeometry | undefined
/** A breaking wave, 11 m wide, that rolls along the road. */
function wave(g: Game, race: any, me: any) {
  if (!shape) {
    const W = 28, H = 12, pos: number[] = [], col: number[] = [], idx: number[] = [], prof: [number, number][] = Array.from({ length: H + 1 }, (_, i) => { const f = i / H; if (f < 0.55) { const q = f / 0.55; return [-3.2 + 2.6 * q ** 0.8, 2.5 * q ** 1.7] } const a = (f - 0.55) / 0.45 * 2.5; return [-0.6 + Math.sin(a) * 0.95, 2.5 + 0.5 * Math.sin(a * 0.9) - (1 - Math.cos(a)) * 0.55] })
    const deep = new THREE.Color('#0f7fc0'), light = new THREE.Color('#5fe0f5'), foam = new THREE.Color('#ffffff'), c = new THREE.Color()
    for (let i = 0; i <= W; i++) { const u = i / W * 2 - 1, k = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 3)) * (0.92 + 0.08 * Math.sin(i * 1.7)); prof.forEach(([z, y], j) => { pos.push(u * 5.6, y * k, z * k - u * u * 1.4); const f = j / H; c.copy(deep).lerp(light, Math.min(1, f * 1.7)); if (f > 0.62) c.lerp(foam, Math.min(1, (f - 0.62) * 4 + 0.15 * Math.sin(i * 2.3))); if (f < 0.12) c.lerp(foam, 0.7); col.push(c.r, c.g, c.b) }) }
    for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { const a = i * (H + 1) + j, b = a + H + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
    shape = new THREE.BufferGeometry(); shape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); shape.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); shape.setIndex(idx); shape.computeVertexNormals()
  }
  const T = race.track, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, side: THREE.DoubleSide, emissive: '#0a4a70', emissiveIntensity: 0.4 }), mesh = new THREE.Mesh(shape, mat); mesh.castShadow = true; mesh.userData.noCollide = true
  const v = me.vehicle, e = g.add(mesh, { pos: v.pos.clone(), body: 'none', tag: 'wave' } as any); let s = v.near.t * T.length + 5, age = 0, drops = 0; const hit = new Set<any>([me]), speed = Math.max(40, v.speed + 13)
  g.sfx('splash', { at: v }); const roll = g.sfx('waterfall', { at: e, loop: true, range: 50 } as any); g.shake(0.25, v.pos); v.boost(0.5, 0.25)
  const stop = g.update((dt) => {
    if (!e.alive) return; age += dt; s += speed * dt; const a = T.along(s), size = Math.min(1, age * 3.5) * Math.min(1, (2.9 - age) * 2.5); if (age >= 2.9) { g.fx('splash', e.pos.clone(), { scale: 4 }); (roll as any)?.stop?.(0.3); e.remove(); mat.dispose(); if (typeof stop === 'function') (stop as any)(); return }
    e.pos.copy(a.pos); e.yaw = Math.atan2(a.dir.x, a.dir.z); mesh.scale.setScalar(Math.max(0.05, size)); if ((drops -= dt) < 0) { drops = 0.12; g.fx('splash', a.pos.clone().addScaledVector(a.right, g.range(-4, 4)), { scale: 1.5, sfx: false } as any) }
    for (const r of race.racers) { if (hit.has(r) || r.done || r.vehicle.near.cut >= 0) continue; let d = r.vehicle.near.t * T.length - (s % T.length); if (d > T.length / 2) d -= T.length; else if (d < -T.length / 2) d += T.length; if (Math.abs(d) > 2.2 || r.vehicle.pos.y > a.pos.y + 1.5) continue; hit.add(r); race.strike(r, { by: me, kind: 'wave', toss: 6 }) }
  })
}
