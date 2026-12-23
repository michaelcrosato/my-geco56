// Five islands, each with one trick that grows while the round goes on.
import { THREE, type Entity, type Game } from 'geco'
import type { Brawl, Fighter } from './brawl'
import { TAU, polar, wedge, type Models } from './models'

type P2 = [number, number]
export interface Live {
  id: string; spots: P2[]; r: number
  /** Things on it have to follow the ground. */ moves?: boolean
  step(dt: number, t: number): void
  /** What the camera keeps in view besides the wrestlers. */ look?: P2
  /** Is there floor, and will it still be there in so many seconds? -1: does it exist at all. */ safe(x: number, z: number, soon?: number): boolean
  drift?(x: number, z: number, out: THREE.Vector3, f: Fighter): void
  ice?(x: number, z: number): boolean
  stomp?(x: number, z: number, r: number, weight: number): void
  /** Sudden death. */ late(): void
  /** Seconds until something low sweeps over this place: time to jump. */ sweep?(x: number, z: number): number
  /** Is this a bad place to be for the next second? */ hot?(x: number, z: number): boolean
  random(): P2 | undefined; refuge(x: number, z: number): P2; end(): void
}
export interface Isle { id: string; name: string; line: string; tip: string; sky: any; music: { style: string; seed: number; tempo?: number; key?: string }; build(g: Game, M: Models, B: Brawl): Live }

const FOUR = (r: number): P2[] => [0.625, 0.375, 0.875, 0.125].map((k) => polar(r, k * TAU)), HIDDEN = () => new THREE.MeshBasicMaterial({ visible: false })
interface Tile { e: Entity; x: number; z: number; state: 0 | 1 | 2; t: number; v: number; ring: number; hp: number; look: number; snow?: boolean; spin: P2; yaw: number }

/** Shared by every island: solid pieces that warn, shake and fall. */
function ground(g: Game, M: Models) {
  const all: Entity[] = [], tiles: Tile[] = [], mats = HIDDEN()
  const own = <T extends Entity>(e: T) => { all.push(e); return e }
  const solid = (l: P2[], at: P2, look: THREE.Object3D | undefined, deep = 1) => { const m = new THREE.Mesh(M.solid(l, deep), mats); m.castShadow = false; if (look) { look.traverse((o) => { o.userData.noCollide = true }); look.userData.noCollide = true; m.add(look) } return own(g.add(m, { pos: [at[0], 0, at[1]], body: 'kinematic', shape: 'hull', friction: 0 }) as Entity) }
  const show = (o: THREE.Object3D, pos: [number, number, number] = [0, 0, 0]) => own(g.add(o, { pos, body: 'none' }) as Entity)
  const tile = (l: P2[], at: P2, look: THREE.Object3D, ring: number, o: Partial<Tile> = {}) => { const t: Tile = { e: solid(l, at, look), x: at[0], z: at[1], state: 0, t: 0, v: 0, ring, hp: 1, look: 0, spin: [g.range(-0.5, 0.5), g.range(-0.5, 0.5)], yaw: 0, ...o }; tiles.push(t); return t }
  const warn = (t: Tile, seconds = 1.6) => { if (t.state) return; t.state = 1; t.t = seconds; g.sfx('impact_stone', { at: t.e, pitch: 0.7, volume: 0.7 }); g.fx('crack', [t.x, 0.05, t.z], { scale: 1.1, sfx: false, shake: false }) }
  const step = (dt: number) => { for (const t of tiles) { if (t.state === 1) { t.t -= dt; t.e.pos.y = -0.05 * Math.abs(Math.sin(t.t * 34)); const k = 0.35 + 0.3 * Math.sin(t.t * 16); t.e.tint('#ff4a2a', k); if (t.t <= 0) { t.state = 2; t.v = 0.5; g.sfx('break_stone', { at: t.e, volume: 0.8 }); g.fx('dust', [t.x, -0.2, t.z], { scale: 2, sfx: false }) } } else if (t.state === 2 && t.e.alive) { t.v += 17 * dt; t.e.pos.y -= t.v * dt; const k = -t.e.pos.y * 0.05; t.e.setRot([t.spin[0] * k, t.yaw, t.spin[1] * k]); if (t.e.pos.y < -34) t.e.remove() } } }
  const end = () => { for (const e of all) e.remove() }
  return { all, tiles, own, solid, show, tile, warn, step, end }
}
/** A safe place near by, found by looking round in circles. */
const refuge = (safe: Live['safe']) => (x: number, z: number): P2 => { for (const r of [0, 1.5, 3, 4.5, 6, 8, 10]) for (let i = 0; i < (r ? 12 : 1); i++) { const a = Math.atan2(-x, -z) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 12, q: P2 = [x + Math.sin(a) * r, z + Math.cos(a) * r]; if (safe(q[0], q[1], 1.6) && safe(q[0] - Math.sign(q[0]) * -0.7, q[1] - Math.sign(q[1]) * -0.7, 1)) return q } return [0, 0] }
const somewhere = (g: Game, safe: Live['safe'], r: number, hot?: Live['hot']) => (): P2 | undefined => { for (let i = 0; i < 30; i++) { const q = polar(r * Math.sqrt(g.range(0.02, 1)), g.range(0, TAU)); if (safe(q[0], q[1], 3) && !hot?.(q[0], q[1])) return q } }

