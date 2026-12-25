import { Shader, THREE, type Game } from 'geco'
const S1 = '#948d86', S2 = '#77716e', S3 = '#5b5759'

export function makeModels(g: Game) {
  const beacon = g.model((m) => {
    m.paint(S2, 'stone'); m.cylinder(4.6, 0.4, { sides: 12, top: 4.4 }).at(0, 0.2); m.cylinder(3.7, 0.4, { sides: 12, top: 3.5 }).at(0, 0.6)
    m.paint(S1, 'stone'); m.cylinder(2.3, 8.4, { sides: 8, top: 1.35 }).at(0, 5); m.cylinder(2.55, 0.5, { sides: 8, top: 2.4 }).at(0, 1); m.cylinder(2.0, 0.4, { sides: 8 }).at(0, 5.6)
    m.around(4, 2.3, () => { m.box(0.7, 5.4, 1.5, 0.08).taper(0.45).at(0, 3.4) })
    m.paint('#3a3438', 'iron'); m.around(8, 1.75, () => m.box(0.16, 6.8, 0.12).turn(-0.12, 0, 0).at(0, 5.4))
    m.lathe([[0.9, 9.1], [1.6, 9.4], [2.7, 10.3], [2.95, 11], [2.7, 11], [2.2, 10.4], [0.3, 10.1]])
    m.around(6, 2.7, () => { m.box(0.3, 2.4, 0.5).taper(0.2).bend(0.5).at(0, 11.7, 0.1) })
    m.paint('#2a2020', 'matte'); m.around(9, 1.1, () => m.rock(0.9, 0.7).at(0, 10.8))
    m.paint('#c79a4a', 'gold'); m.ring(2.9, 0.09).at(0, 11); m.ring(1.75, 0.08).at(0, 8.3)
    m.paint(S1, 'stone'); m.cylinder(0.75, 1.0, { sides: 8, top: 0.6 }).at(0, 1.2, -3.1); m.paint('#c79a4a', 'gold'); m.lathe([[0.3, 1.6], [0.7, 1.85], [0.62, 1.9], [0.1, 1.7]]).at(0, 0, -3.1)
  }, { shape: 'mesh', wobble: 0.03 })
  const brazier = g.model((m) => {
    m.paint(S2, 'stone'); m.cylinder(0.85, 0.2, { sides: 8, top: 0.75 }).at(0, 0.1)
    m.paint('#3a3438', 'iron'); m.around(3, 0.42, () => m.box(0.1, 1.15, 0.1).turn(0.22, 0, 0).at(0, 0.7)); m.lathe([[0.15, 1.05], [0.5, 1.12], [0.78, 1.45], [0.72, 1.48], [0.4, 1.25], [0.05, 1.2]])
    m.around(6, 0.76, () => m.cone(0.07, 0.3, 5).at(0, 1.58)); m.paint('#241c1c'); m.around(5, 0.3, () => m.rock(0.32, 0.25).at(0, 1.38)); m.paint('#c79a4a', 'gold'); m.ring(0.77, 0.035).at(0, 1.47)
  })
  const lantern = g.model((m) => {
    m.paint(S1, 'stone'); m.cylinder(0.9, 0.3, { sides: 6 }).at(0, 0.15); m.cylinder(0.35, 1.5, { sides: 6, top: 0.28 }).at(0, 1); m.cylinder(0.75, 0.2, { sides: 6, top: 0.85 }).at(0, 1.85)
    m.around(4, 0.5, () => m.box(0.14, 0.9, 0.14).at(0, 2.35)); m.paint(S2, 'stone'); m.cone(1.05, 0.8, 6).at(0, 3.2); m.ball(0.14).at(0, 3.65)
  })
  const house = (v: number) => g.model((m) => {
    const w = 6.4 + v % 2, d = 5.2 + (v % 3) * 0.7, wall = (len: number, hs: number[], x: number, z: number, turn: number, door = -1) => m.group(() => {
      const n = hs.length, s = len / n
      hs.forEach((h, i) => { if (i === door) { m.paint('#5a4030', 'wood'); m.box(s + 0.2, 0.25, 0.5).at(-len / 2 + s * (i + 0.5), 2.4); return } m.paint(i % 2 ? S1 : '#a0978c', 'stone'); m.box(s + 0.02, h, 0.42, 0.06).at(-len / 2 + s * (i + 0.5), h / 2); if (h > 2.8 && i % 2) { m.paint('#191518'); m.box(s * 0.5, 0.95, 0.46).at(-len / 2 + s * (i + 0.5), 1.8) } })
    }).turn(0, turn, 0).at(x, 0, z)
    const r = () => 0.7 + m.rng.next() * 3
    wall(w, [r(), 2.6, 2.6, r(), 1.1], 0, -d / 2, 0, 2); wall(w, [3.3, 3.5, r(), 2.9, 3.6], 0, d / 2, 0); wall(d, [3.4, r(), 3.1, 3.4], w / 2, 0, Math.PI / 2); wall(d, [r(), 1, r()], -w / 2, 0, Math.PI / 2)
    m.paint(S2, 'stone'); m.box(1.3, 5.4, 1, 0.08).at(w / 2 - 0.7, 2.7, d / 2 - 0.4); m.box(1.5, 0.3, 1.2).at(w / 2 - 0.7, 5.3, d / 2 - 0.4)
    m.paint('#4a3428', 'wood'); m.box(w * 0.9, 0.22, 0.24).turn(0, 0.2, 0.32).at(0.2, 2.9, 0.6); m.box(0.24, 0.22, d * 1.02).at(1.6, 3.5, 0); m.box(0.2, 0.2, d * 0.8).turn(0.5, 0.3, 0).at(-1.3, 1.6, 0.3); m.box(0.24, 0.22, d).at(2.7, 3.5, 0)
    m.paint(S3, 'stone'); for (let i = 0; i < 9; i++) m.rock(0.5 + m.rng.next() * 0.6, 0.4).at((m.rng.next() - 0.5) * w * 1.2, 0.12, (m.rng.next() - 0.5) * d * 1.3)
  }, { shape: 'mesh', seed: v * 7 + 1, wobble: 0.05 })
  const arch = g.model((m) => {
    m.paint(S1, 'stone'); m.both(() => { m.box(1.3, 0.5, 1.5, 0.08).at(2.6, 0.25); m.box(1, 4.6, 1.1, 0.08).at(2.6, 2.7); m.box(1.25, 0.35, 1.35).at(2.6, 5.05) })
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; if (i === 6) continue; m.box(1, 0.95, 1.1, 0.07).turn(0, 0, a - Math.PI / 2).at(Math.cos(a) * 2.6, 5.2 + Math.sin(a) * 2.5) }
    m.paint(S3, 'stone'); m.rock(0.9, 0.6).at(1.2, 0.25, 0.8); m.rock(0.6, 0.4).at(-1.4, 0.2, -0.9)
  }, { shape: 'mesh', wobble: 0.04 })
  const column = (h: number, v: number) => g.model((m) => {
    m.paint(S1, 'stone'); m.box(1.5, 0.35, 1.5, 0.06).at(0, 0.18); m.cylinder(0.62, 0.25, { sides: 12 }).at(0, 0.45); let y = 0.55; while (y < h) { const k = Math.min(1.1, h - y); m.cylinder(0.5, k, { sides: 12 }).turn(0, m.rng.next(), 0).at((m.rng.next() - 0.5) * 0.06, y + k / 2, 0); y += k }
    if (v) { m.box(1.3, 0.3, 1.3, 0.05).at(0, h + 0.15) } else { m.rock(0.8, 0.5).at(0, h, 0); m.cylinder(0.48, 1.7, { sides: 12 }).turn(Math.PI / 2, 0.6, 0).at(1.6, 0.45, 0.6) }
  }, { seed: v + 3 })
  const wall = g.model((m) => { m.paint(S1, 'stone'); for (let i = 0; i < 6; i++) { const h = 1 + m.rng.next() * 1.8; m.paint(i % 2 ? S1 : S2, 'stone'); m.box(1.02, h, 0.6, 0.07).at(i - 2.5, h / 2) } m.paint(S3, 'stone'); for (let i = 0; i < 5; i++) m.rock(0.5, 0.4).at(m.rng.next() * 6 - 3, 0.12, 0.7) }, { shape: 'mesh', wobble: 0.05 })
  const chapel = g.model((m) => {   // the drowned nave: gothic frames without a roof
    m.paint(S1, 'stone')
    for (let i = 0; i < 4; i++) m.both(() => { const z = i * 4 - 6, h = [7.5, 6.6, 8, 5][i]; m.box(0.9, h, 1.1, 0.07).at(5, h / 2, z); m.box(1.3, 0.8, 1.4, 0.07).at(5, 0.4, z); m.box(0.6, 3.2, 0.8).taper(0.4).at(5.8, 1.6, z) })
    for (const [i, z] of [[0, -4], [1, 0], [2, 4]]) m.both(() => { m.paint(S2, 'stone'); m.box(0.55, 1.3 + i * 0.3, 3, 0.06).at(5, 0.6, z); m.paint(S1, 'stone'); m.box(0.4, 0.35, 2.1).turn(0.75, 0, 0).at(5, 5.4, z - 0.7); m.box(0.4, 0.35, 2.1).turn(-0.75, 0, 0).at(5, 5.4, z + 0.7) })
    for (const z of [-6, 2]) for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; m.box(0.7, 1.75, 0.9, 0.06).turn(0, 0, a).at(Math.cos(a) * 5, 7 + Math.sin(a) * 4.3, z) }
    m.box(9, 5.5, 0.7).at(0, 2.7, 9); m.paint('#6fb7c9', 'glow'); m.ring(1.7, 0.16).turn(Math.PI / 2, 0, 0).at(0, 6.5, 8.9); m.around(6, 0.85, () => m.box(0.08, 0.08, 1.6)).turn(Math.PI / 2, 0, 0).at(0, 6.5, 8.9)
    m.paint(S1, 'stone'); m.ring(2, 0.35).turn(Math.PI / 2, 0, 0).at(0, 6.5, 9)
  }, { shape: 'mesh', wobble: 0.05 })
  const oathblade = g.model((m) => {   // a sword as high as a church, dropped by the giant
    m.paint('#8d95a3', 'metal'); m.plate([[-1.5, 0], [1.5, 0], [1.25, 13], [-1.25, 13]], 0.42).at(0, -1); m.paint('#666d7a', 'metal'); m.box(0.7, 12.6, 0.56).at(0, 5.6)
    m.paint('#b98b3e', 'gold'); m.box(6.4, 0.9, 1.1, 0.2).at(0, 12.5); m.both(() => m.ball(0.75).at(3.3, 12.5)); m.lathe([[0.1, 17.6], [0.8, 17.2], [0.8, 16.6], [0.1, 16.2]]); m.paint('#4a3028', 'cloth'); m.cylinder(0.45, 3.6, { sides: 10 }).at(0, 14.6)
    m.paint(S3, 'stone'); m.around(11, 2.6, () => m.rock(1.5, 1.2).at(0, 0.3)); m.around(7, 3.9, () => m.rock(0.8, 0.6).at(0, 0.1))
  }, { shape: 'mesh' })
  const giant = g.model((m) => {   // the fallen warden of stone: helm, shoulder and an open hand
    m.paint('#8a8580', 'stone'); m.group(() => {
      m.lathe([[0.1, 6], [1.5, 5.7], [2.5, 4.6], [2.8, 3], [2.7, 0.6], [2.2, -1]]); m.paint('#1a1618'); m.box(3.4, 0.5, 1.2).at(0, 3, 2.1); m.box(0.4, 2.3, 1.2).at(0, 1.8, 2.25)
      m.paint('#77716e', 'stone'); m.box(0.5, 1.4, 5.2, 0.1).at(0, 6, -0.2); m.ring(2.8, 0.25).at(0, 4)
    }).turn(-0.35, 0.4, 0.4).at(0, 0, 0)
    m.paint('#8a8580', 'stone'); m.ball(3.4).scale(1.3, 0.75, 1).at(-5.5, 0.3, -2)
    m.group(() => { m.box(3, 3.2, 1.1, 0.3).at(0, 1.8); for (let i = 0; i < 4; i++) { m.box(0.65, 2, 0.8, 0.2).turn(0.3, 0, 0).at(-1.1 + i * 0.75, 4, 0.25); m.box(0.6, 1.5, 0.7, 0.2).turn(0.95, 0, 0).at(-1.1 + i * 0.75, 5.2, 1.1) } m.box(0.75, 2.3, 0.85, 0.2).turn(0.3, 0, -0.8).at(2.1, 2.6, 0.3) }).turn(-0.2, 0.5, 0.1).at(7.5, -0.4, 3)
  }, { shape: 'mesh', wobble: 0.05 })
  const gate = g.model((m) => {
    m.paint(S2, 'stone'); m.both(() => { m.box(3.6, 12, 3.2, 0.15).taper(0.82).at(6.4, 6); m.box(4.2, 1, 3.8, 0.1).at(6.4, 0.5); m.box(3.7, 0.7, 3.4, 0.1).at(6.4, 11.8); m.cone(1.4, 2.6, 4).at(6.4, 13.4); m.box(5, 9, 2.4, 0.15).at(10.4, 4) })
    m.paint(S1, 'stone'); m.box(10, 1.8, 2.4, 0.12).at(0, 10.2); m.box(6, 1.3, 2, 0.1).at(0, 11.6); m.paint('#3a3438', 'iron'); for (const x of [-2.6, 0, 2.6]) m.ring(0.6, 0.12).turn(Math.PI / 2, 0, 0).at(x, 10.2, -1.25)
  }, { shape: 'mesh' })
  const door = g.model((m) => {
    m.paint('#3b2e2c', 'wood'); m.box(4.6, 9.3, 0.6, 0.05).at(0, 4.65); m.paint('#2e2b30', 'iron'); for (const y of [1.2, 4.4, 7.8]) { m.box(4.7, 0.5, 0.75).at(0, y); for (let i = 0; i < 5; i++) m.cone(0.13, 0.35, 5).turn(-Math.PI / 2, 0, 0).at(-1.8 + i * 0.9, y, -0.5) } m.box(0.35, 9.3, 0.8).at(0, 4.65)
  }, { shape: 'box' })
  const chest = g.model((m) => {
    m.paint('#6b4630', 'wood'); m.box(1.3, 0.6, 0.85, 0.04).at(0, 0.32); m.paint('#c79a4a', 'gold'); for (const x of [-0.5, 0.5]) m.box(0.13, 0.64, 0.9).at(x, 0.33); m.box(1.36, 0.1, 0.9).at(0, 0.6)
    m.part('lid', [0, 0.65, -0.42], () => { m.paint('#7a5238', 'wood'); m.cylinder(0.43, 1.28, { sides: 12 }).turn(0, 0, Math.PI / 2).scale(1, 0.75, 1).at(0, 0.68); m.paint('#c79a4a', 'gold'); for (const x of [-0.5, 0.5]) m.cylinder(0.46, 0.13, { sides: 12 }).turn(0, 0, Math.PI / 2).scale(1, 0.77, 1).at(x, 0.68); m.box(0.24, 0.3, 0.1).at(0, 0.66, 0.44) })
  }, { shape: 'box' })
  const stall = g.model((m) => {   // Maren's shelter
    m.paint('#6a4a34', 'wood'); m.both(() => { m.box(0.18, 2.6, 0.18).at(1.7, 1.3, 1); m.box(0.18, 2.1, 0.18).at(1.7, 1.05, -1) }); m.box(3.6, 0.14, 0.6).at(0, 0.8, 1.1)
    m.paint('#a34a2c', 'cloth'); m.box(4.2, 0.09, 2.9).turn(0.24, 0, 0).at(0, 2.42, 0); m.paint('#d9a24a', 'cloth'); for (const x of [-1.3, 0, 1.3]) m.box(0.5, 0.1, 2.92).turn(0.24, 0, 0).at(x, 2.43, 0)
    m.paint('lamp'); m.box(0.2, 0.3, 0.2).at(1.2, 1.75, -0.8)
  }, { shape: 'none' })
  /** The face of the Ashen: a split mask with embers behind it. */
  const mask = (horns: number) => g.model((m) => {
    m.paint('#d8d2c8', 'clay'); m.lathe([[0.02, 0.2], [0.11, 0.17], [0.15, 0.06], [0.145, -0.06], [0.09, -0.16], [0.02, -0.19]]).scale(1, 1, 0.55).at(0, 0, 0.05)
    m.paint('#ff7a1e', 'neon'); m.both(() => m.box(0.062, 0.022, 0.03).turn(0, 0, 0.28).at(0.058, 0.035, 0.135)); m.box(0.012, 0.13, 0.02).turn(0, 0, 0.2).at(0.03, -0.075, 0.125)
    if (horns) { m.paint('#2c282c', 'iron'); m.both(() => { m.tube([[0.1, 0.12, 0], [0.24, 0.2, -0.02], [0.27, 0.36, 0.02], [0.2, 0.5, 0.08]], (t) => 0.045 * (1 - t * 0.85)); if (horns > 1) m.tube([[0.12, 0.05, -0.02], [0.27, 0.05, -0.05], [0.36, 0.16, -0.02]], (t) => 0.035 * (1 - t * 0.85)) }); if (horns > 1) { m.paint('#c79a4a', 'gold'); m.ring(0.15, 0.02).at(0, 0.13, 0.01); m.around(7, 0.15, () => m.cone(0.022, 0.14, 4).at(0, 0.2)) } }
  }, { shape: 'none' })
  /** Slabs of ash that hang around a body as armour. */
  const shards = g.model((m) => { m.around(8, 0.6, (i?: any) => { m.paint(m.rng.chance(0.5) ? '#a9adb8' : '#7d818d', 'stone'); m.box(0.15 + m.rng.next() * 0.1, 0.2 + m.rng.next() * 0.16, 0.06, 0.015).turn(m.rng.range(-0.3, 0.3), 0, m.rng.range(-0.5, 0.5)).at(0, m.rng.range(0.35, 1.5)) }) }, { shape: 'none', wobble: 0.04 })
  /** What makes a knight a warden. */
  const pauldron = g.model((m) => { m.paint('#2b272c', 'iron'); m.ball(0.21).scale(1.15, 0.72, 1); m.ring(0.2, 0.035).at(0, -0.04); m.paint('#c79a4a', 'gold'); m.ring(0.235, 0.018).at(0, -0.02); m.paint('#2b272c', 'iron'); for (const [x, h] of [[-0.1, 0.24], [0.02, 0.34], [0.13, 0.22]]) m.cone(0.045, h, 5).at(x, 0.12 + h / 3, 0) }, { shape: 'none' })
  const breast = g.model((m) => { m.paint('#2b272c', 'iron'); m.ball(0.27).scale(1.15, 1.05, 0.72); m.paint('#ff7a1e', 'neon'); m.box(0.03, 0.26, 0.03).turn(0, 0, 0.3).at(0.02, 0.02, 0.19); m.box(0.025, 0.16, 0.03).turn(0, 0, -0.8).at(-0.06, 0.03, 0.185); m.box(0.025, 0.14, 0.03).turn(0, 0, 1).at(0.09, -0.05, 0.18) }, { shape: 'none' })
  const golemcore = g.model((m) => { m.paint('#ff7a1e', 'neon'); m.rock(0.34, 0.34).at(0, 0); m.paint('#2c282c', 'iron'); m.ring(0.27, 0.06).turn(Math.PI / 2, 0, 0) }, { shape: 'none' })
  return { beacon, brazier, lantern, house, arch, column, wall, chapel, oathblade, giant, gate, door, chest, stall, mask, golemcore, shards, pauldron, breast }
}
export type Models = ReturnType<typeof makeModels>

