// A board as an object somebody made: the plinth with its brass plate, streams that fall over the edge, and a lamplit table with a maker's things on it.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, CustomBlending, Mesh, MeshStandardMaterial, OneFactor, PlaneGeometry, SRGBColorSpace, Vector2, Vector3, Vector4, ZeroFactor } from 'three'
import { canvas } from '../core/canvas'
import { clamp, smooth, toColor } from '../core/math'
import { hook, Shader } from '../gpu/shader'
import { sculptMaterial } from '../render/sculpt'
import { dice } from './dice'
import { join } from './puppets'
import { TABLE } from './moods'
import type { Board } from './board'
import { shown } from '../ui/lines'

/** Height of the table top below the board. */
export const TABLE_Y = -2.05
const still = (b: Board, m: Mesh, name: string) => { m.name = name; m.userData.noCollide = m.userData.noRoof = true; b.g.scene.add(m); b.g.onEnd(() => { m.geometry.dispose() }); return m }

/** Dark wood that carries the slab, around its rounded corners. */
export function plinth(b: Board) {
  const [w, d] = b.size, R = 1.6, pos: number[] = [], idx: number[] = [], pts: [number, number, number, number][] = []
  for (const [cx, cz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 8; i++) { const a = (a0 + i / 8) * Math.PI / 2; pts.push([cx * (w / 2 - R), cz * (d / 2 - R), Math.cos(a), Math.sin(a)]) }
  const rows = [[0.0, TABLE_Y + 0.62], [0.2, TABLE_Y + 0.6], [0.27, TABLE_Y + 0.52], [0.27, TABLE_Y + 0.2], [0.33, TABLE_Y + 0.14], [0.42, TABLE_Y + 0.1], [0.42, TABLE_Y]], n = pts.length
  for (const [o, y] of rows) for (const [x, z, c, s] of pts) pos.push(x + c * (R + o), y, z + s * (R + o)); for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < n; i++) { const a = k * n + i, e = k * n + (i + 1) % n; idx.push(a, e, a + n, e, e + n, a + n) }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setIndex(idx); geo.computeVertexNormals(); const m = new MeshStandardMaterial({ color: '#4a2a18', roughness: 0.42 }); m.name = 'board plinth'; const mesh = still(b, new Mesh(geo, m), 'board plinth'); mesh.castShadow = mesh.receiveShadow = true; b.g.onEnd(() => m.dispose())
}
/** Engraved brass, on the side the players look at. Gives what turns it to another side. */
export function plate(b: Board, name: string): (turned: boolean) => void {
  const g = b.g, text = shown(name), [w, d] = b.size, H = 128, [c, x] = canvas(330, H), font = `800 66px ${getComputedStyle(g.ui.el).getPropertyValue('--g-title') || 'Georgia, serif'}`; let W = 0
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  const draw = () => { x.font = font; W = Math.min(1024, Math.max(330, Math.ceil(x.measureText(text).width) + 150)); c.width = W; c.height = H; x.font = font; const l = x.createLinearGradient(0, 0, W * 0.8, H); for (const [k, s] of [[0, '#b98a35'], [0.28, '#f6dc93'], [0.5, '#c99a42'], [0.74, '#f3d486'], [1, '#a87828']] as [number, string][]) l.addColorStop(k, s); x.fillStyle = l; x.fillRect(0, 0, W, H); x.strokeStyle = '#6b4714'; x.lineWidth = 4; x.strokeRect(11, 11, W - 22, H - 22); x.strokeStyle = '#fff1bd88'; x.lineWidth = 2; x.strokeRect(14, 14, W - 26, H - 26)
    for (const sx of [34, W - 34]) { x.fillStyle = '#6b4714'; x.beginPath(); x.arc(sx, H / 2, 9, 0, 7); x.fill(); x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(sx - 1.5, H / 2 - 1.5, 6.5, 0, 7); x.fill(); x.strokeStyle = '#6b4714'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(sx - 5, H / 2 + 3); x.lineTo(sx + 3, H / 2 - 5); x.stroke() }
    x.textAlign = 'center'; x.textBaseline = 'middle'; const wide = W - 110; x.fillStyle = '#fff3c4'; x.fillText(text, W / 2 + 1.5, H / 2 + 5.5, wide); x.fillStyle = '#4a2c08'; x.fillText(text, W / 2, H / 2 + 3, wide); map.dispose(); map.needsUpdate = true }
  draw(); const tall = 0.86, m = new MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.3, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16 }); m.name = 'board plate'; const mesh = still(b, new Mesh(new PlaneGeometry(1, 1), m), 'board plate'); mesh.receiveShadow = true
  const size = () => { mesh.scale.set(tall * W / H, tall, 1) }; size(); void document.fonts?.load(font, text).then(() => { if (mesh.parent) { draw(); size() } }).catch(() => {}); g.onEnd(() => { m.dispose(); map.dispose() })
  const outs = mouths(b, (b as any).streams)
  return (turned) => {
    // On the left as one looks at it, like a painter's name: in the middle lie the buttons of abilities, on the right those of a phone.
    const y = TABLE_Y + 0.42, long = turned ? d : w, half = mesh.scale.x / 2, like = (turned ? -1 : 1) * Math.max(0, long / 2 - 1.6 - half) * 0.86, fall = outs.filter((o) => (turned ? o.dx : o.dz) < -0.5).map((o) => turned ? o.z : o.x); let at = like
    // Beside the waterfall, not behind it: the free place nearest to that.
    for (let k = 0; k < long; k += 0.25) { const free = [like + k, like - k].find((q) => Math.abs(q) + half < long / 2 - 0.8 && fall.every((f) => Math.abs(q - f) > half + (b.o.stream ?? 1.7) / 2 + 0.35)); if (free !== undefined) { at = free; break } }
    mesh.rotation.set(-0.62, turned ? -Math.PI / 2 : Math.PI, 0, 'YXZ'); if (turned) mesh.position.set(-w / 2 - 0.52, y, at); else mesh.position.set(at, y, -d / 2 - 0.52)
  }
}
/** Where a stream leaves the board: the place on the rim, and the way out. */
export function mouths(b: Board, streams: Vector3[][]): { x: number; z: number; dx: number; dz: number }[] {
  const out: { x: number; z: number; dx: number; dz: number }[] = []; for (const s of streams) for (const l of [s, [...s].reverse()]) { let p: Vector3 | undefined; for (let i = 0; i + 1 < l.length && !p; i++) for (let k = 0; k < 6; k++) { const x = l[i].x + (l[i + 1].x - l[i].x) * k / 6, z = l[i].z + (l[i + 1].z - l[i].z) * k / 6; if (b.toEdge(x, z) > 0.02) { if (i || k || b.toEdge(x, z) < 0.5) p = new Vector3(x, 0, z); break } if (i * 6 + k > l.length * 3) break }
    if (!p) continue; const e = 0.1, dx = b.toEdge(p.x - e, p.z) - b.toEdge(p.x + e, p.z), dz = b.toEdge(p.x, p.z - e) - b.toEdge(p.x, p.z + e), n = Math.hypot(dx, dz) || 1, r = b.toEdge(p.x, p.z); p.x += dx / n * r; p.z += dz / n * r; if (!out.some((o) => Math.hypot(o.x - p!.x, o.z - p!.z) < 2)) out.push({ x: p.x, z: p.z, dx: dx / n, dz: dz / n }) } return out.slice(0, 4)
}
/** Water (or lava) over the edge: a sheet that bends down and breaks up, foam where it lands, and mist. deep: how far it falls. */
export function falls(b: Board, streams: Vector3[][], wide: number, floor: number) {
  const at = mouths(b, streams); if (!at.length) return; const g = b.g, p = b.pal, hot = b.biome === 'volcano', pos: number[] = [], uv: number[] = [], idx: number[] = [], top = b.level + 0.015, N = 14, K = 8, sky = b.edge === 'clouds'
  for (const m of at) { const tx = -m.dz, tz = m.dx, base = pos.length / 3; for (let i = 0; i <= N; i++) { const t = i / N, drop = smooth(0, 0.16, t) * 0.05 + Math.max(0, t - 0.1) ** 1.35 * 1.153, out = -0.5 + 0.94 * Math.min(1, t * 4) ** 0.8 + 0.16 * t, y = top + (floor + 0.05 - top) * drop, half = wide / 2 * (0.98 + 0.12 * t); for (let k = 0; k <= K; k++) { const s = k / K * 2 - 1, bulge = (1 - s * s) * 0.12 * t; pos.push(m.x + m.dx * (out + bulge) + tx * s * half, y, m.z + m.dz * (out + bulge) + tz * s * half); uv.push(s, t, half * 2) } } for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = base + i * (K + 1) + k; idx.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1) } }
  if (!sky) for (const m of at) { const tx = -m.dz, tz = m.dx, base = pos.length / 3, r = wide * 0.95, cx = m.x + m.dx * 0.72, cz = m.z + m.dz * 0.72; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(cx + tx * a * r + m.dx * c * r * 0.62, floor + 0.02, cz + tz * a * r + m.dz * c * r * 0.62); uv.push(a, c, -1) } idx.push(base, base + 1, base + 2, base, base + 2, base + 3) }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('aFall', new BufferAttribute(new Float32Array(uv), 3)); geo.setIndex(idx)
  const lit = { value: new Color() }, mat = new Shader({ name: 'board falls', transparent: true, depthWrite: false, side: 2, flags: { HOT: hot, SKY: sky }, uniforms: { tDice: { value: dice() }, uW1: { value: toColor(p.water[0]) }, uW2: { value: toColor(p.water[1]) }, uFoam: { value: toColor(p.foam ?? '#ffffff') }, uLit: lit }, code: /* wgsl */`#include globals, dice
struct In { position: vec3f, aFall: vec3f }
struct Vary { fall: vec3f }
@vertex fn corner(in: In) -> Vary { var v: Vary; v.fall = in.aFall; v.clip = g.viewProj * vec4f(in.position, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let t = g.time; let q = v.fall.xy; let x = q.x * v.fall.z * 0.5; let y = q.y; var c: vec3f; var a: f32; let run = hills(vec2f(x * 9.0, y * 2.2 - t * 1.9)).r; let s = run * 0.6 + hills(vec2f(x * 24.0 + 7.0, y * 4.0 - t * 3.0)).g * 0.4; let n = hills(q * 3.0 + t * 0.4).b;
  if (v.fall.z < 0.0) { // where it lands
    let e = length(q) + (n - 0.5) * 0.3; let k = fract(e * 3.0 - t * 0.5); c = mix(mix(m.uW2, m.uW1, 0.5), m.uFoam, max(smoothstep(0.0, 0.2, k) * (1.0 - smoothstep(0.35, 0.6, k)) * 0.7, 1.0 - smoothstep(0.2, 0.55, e))); a = (1.0 - smoothstep(0.72, 0.8, e)) * 0.92;
  } else {
    c = mix(m.uW2, m.uW1, 0.35 + 0.5 * s); c = mix(c, m.uFoam, max(smoothstep(0.52, 0.66, s) * (0.35 + 0.5 * y), smoothstep(0.8, 1.0, y + s * 0.18))); c = mix(c, m.uFoam, 0.6 * smoothstep(0.06, 0.0, abs(y - 0.13 + (s - 0.5) * 0.05)));
    a = (1.0 - smoothstep(0.9, 1.0, abs(q.x) + (run - 0.5) * 0.22 * smoothstep(0.1, 0.5, y))) * smoothstep(0.0, 0.1, y) * mix(0.96, 0.8, y);
#if SKY
    a *= 1.0 - smoothstep(0.45, 1.0, y + s * 0.2);
#endif
  }
#if HOT
  return vec4f(c * mix(1.6, 0.9, saturate(y)), a);
#else
  return vec4f(c * m.uLit, a);
#endif
}` })
  const mesh = still(b, new Mesh(geo, mat), 'board falls'); mesh.renderOrder = 1; g.onEnd(() => mat.dispose()); g.frame(() => { const k = 1 - 0.62 * g.sky.now.dark; lit.value.setRGB(k * 0.95, k * 0.98, k) })
  if (g.render.quality.name !== 'low') for (const m of at.slice(0, 2)) (g as any).fx?.('smoke', [m.x + m.dx * 0.6, floor + 0.1, m.z + m.dz * 0.6], { scale: 0.26, color: hot ? '#6a5a58' : '#eef6fa', sfx: false, light: false })
}
/** A table of dark boards under one warm lamp, with the things of whoever made the model. */
export function table(b: Board, things: string[], turned: () => boolean) {
  const g = b.g, F = 90, y = TABLE_Y, [w, d] = b.size, geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array([-F, y, -F, -F, y, F, F, y, -F, F, y, F]), 3)); geo.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); geo.setIndex([0, 1, 2, 2, 1, 3])
  const u = { tDice: { value: dice() }, /** Where the lamp and the candle stand. */ uLampAt: { value: new Vector4(w / 2 + 3, d / 2 + 2, -w / 2 - 3.4, d * 0.1) }, uHalf: { value: new Vector2(w / 2 - 1.6, d / 2 - 1.6) } }
  const m = hook(new MeshStandardMaterial({ roughness: 0.5 }), { name: 'table', uniforms: u, defs: '#include dice', surface: /* wgsl */`
    let p = v.at.xz; let b = p.y / 3.4; let id = floor(b); let f = b - id; let k = dice(vec2f(id, 3)).r; let q = vec2f(p.x * 0.16 + k * 50.0, p.y * 2.4); let grain = hills(q + hills(q * 0.6).g * 1.6).r * 0.6 + hills(q * vec2f(2, 7)).b * 0.4;
    let w = fwidth(b); let seam = smoothstep(0.0, 0.008 + w, f) * (1.0 - smoothstep(0.992 - w, 1.0, f)); let gap = length(max(abs(p) - m.uHalf, vec2f(0))) - 1.6; // dark boards, darker in the gaps between them and under the slab
    let one = p - m.uLampAt.xy; let two = p - m.uLampAt.zw; let pool = 1.5 / (1.0 + dot(one, one) * 0.028) + 0.75 / (1.0 + dot(two, two) * 0.08);
    s.albedo = mix(vec3f(0.15, 0.068, 0.032), vec3f(0.34, 0.17, 0.08), grain) * (0.8 + 0.4 * k) * (0.45 + 0.55 * seam) * (0.42 + 0.58 * smoothstep(0.2, 2.6, gap)) * (0.5 + 0.2 * pool); s.glow += s.albedo * vec3f(1, 0.6, 0.27) * pool * 1.1;` })
  m.name = 'board table'; still(b, new Mesh(geo, m), 'board table').receiveShadow = true; g.onEnd(() => m.dispose())
  // Things stand where every screen has room: behind the board and at its far corners; on upright phones that is another side.
  const spots = (t: boolean): [number, number][] => { const [W, D] = t ? [d, w] : [w, d], q: [number, number][] = [[W / 2 + 2.7, D * 0.36], [-W / 2 - 2.8, D * 0.3], [W * 0.31, D / 2 + 2.6], [-W * 0.3, D / 2 + 2.7], [W / 2 + 2.6, -D * 0.02], [-W / 2 - 2.6, -D * 0.12]]; return t ? q.map(([a, c]) => [c, -a]) : q }
  let was: boolean | undefined, mesh: Mesh | undefined; const lamps = g.render.quality.name === 'low' ? [] : [Object.assign(g.light({ pos: [0, 1, 0], color: '#ffb060', power: 1.6, range: 11, flicker: 0.12 }), { _looks: true })]
  const lay = () => { const t = turned(); if (t === was) return; was = t; const at = spots(t), root = g.model((k) => { k.group(() => {}); things.forEach((n, i) => { const [x, z] = at[i % at.length]; k.group(() => TABLE[n](k)).scale(1.12).turn(0, (t ? Math.PI / 2 : 0) + ((i * 37 % 10) - 5) * 0.09).at(x, y, z) }) }, { shape: 'none', shade: 0.6 }).copy(); mesh?.removeFromParent(); mesh?.geometry.dispose(); mesh = still(b, new Mesh(join(root), sculptMaterial()), 'board things'); mesh.receiveShadow = true; mesh.castShadow = b.g.render.quality.name !== 'low'
    const c = Math.max(0, things.indexOf('candle')), s = at[c % at.length]; lamps[0]?.pos.set(s[0], y + 3.1, s[1]); u.uLampAt.value.set(at[0][0] + Math.sign(at[0][0]), at[0][1], s[0], s[1]) }
  lay(); return lay
}
/** Soft pools of lamplight in the air around lamps, all in one drawing. */
export function halos(b: Board, at: [number, number, number][], color: string) {
  if (!at.length) return; const g = b.g, pos: number[] = [], uv: number[] = [], idx: number[] = []; for (const [x, y, z] of at) { const k = pos.length / 3; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, z); uv.push(a, c) } idx.push(k, k + 1, k + 2, k, k + 2, k + 3) }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('aQ', new BufferAttribute(new Float32Array(uv), 2)); geo.setIndex(idx); const k = { value: 1 }, m = new Shader({ name: 'board halos', transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, uniforms: { uC: { value: toColor(color) }, uK: k }, code: /* wgsl */`#include behind
struct In { position: vec3f, aQ: vec2f }
struct Vary { q: vec2f, far: f32 }
@vertex fn corner(in: In) -> Vary { var v: Vary; v.q = in.aQ; let e = g.view * vec4f(in.position, 1) + vec4f(in.aQ * 0.62, 0.2, 0); v.far = -e.z; v.clip = g.proj * e; return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f { let r = 1.0 - min(1.0, length(v.q)); return vec4f(m.uC * (r * r * r * m.uK * smoothstep(0.0, 0.3, behindDepth(screenUv(v.clip)) - v.far)), 0); }` })
  const mesh = still(b, new Mesh(geo, m), 'board halos'); mesh.frustumCulled = false; mesh.renderOrder = 6; g.onEnd(() => m.dispose()); g.frame(() => { k.value = 0.15 + 0.6 * clamp(g.sky.now.dark) })
}