/** Leans towards the weight on it. What slides goes the same way. */
class Lean {
  x = 0; z = 0; private q = new THREE.Quaternion(); private n = new THREE.Vector3()
  constructor(readonly B: Brawl, public most: number, readonly r: number) {}
  step(dt: number, addX = 0, addZ = 0) { let x = 0, z = 0; for (const f of this.B.list) if (f.c.alive && f.c.pos.y > -2) { const w = this.B.weight(f); x += f.c.pos.x * w; z += f.c.pos.z * w } const k = this.most / (this.r * 2.2); let tx = x * k + addX, tz = z * k + addZ; const l = Math.hypot(tx, tz), top = this.most + Math.hypot(addX, addZ); if (l > top) { tx *= top / l; tz *= top / l } const s = Math.min(1, 1.7 * dt); this.x += (tx - this.x) * s; this.z += (tz - this.z) * s }
  put(e: Entity) { this.n.set(this.x, 1, this.z).normalize(); this.q.setFromUnitVectors(UP, this.n); e.quat.copy(this.q) }
}
const UP = new THREE.Vector3(0, 1, 0)

// ---------------------------------------------------------------- 1. A ring of clay that crumbles from the outside
const meadow: Isle = {
  id: 'meadow', name: 'Mochi Meadow', line: 'The edge crumbles', tip: 'Red ground is about to fall.', music: { style: 'eastern', seed: 3, tempo: 126 }, sky: { time: 'afternoon', weather: 'fair', haze: 0.25, motes: 'petals', moteAmount: 1.4 },
  build(g, M) {
    const G = ground(g, M), R = [3.7, 5.9, 8.2], N = [0, 8, 12]
    const mid = M.ring48(R[0]); G.solid(mid, [0, 0], M.tile('m0', mid, '#e9c48b', '#d3a366', '#9c7350', { seed: 1 }).copy(), 1); G.show(M.rope().copy())
    for (const k of [1, 2]) for (let i = 0; i < N[k]; i++) { const w = wedge(R[k - 1], R[k], i * TAU / N[k], (i + 1) * TAU / N[k]), look = M.tile(`m${k}_${i}`, w.outline, i % 2 ? '#8ed65c' : '#7cc94f', '#5fa83e', '#a87b54', { grass: true, seed: i + k * 20 }).copy(); G.tile(w.outline, w.at, look, k) }
    const find = (x: number, z: number) => { const r = Math.hypot(x, z); if (r < R[0]) return 0; const k = r < R[1] ? 1 : r < R[2] ? 2 : 3; if (k > 2) return null; const a = (Math.atan2(x, z) + TAU) % TAU; return G.tiles[(k === 2 ? N[1] : 0) + Math.floor(a / TAU * N[k]) % N[k]] }
    const safe = (x: number, z: number, soon = 0.8) => { const t = find(x, z); return t === 0 || !!t && (t.state === 0 || t.state === 1 && t.t > soon) }
    let next = 9, gap = 4.2
    const crumble = () => { const l = G.tiles.filter((t) => t.state === 0), outer = l.filter((t) => t.ring === 2), from = outer.length ? outer : l; if (from.length) { const a = g.pick(from); G.warn(a, 1.8); if (outer.length > 3) { const b = from.filter((t) => t !== a && Math.hypot(t.x - a.x, t.z - a.z) > 6); if (b.length && g.chance(0.6)) G.warn(g.pick(b), 2.1) } } }
    return { id: 'meadow', r: R[2], spots: FOUR(5.2), safe, refuge: refuge(safe), random: somewhere(g, safe, 7.4), end: G.end, late: () => { gap = 0.9; next = 0 }, step(dt) { G.step(dt); if ((next -= dt) <= 0) { next = gap; gap = Math.max(0.9, gap * 0.9); crumble() } } }
  },
}