/** Fixes a plain model to a bone of somebody, in world metres. */
export function mount(e: any, bone: RegExp, obj: THREE.Object3D, up = 0, fore = 0, scale = 1) {
  let b: THREE.Object3D | undefined; e.object.updateWorldMatrix(true, true); e.object.traverse((o: any) => { if (!b && o.isBone && bone.test(o.name)) b = o }); if (!b) return false
  const p = b.getWorldPosition(new THREE.Vector3()), y = e.yaw; obj.position.set(p.x + Math.sin(y) * fore, p.y + up, p.z + Math.cos(y) * fore); obj.rotation.set(0, y, 0); obj.scale.setScalar(scale); obj.updateMatrixWorld(true); b.attach(obj); return true
}

/** A pillar of light that is seen across the whole valley. */
export function pillar(g: Game, x: number, y: number, z: number, color: string, r = 1.6, h = 150) {
  const mat = new Shader({ name: 'pillar', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, a: { value: 0 }, t: { value: 0 } }, code: /* wgsl */`
#include object
struct In { position: vec3f, normal: vec3f, uv: vec2f, slot: u32 }
struct Vary { uv: vec2f, at: vec3f, n: vec3f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.uv = in.uv; v.at = place(o, in.position); v.n = face(o, in.normal); v.clip = g.viewProj * vec4f(v.at, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f { let f = pow(abs(dot(normalize(v.n), normalize(g.eye - v.at))), 2.2); let s = 0.8 + 0.2 * sin(v.uv.y * 46.0 - m.t * 5.0 + v.uv.x * 12.0); return vec4f(m.c * 2.2, f * s * m.a * pow(1.0 - v.uv.y, 1.3)); }` })
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.8, r, h, 24, 1, true), mat); mesh.position.set(x, y + h / 2, z); mesh.frustumCulled = false; mesh.userData.noRoof = true; g.scene.add(mesh)
  return { mesh, set: (a: number) => { mat.uniforms.a.value = a; mesh.visible = a > 0.01 }, get a() { return mat.uniforms.a.value as number }, set a(v: number) { mat.uniforms.a.value = v; mesh.visible = v > 0.01 }, tick: (t: number) => { mat.uniforms.t.value = t } }
}