// ---------------------------------------------------------------- 2. A drum that leans, and is played
const drum: Isle = {
  id: 'drum', name: 'Thunder Drum', line: 'It leans to the heavy side', tip: 'Jump over the *boom*.', music: { style: 'tribal', seed: 5, tempo: 132 }, sky: { time: 'golden', weather: 'fair', haze: 0.25, motes: 'embers', moteAmount: 0.5 },
  build(g, M, B) {
    const G = ground(g, M), R = 8.1, lean = new Lean(B, 0.1, R), top = G.solid(M.ring48(R), [0, 0], M.drum().copy(), 0.8), crest = M.crest().copy(); crest.traverse((o) => { o.userData.noCollide = true }); top.object.add(crest)
    const glow = () => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 6, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a1f').multiplyScalar(1.7), transparent: true, opacity: 0.95 })); m.visible = false; m.castShadow = false; top.object.add(m); return m }
    const L = 8.2, sticks = [0, 1].map(() => { const w = new THREE.Group(), c = M.stick().copy(); c.position.x = -L; w.add(c); return G.show(w, [0, 30, 0]) }), mark = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff5a2a', transparent: true, opacity: 0.5, depthWrite: false })); mark.visible = false; mark.position.y = 0.05; top.object.add(mark)
    interface Boom { x: number; z: number; r: number; hit: Set<Fighter>; m: THREE.Mesh } const booms: Boom[] = []
    let next = 4.5, gap = 4.4, side = 0, hits: { at: P2; a: number; t: number; s: number }[] = []
    const safe = (x: number, z: number) => Math.hypot(x, z) < R - 0.15
    const call = () => { const a = (side ? 1 : -1) * g.range(1, 1.9), at = polar(g.range(2.4, 4.4), a); hits.push({ at, a, t: 1.15, s: side }); side = 1 - side }
    return { id: 'drum', r: R, moves: true, spots: FOUR(4.6), safe, refuge: refuge(safe), random: somewhere(g, safe, 6.4), end: G.end, late: () => { gap = 1.7; lean.most = 0.24; next = 0.5 },
      drift(x, z, out) { out.x += lean.x * 9; out.z += lean.z * 9 }, hot: (x, z) => hits.some((h) => Math.hypot(h.at[0] - x, h.at[1] - z) < 2),
      sweep: (x, z) => { let s = 9; for (const b of booms) { const d = Math.hypot(x - b.x, z - b.z) - b.r; if (d > -0.3) s = Math.min(s, d / 8.5) } return s },
      step(dt, t) {
        lean.most = Math.max(lean.most, Math.min(0.19, 0.1 + t * 0.003)); lean.step(dt); lean.put(top); if ((next -= dt) <= 0) { next = gap; gap = Math.max(2.3, gap * 0.93); call(); if (t > 22 && g.chance(0.45)) g.after(0.55, call) }
        mark.visible = false; for (const s of [0, 1]) { const h = hits.find((q) => q.s === s), e = sticks[s]; if (!h) { e.pos.y += (24 - e.pos.y) * Math.min(1, dt * 1.6); continue } h.t -= dt; const out = polar(Math.hypot(...h.at) + L, h.a), k = Math.max(0, h.t), up = h.t > 0.13 ? 0.62 * Math.min(1, (1.15 - h.t) * 3) + 0.25 : 0.85 * k / 0.13; e.pos.set(out[0], 0.6 + 0.4 * Math.min(1, k * 3), out[1]); e.setRot([0, Math.atan2(-h.at[1], h.at[0]), -up]); mark.visible = true; mark.position.set(h.at[0], 0.05, h.at[1]); mark.scale.setScalar(1.5 * (1 - k * 0.7))
          if (h.t <= 0) { hits = hits.filter((q) => q !== h); booms.push({ x: h.at[0], z: h.at[1], r: 0.4, hit: new Set(), m: glow() }); g.sfx('cinematic_drum_massive', { volume: 0.7, pitch: 1.1 }); g.fx('flop', [h.at[0], 0.1, h.at[1]], { scale: 1.3, sfx: false }); g.shake(0.35); B.blast(h.at[0], h.at[1], 1.3, 12, 6) } }
        for (const b of [...booms]) { b.r += 8.5 * dt; b.m.visible = true; b.m.position.set(b.x, 0.12, b.z); b.m.scale.set(b.r, 2 + Math.min(3, b.r), b.r); (b.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - b.r / 15)
          for (const f of B.list) { if (b.hit.has(f) || !f.c.alive) continue; const dx = f.c.pos.x - b.x, dz = f.c.pos.z - b.z, d = Math.hypot(dx, dz); if (Math.abs(d - b.r) > 0.35) continue; b.hit.add(f); if (!f.c.grounded) continue; const k = 1 / B.weight(f), l = d || 1; f.flop = false; g.blow(f.c, { power: 0.4, dir: { x: dx / l, z: dz / l }, push: 5.2 * k, lift: 6.4 * Math.min(1.1, k + 0.1) }) }
          if (b.r > 15) { b.m.removeFromParent(); booms.splice(booms.indexOf(b), 1) } } } }
  },
}