const FLAME = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, 0.5, 0)
/** The fires that matter are drawn by the game itself: one quad each that turns to the eye, bright from any distance, on every device. */
export function blaze(g: Game, x: number, y: number, z: number, size: number) {
  const u = { t: { value: 0 }, k: { value: 0 }, s: { value: (x * 7.3 + z * 3.1) % 10 } }
  const mat = new Shader({ name: 'blaze', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u, code: /* wgsl */`
#include object
struct In { position: vec3f, uv: vec2f, slot: u32 }
struct Vary { uv: vec2f }
@vertex fn corner(in: In) -> Vary {
  let o = thing(in.slot); var v: Vary; v.uv = in.uv; let c = place(o, vec3f(0)); let sx = length(vec3f(o.a.x, o.b.x, o.c.x)); let sy = length(vec3f(o.a.y, o.b.y, o.c.y)); let e = g.eye - c; let r = normalize(vec2f(e.z, -e.x));
  let w = sin(m.t * 2.3 + m.s + in.uv.y * 3.0) * in.uv.y * in.uv.y * 0.09; v.clip = g.viewProj * vec4f(c + vec3f(r.x, 0, r.y) * (in.position.x + w) * sx + vec3f(0, in.position.y * sy, 0), 1); return v;
}
fn h(x: vec2f) -> f32 { var p = fract(x * vec2f(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
fn n(p: vec2f) -> f32 { let i = floor(p); var f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2f(1, 0)), f.x), mix(h(i + vec2f(0, 1)), h(i + 1.0), f.x), f.y); }
fn fire(x: vec2f, q: f32, w: f32) -> f32 { var p = x; p.x += (n(vec2f(p.x * 3.0 + q, p.y * 3.0 - m.t * 2.6)) - 0.5) * 0.42 * p.y; let b = n(vec2f(p.x * 5.0 + q, p.y * 2.4 - m.t * 3.1)) * 0.62 + n(vec2f(p.x * 11.0 - q, p.y * 5.0 - m.t * 5.2)) * 0.38; let shape = 1.0 - abs(p.x) / (w * (1.0 - p.y * 0.72) * smoothstep(-0.12, 0.16, p.y) + 0.001); return clamp(shape, 0.0, 1.0) * 1.5 + b * 1.25 - 0.72 - p.y * 1.12; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let p = vec2f(v.uv.x - 0.5, v.uv.y); let a = fire(p, m.s, 0.42); let c = fire(p * vec2f(1.25, 1.45), m.s + 4.0, 0.34); let o = smoothstep(0.02, 0.16, a); let q = smoothstep(0.12, 0.5, a); let i = smoothstep(0.12, 0.55, c);
  var col = mix(vec3f(0.95, 0.13, 0.015), vec3f(1.7, 0.55, 0.06), q); col = mix(col, vec3f(2.9, 1.75, 0.55), i); let edge = smoothstep(0.0, 0.05, v.uv.x) * smoothstep(1.0, 0.95, v.uv.x) * smoothstep(1.0, 0.9, v.uv.y); let al = o * edge * m.k; return vec4f(col * al * 1.35, al * 0.72);
}` })
  const mesh = new THREE.Mesh(FLAME, mat); mesh.position.set(x, y, z); mesh.scale.set(size * 1.4, size * 1.4, 1); mesh.frustumCulled = false; mesh.renderOrder = 50; mesh.userData.noRoof = true; g.scene.add(mesh)
  g.tween(u.k, { value: 1 }, 0.5); let on = true; g.frame(() => { if (on) u.t.value = g.time + u.s.value })
  return { stop() { on = false; g.tween(u.k, { value: 0 }, 0.35); g.after(0.4, () => { mesh.removeFromParent(); mat.dispose() }) } }
}