// ---------------------------------------------------------------- 3. Ice that cracks under the heavy
const pond: Isle = {
  id: 'pond', name: 'Slip Pond', line: 'Thin ice for thick bellies', tip: 'Snow grips. Ice cracks, and faster under the heavy.', music: { style: 'winter', seed: 2, tempo: 124 }, sky: { time: 'noon', weather: 'fair', haze: 0.2, motes: 'snowflakes', moteAmount: 1.6 },
  build(g, M, B) {
    const G = ground(g, M), S = 1.3, l = Array.from({ length: 6 }, (_, i) => polar(S, i * TAU / 6)) as P2[], snow = new Set(['0,0', '2,1', '-2,-1', '-1,2', '1,-2'])
    for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) { const x = S * Math.sqrt(3) * (q + r / 2), z = S * 1.5 * r, d = Math.hypot(x, z); if (d > 7.6) continue; const s = snow.has(`${q},${r}`); G.tile(l, [x, z], M.hex(s).copy(), d, { snow: s, hp: s ? 2.4 : 1 }) }
    const find = (x: number, z: number) => { let best: Tile | undefined, d = S * S; for (const t of G.tiles) { const k = (t.x - x) ** 2 + (t.z - z) ** 2; if (k < d) { d = k; best = t } } return best }
    const safe = (x: number, z: number, soon = 0.8) => { const t = find(x, z); return !!t && (t.state === 0 || t.state === 1 && t.t > soon) }
    let next = 6, gap = 3.4
    const hurt = (t: Tile | undefined, n: number) => { if (!t || t.state) return; t.hp -= n; const k = t.snow ? t.hp / 2.4 : t.hp, s = k < 0.34 ? 2 : k < 0.67 ? 1 : 0; if (s > t.look) { t.look = s; t.e.tint(s > 1 ? '#3f86c8' : '#7cc4ea', s > 1 ? 0.6 : 0.45); g.decal('crack', [t.x, 0.01, t.z], { size: 1.6 + s * 0.4, seconds: 9 }); g.sfx('ice', { at: t.e, volume: 0.35 + 0.2 * s, pitch: 1.5 - s * 0.3 }) } if (t.hp <= 0) G.warn(t, 0.75) }
    return { id: 'pond', r: 8.6, spots: FOUR(4.9), safe, refuge: refuge(safe), random: somewhere(g, safe, 6.8), end: G.end, late: () => { gap = 0.55; next = 0 },
      ice: (x, z) => !find(x, z)?.snow, stomp: (x, z, r, w) => { for (const t of G.tiles) if (Math.hypot(t.x - x, t.z - z) < r * 0.75) hurt(t, 0.42 * w) },
      step(dt) { G.step(dt); for (const f of B.list) if (f.c.alive && f.c.grounded) hurt(find(f.c.pos.x, f.c.pos.z), dt * 0.13 * B.weight(f)); if ((next -= dt) <= 0) { next = gap; gap = Math.max(0.8, gap * 0.92); const open = G.tiles.filter((t) => t.state === 0).sort((a, b) => b.ring - a.ring); if (open.length > 3) G.warn(open[Math.floor(g.range(0, Math.min(6, open.length)))], 1.5) } } }
  },
}

// ---------------------------------------------------------------- 4. A table that turns, and somebody hungry with chopsticks
const susan: Isle = {
  id: 'susan', name: 'Lazy Susan', line: 'Dinner is turning', tip: 'Jump the chopsticks!', music: { style: 'funk', seed: 4, tempo: 118 }, sky: { time: 'night', weather: 'fair', haze: 0.2, motes: 'fireflies', moteAmount: 1.2 },
  build(g, M, B) {
    const G = ground(g, M), R0 = 3.05, R1 = 7.9, N = 12, disc = M.ring48(R0); G.solid(disc, [0, 0], M.tableTop().copy(), 0.6)
    const pot = G.own(g.add(M.teapot().copy(), { pos: [0, 0, 0], body: 'static', shape: 'cylinder', bounce: 0.8 }) as Entity); g.fx('steam', [1.6, 1.3, 0], { on: pot, scale: 0.5, sfx: false })
    for (let i = 0; i < N; i++) { const w = wedge(R0, R1, i * TAU / N, (i + 1) * TAU / N); G.tile(w.outline, w.at, M.dish(i, w.outline).copy(), i) }
    const home = G.tiles.map((t) => [t.x, t.z] as P2), sticks = [G.show(M.chopstick().copy()), G.show(M.chopstick().copy())], hit = new Map<Fighter, number>()
    let turn = 0, w = 0.25, want = 0.26, flip = 9, arm = 0, wa = -0.2, two = false, clock = 0, next = 20, gap = 4.5; sticks[1].visible = false
    const find = (x: number, z: number) => G.tiles[Math.floor(((Math.atan2(x, z) - turn) / TAU % 1 + 1) % 1 * N) % N]
    const safe = (x: number, z: number, soon = 0.8) => { const r = Math.hypot(x, z); if (r < 1.25 || r > R1 - 0.1) return false; if (r < R0) return true; const t = find(x, z); return t.state === 0 || t.state === 1 && t.t > soon }
    const ahead = (x: number, z: number, a: number) => { let d = (Math.atan2(x, z) - a) % TAU; if (wa > 0) { if (d < -0.1) d += TAU } else { d = -d; if (d < -0.1) d += TAU } return Math.max(0, (d % TAU) / Math.max(0.05, Math.abs(wa))) }
    return { id: 'susan', r: R1, spots: FOUR(5.3), safe, refuge: refuge(safe), random: somewhere(g, safe, 7), end: G.end, late: () => { gap = 1.6; next = 0; want = Math.sign(want) * 0.55 },
      drift(x, z, out) { const r = Math.hypot(x, z); if (r > R0) { out.x += w * z; out.z -= w * x } },
      sweep: (x, z) => clock < 6 ? 99 : Math.min(ahead(x, z, arm), clock > 19 ? ahead(x, z, arm + Math.PI) : 99),
      step(dt, t) {
        clock = t; w += (want - w) * Math.min(1, dt * 1.4); turn += w * dt; arm += wa * dt; wa += (-(0.75 + Math.min(0.75, t * 0.022)) - wa) * Math.min(1, dt * 0.5); G.step(dt)
        if ((flip -= dt) <= 0) { flip = g.range(7, 10); want = -Math.sign(want) * Math.min(0.5, 0.28 + t * 0.006); g.sfx('bell', { volume: 0.6 }); g.hud.toast('It turns the other way!', { icon: 'rotate' }) }
        G.tiles.forEach((t, i) => { const s = Math.sin(turn), c = Math.cos(turn), [x, z] = home[i]; t.x = x * c + z * s; t.z = z * c - x * s; t.e.pos.x = t.x; t.e.pos.z = t.z; t.yaw = turn; if (t.state < 2) t.e.setRot(turn) })
        if (!two && t > 17) { two = true; sticks[1].visible = true; g.sfx('bell', { volume: 0.7, pitch: 1.4 }); g.hud.toast('The other chopstick!', { icon: 'chopsticks', kind: 'warn' }) }
        if ((next -= dt) <= 0) { next = gap; gap = Math.max(1.6, gap * 0.9); const l = G.tiles.filter((q) => q.state === 0); if (l.length > 2) G.warn(g.pick(l), 1.8) }
        for (const [i, e] of sticks.entries()) { const since = t - (i ? 17 : 4); if (i && !two) continue; const a = arm + i * Math.PI, up = Math.max(0, 1 - since / 2.2); e.setRot(a); e.pos.y = 9 * up * up; if (up > 0.05) continue; for (const f of B.list) { const c = f.c; if (!c.alive || c.pos.y > 0.62 || c.pos.y < -0.5 || g.time < (hit.get(f) ?? 0)) continue; const r = Math.hypot(c.pos.x, c.pos.z); if (r < 1.3 || r > 9.3) continue; const d = Math.atan2(c.pos.x * Math.cos(a) - c.pos.z * Math.sin(a), c.pos.x * Math.sin(a) + c.pos.z * Math.cos(a)); if (Math.abs(d) * r > c.radius + 0.2 || Math.abs(d) > 1) continue; hit.set(f, g.time + 0.8); const s = Math.sign(wa), k = 1 / B.weight(f); g.blow(c, { power: 0.6, push: 6.6 * k, lift: 4.2, dir: { x: Math.cos(a) * s + Math.sin(a) * 0.55, z: -Math.sin(a) * s + Math.cos(a) * 0.55 } }) } }
      } }
  },
}

// ---------------------------------------------------------------- 5. An old whale who rolls over in his sleep
const whale: Isle = {
  id: 'whale', name: 'Grandpa Whale', line: 'He turns in his sleep', tip: 'Run uphill when he rolls. Stay off the *spout*.', music: { style: 'eastern', seed: 11, tempo: 132 }, sky: { time: 'dawn', weather: 'fair', haze: 0.25 },
  build(g, M, B) {
    const G = ground(g, M), D = M.deck(), deck = G.solid(D.outline as P2[], [0, 0], D.model.copy(), 0.6), body = G.own(M.whale().put({ pos: [0, 0, 0], body: 'none' }) as Entity), lean = new Lean(B, 0.07, 8), e: any = body
    let roll = 0, dir = 1, next = 7, gap = 7, spout = 10, blow = -1, big = 0.12
    const safe = (x: number, z: number) => (Math.abs(x) / 8.6) ** 2.6 + (Math.abs(z) / 6.7) ** 2.6 < 1, hot = (x: number, z: number) => blow > 0 && Math.hypot(x, z) < 2.1
    return { id: 'whale', r: 8.6, look: [4.5, 0], moves: true, spots: [[4.6, -2.7], [-4.6, -2.7], [4.6, 2.7], [-4.6, 2.7]], safe, hot, refuge: refuge(safe), random: somewhere(g, safe, 7.4, (x, z) => Math.hypot(x, z) < 1.6), end: G.end, late: () => { big = 0.29; gap = 4; next = 0.3 },
      drift(x, z, out) { out.x += lean.x * 12; out.z += lean.z * 12 },
      step(dt, t) {
        if ((next -= dt) <= 0) { next = gap; gap = Math.max(4.2, gap * 0.92); roll = 3.4; dir = -dir; big = Math.min(0.28, big + 0.025); g.sfx('whale_moan', { volume: 0.7 }); g.hud.toast('He is rolling over!', { icon: 'whale', kind: 'warn' }); g.shake(0.25) }
        roll -= dt; const k = roll > 0 ? Math.sin(Math.min(1, (3.4 - roll) / 3.4) * Math.PI) ** 0.7 : 0; lean.step(dt, 0, dir * big * k)
        const y = Math.sin(t * 1.1) * 0.12; for (const q of [deck, body]) { lean.put(q); q.pos.y = y } const T = e.part('tail'), a = e.part('finL'), b = e.part('finR'); T.rotation.z = Math.sin(t * 1.3) * 0.22; a.rotation.x = Math.sin(t * 1.3 + 1) * 0.25; b.rotation.x = -a.rotation.x
        if ((spout -= dt) <= 0) { spout = Math.max(4, 8.5 - t * 0.08); blow = 1.35; g.sfx('bubbles', { volume: 0.9 }); g.fx('bubbles', [0, 0.1, 0], { seconds: 1.3, scale: 1.6, sfx: false }); g.telegraph({ shape: 'circle', at: [0, 0.05, 0], size: 1.9, seconds: 1.3 }) }
        if (blow > 0 && (blow -= dt) <= 0) { g.sfx('whale_blow', { volume: 1 }); g.fx('fountain', [0, 0.1, 0], { seconds: 0.8, scale: 2.6, sfx: false }); g.fx('splash', [0, 0.2, 0], { scale: 2.6 }); g.shake(0.45); B.blast(0, 0, 1.9, 7.5, 12, undefined, { edge: 0.9, high: 3 }) }
      } }
  },
}
export const ISLES: Isle[] = [meadow, drum, pond, susan, whale]
