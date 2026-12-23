// What stands along a track: barriers, start arch, arrow boards, grandstands with a crowd, lamps, flags, pillars, pads.
import { BufferAttribute, BufferGeometry, Color, InstancedMesh, Matrix4, Mesh, NormalBlending, Object3D, Quaternion, ShaderMaterial, Vector3, type Material, LOD } from 'three'
import type { Game } from '../../game'
import { Rng } from '../../core/math'
import { GLOBAL_PARS, globalUniforms } from '../../render/chunks'
import { atDetail, egg, lathe, LIGHT, paintMaterial, plate, quad, rbox, Shop, tube, warp, type P3 } from '../../kit/garage/bodyshop'
import type { StyleDef } from './style'

const FLAT: P3 = [-Math.PI / 2, 0, 0], _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(1, 1, 1), Y = new Vector3(0, 1, 0)
/** Where copies stand: place, heading, size, colour. */
export interface Spot { x: number; y: number; z: number; yaw: number; s?: number; sy?: number; color?: string; tilt?: Quaternion }

/** Builds and places everything beside one track. All of it shares two materials in the style's colours. */
export class Furniture {
  readonly root = new Object3D(); private mats: Record<string, Material> = {}
  constructor(readonly g: Game, readonly style: StyleDef) { this.root.name = 'track furniture' }
  mat(kind: 'paint' | 'crowd' | 'flag' = 'paint') { return this.mats[kind] ??= paintMaterial(this.g, this.style.trim[0], this.style.trim[1], { plain: true, hop: kind === 'crowd', wave: kind === 'flag' }) }
  /** Makes geometry with the body shop. */
  shape(make: (s: Shop) => void, detail = 0.6): BufferGeometry { return atDetail(this.g.render.quality.name === 'low' ? detail * 0.75 : detail, () => { const s = new Shop(); make(s); const g = s.geometry(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); return g }) }
  /** Many copies in few draw calls: cut into stretches, so that those out of sight cost nothing. far: a simpler shape for stretches that are not near, where nobody sees its shadow either. */
  many(geo: BufferGeometry, spots: Spot[], o: { mat?: 'paint' | 'crowd' | 'flag'; shadow?: boolean; chunk?: number; far?: BufferGeometry } = {}) {
    if (!spots.length) return; const low = this.g.render.quality.name === 'low', size = o.chunk ?? (o.far ? 45 : low ? 140 : 90), cells = new Map<string, Spot[]>(); for (const s of spots) { const k = `${Math.floor(s.x / size)},${Math.floor(s.z / size)}`; let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(s) }
    // A few light copies are not worth cutting up. On a weak device small things throw no shadow.
    const tris = (geo.index?.count ?? geo.attributes.position.count) / 3, groups = spots.length < 24 && spots.length * tris < (low ? 3000 : 1500) ? [spots] : [...cells.values()]; if (!geo.boundingSphere) geo.computeBoundingSphere()
    const casts = o.shadow !== false && !(low && geo.boundingSphere!.radius * Math.max(...spots.map((s) => s.s ?? 1)) < 1)
    for (const l of groups) {
      const x = o.far ? l.reduce((a, s) => a + s.x, 0) / l.length : 0, z = o.far ? l.reduce((a, s) => a + s.z, 0) / l.length : 0, y = o.far ? l[0].y : 0, colored = l.some((s) => s.color)
      const put = (geo: BufferGeometry, shadow: boolean) => { const m = new InstancedMesh(geo, this.mat(o.mat), l.length); m.castShadow = shadow; m.receiveShadow = o.mat !== 'flag'; m.userData.noCollide = true; l.forEach((s, i) => { _q.setFromAxisAngle(Y, s.yaw); if (s.tilt) _q.premultiply(s.tilt); const k = s.s ?? 1; m.setMatrixAt(i, _m.compose(_p.set(s.x - x, s.y - y, s.z - z), _q, _s.set(k, (s.sy ?? 1) * k, k))); if (colored) m.setColorAt(i, new Color(s.color ?? '#ffffff')) }); m.computeBoundingSphere(); m.matrixAutoUpdate = false; return m }
      if (!o.far) { this.root.add(put(geo, casts)); continue }
      const near = put(geo, casts), lod = new LOD(); lod.position.set(x, y, z); lod.addLevel(near, 0); lod.addLevel(put(o.far, false), near.boundingSphere!.radius + (this.g.render.quality.name === 'high' || this.g.render.quality.name === 'ultra' ? 38 : 16), 0.1); this.root.add(lod)
    }
  }
  one(geo: BufferGeometry, at: Spot, o: { mat?: 'paint' | 'crowd' | 'flag'; shadow?: boolean } = {}) { const m = new Mesh(geo, this.mat(o.mat)); m.position.set(at.x, at.y, at.z); m.rotation.y = at.yaw; m.castShadow = o.shadow !== false; m.receiveShadow = true; m.userData.noCollide = true; this.root.add(m); return m }

  // ---- pieces ----
  tyreStack(far = false) { return this.shape((s) => { for (let k = 0; k < 3; k++) s.put(lathe(far ? [[0.385, -0.125], [0.385, 0.125], [0.2, 0.125]] : [[0.17, -0.12], [0.33, -0.125], [0.385, 0], [0.33, 0.125], [0.17, 0.12]], far ? 7 : 13, 2), k === 1 ? 'own' : 'rubber', { at: [0, 0.14 + k * 0.27, 0], rot: FLAT }) }) }
  bale() { return this.shape((s) => { s.put(rbox(0.75, 0.62, 1.25, 0.09, 2), { c: '#d9b45c', r: 0.95 }, { at: [0, 0.31, 0] }); for (const z of [-0.3, 0.3]) s.put(rbox(0.77, 0.64, 0.035, 0.01), { c: '#b0402c', r: 0.8 }, { at: [0, 0.31, z] }) }) }
  boulder(seed: number) { const r = new Rng(`rock${seed}`), a = r.range(0, 9), c = this.style.deck; return this.shape((s) => s.put(warp(egg(0.62, 0.5, 0.7, { seg: 13 }), (x, y, z) => { const k = 1 + 0.16 * Math.sin(x * 6 + a) + 0.13 * Math.sin(y * 7 + z * 5 + a * 2) + 0.1 * Math.sin(z * 8 - a); return [x * k, Math.max(-0.12, y * k) + 0.24, z * k] }), { c, r: 0.95 })) }
  blockPiece() { return this.shape((s) => { s.put(rbox(0.5, 0.62, 1.86, 0.07), 'own', { at: [0, 0.31, 0] }); for (const z of [-0.62, 0, 0.62]) s.put(lathe([[0.15, 0], [0.145, 0.085], [0, 0.09]], 12), 'own', { at: [0, 0.61, z], rot: FLAT }) }) }
  post(kind: 'rail' | 'fence' | 'rope') { return this.shape((s) => { if (kind === 'rail') { s.put(rbox(0.1, 0.8, 0.14, 0.02), 'steel', { at: [0.1, 0.4, 0] }) } else if (kind === 'fence') { s.put(rbox(0.13, 1.0, 0.13, 0.03), { c: '#8c6239', r: 0.85 }, { at: [0.03, 0.5, 0] }); s.put(rbox(0.16, 0.05, 0.16, 0.02), 'accent', { at: [0.03, 1.01, 0] }) } else { s.put(tube([[0, 0, 0], [0, 0.75, 0]], 0.06, { seg: 8 }), 'wood'); s.put(egg(0.085, 0.085, 0.085, { seg: 10 }), 'paint', { at: [0, 0.78, 0] }) } }) }
  /** A pillar one metre high, stretched to fit. */
  pillar() { return this.shape((s) => { s.put(rbox(1.1, 1, 1.5, 0.12, 2), { c: this.style.deck, r: 0.85 }, { at: [0, 0.5, 0] }) }) }
  /** Boards with arrows for sharp corners, pointing to the right. */
  arrowBoard() {
    return this.shape((s) => {
      for (const x of [-0.62, 0.62]) s.put(rbox(0.09, 1.5, 0.09, 0.02), 'dark', { at: [x, 0.6, -0.06] }); s.put(rbox(1.9, 1.15, 0.09, 0.05, 2), 'white', { at: [0, 1.25, 0] }); s.put(rbox(1.98, 1.23, 0.06, 0.05, 2), 'paint', { at: [0, 1.25, -0.03] })
      for (const x of [-0.42, 0.2]) s.put(plate([[x - 0.2, 0.42], [x + 0.06, 0.42], [x + 0.42, 0], [x + 0.06, -0.42], [x - 0.2, -0.42], [x + 0.16, 0]], 0.03, 0.008), this.style.glow ? 'glow' : 'paint', { at: [0, 1.25, 0.05] })
    })
  }
  /** The arch over the start line: w is the clear width. */
  arch(w: number) {
    const h = w / 2 + 1.1, glow = !!this.style.glow
    return this.shape((s) => {
      for (const m of [1, -1]) { s.put(rbox(0.8, 5.6, 0.8, 0.12, 2), 'paint', { at: [m * h, 2.8, 0] }); s.put(rbox(1.15, 0.5, 1.15, 0.12, 2), 'white', { at: [m * h, 0.25, 0] }); for (let k = 0; k < 3; k++) s.put(rbox(0.82, 0.42, 0.82, 0.12, 2), glow ? 'glow' : 'white', { at: [m * h, 1.5 + k * 1.3, 0] }) }
      s.put(rbox(h * 2 + 1.5, 1.7, 0.7, 0.16, 3), 'paint', { at: [0, 6.1, 0] }); s.put(rbox(h * 2 + 1.7, 0.14, 0.86, 0.05), glow ? 'glow' : 'white', { at: [0, 6.98, 0] }); s.put(rbox(h * 2 + 1.7, 0.14, 0.86, 0.05), glow ? 'glow' : 'white', { at: [0, 5.22, 0] })
      // a chequered band on both faces
      const n = Math.floor((h * 2 + 0.7) / 0.4), at0 = -n * 0.2; for (const f of [1, -1]) for (let r = 0; r < 3; r++) for (let k = 0; k < n; k++) s.put(quad(0.4, 0.4), (r + k) % 2 ? 'black' : 'white', { at: [at0 + 0.2 + k * 0.4, 5.7 + r * 0.4, f * 0.356], rot: [0, f > 0 ? 0 : Math.PI, 0] })
      for (const m of [1, -1]) { s.put(tube([[m * h, 7.0, 0], [m * h, 8.6, 0]], 0.05, { seg: 8 }), 'white'); s.put(egg(0.12, 0.12, 0.12, { seg: 10 }), 'gold', { at: [m * h, 8.65, 0] }) }
      // the start lights hang under the beam
      s.put(rbox(2.7, 0.62, 0.3, 0.08, 2), 'black', { at: [0, 4.8, 0] }); for (const x of [-0.85, 0, 0.85]) s.put(tube([[x, 5.2, 0], [x, 5.0, 0]], 0.04, { seg: 6 }), 'dark')
    }, 0.75)
  }
  /** One lamp of the start lights, a glowing disc. */
  startLamp() { return this.shape((s) => { s.put(lathe([[0.235, -0.03], [0.25, 0.05], [0.21, 0.09], [0.2, 0.03]], 20), 'dark'); s.put(egg(0.2, 0.2, 0.07, { seg: 16 }), { c: '#ffffff', r: 0.3, g: 0.0, k: 1, slot: 2 }) }, 0.9) }
  flag() { return this.shape((s) => { s.put(tube([[0, 0, 0], [0, 4.2, 0]], 0.045, { seg: 7 }), 'white'); s.put(egg(0.09, 0.09, 0.09, { seg: 8 }), 'gold', { at: [0, 4.25, 0] }); const g = { p: [] as number[], n: [] as number[], i: [] as number[] }; for (const f of [1, -1]) { const b = g.p.length / 3; for (let y = 0; y <= 3; y++) for (let x = 0; x <= 8; x++) { g.p.push(0.05 + x * 0.21, 2.95 + y * 0.36, 0); g.n.push(0, 0, f) } for (let y = 0; y < 3; y++) for (let x = 0; x < 8; x++) { const a = b + y * 9 + x, c = a + 9; f > 0 ? g.i.push(a, a + 1, c, a + 1, c + 1, c) : g.i.push(a, c, a + 1, a + 1, c, c + 1) } } s.put(g, 'own') }) }
  lamp(kind: NonNullable<StyleDef['lamps']>) {
    return this.shape((s) => {
      if (kind === 'post') { s.put(tube([[0, 0, 0], [0, 4.6, 0], [0, 5.5, 0.55], [0, 5.6, 1.7]], [0.1, 0.07, 0.06, 0.05], { seg: 8 }), 'dark'); s.put(rbox(0.34, 0.12, 0.8, 0.05, 2), 'dark', { at: [0, 5.58, 1.9] }); s.put(rbox(0.26, 0.05, 0.66, 0.02), 'lamp', { at: [0, 5.51, 1.9] }); s.put(rbox(0.36, 0.3, 0.36, 0.06), 'dark', { at: [0, 0.15, 0] }) }
      else if (kind === 'neon') { s.put(rbox(0.3, 4.4, 0.3, 0.06, 2), 'dark', { at: [0, 2.2, 0] }); s.put(rbox(0.09, 4.0, 0.34, 0.03), 'glow', { at: [0, 2.3, 0] }); s.put(rbox(0.5, 0.12, 0.5, 0.05), 'glow', { at: [0, 4.5, 0] }) }
      else if (kind === 'stake') { s.put(tube([[0, -0.3, 0], [0, 2.0, 0]], 0.055, { seg: 8 }), 'white'); for (const y of [0.35, 0.95, 1.55]) s.put(tube([[0, y, 0], [0, y + 0.32, 0]], 0.062, { seg: 8, open: true }), 'paint'); s.put(egg(0.075, 0.075, 0.075, { seg: 10 }), 'lamp', { at: [0, 2.05, 0] }) }
      else if (kind === 'torch') { s.put(tube([[0, 0, 0], [0.03, 2.0, 0]], [0.085, 0.065], { seg: 8 }), 'wood'); s.put(lathe([[0.07, 0], [0.18, 0.3], [0.2, 0.34], [0.16, 0.3], [0, 0.28]], 12), 'iron', { at: [0.03, 1.95, 0], rot: FLAT }); s.put(warp(egg(0.14, 0.3, 0.14, { seg: 10 }), (x, y, z) => { const k = y > 0 ? 1 - y * 2.4 : 1; return [x * k, y, z * k] }), { c: '#ff9a2e', r: 0.5, g: 3.6 }, { at: [0.03, 2.42, 0] }) }
      else { const pts: P3[] = [[0, 0, 0], [0, 3.0, 0], [0, 3.7, 0.25], [0, 3.85, 0.75], [0, 3.6, 1.2], [0, 3.2, 1.3]]; s.put(tube(pts, 0.16, { seg: 10 }), 'white'); for (let k = 0; k < 7; k++) s.put(tube([[0, 0.3 + k * 0.45, 0], [0, 0.52 + k * 0.45, 0]], 0.168, { seg: 10, open: true }), 'paint'); s.put(egg(0.24, 0.24, 0.24, { seg: 12 }), 'lamp', { at: [0, 2.95, 1.3] }) }
    })
  }
  /** A stand 9 m wide with five rows, facing +z. */
  stand() {
    return this.shape((s) => {
      for (let k = 0; k < 5; k++) { s.put(rbox(9, 0.5 + k * 0.62, 0.95, 0.04), { c: '#b9bcc4', r: 0.85 }, { at: [0, (0.5 + k * 0.62) / 2, -k * 0.92] }); s.put(rbox(8.9, 0.09, 0.42, 0.03), k % 2 ? 'accent' : 'paint', { at: [0, 0.56 + k * 0.62, -k * 0.92 - 0.12] }) }
      for (const x of [-4.4, 0, 4.4]) s.put(tube([[x, 0, -4.5], [x, 5.6, -4.4], [x, 5.9, -3.6]], 0.09, { seg: 8 }), 'white'); s.put(warp(rbox(9.7, 0.12, 6.0, 0.05), (x, y, z) => [x, y + z * 0.13 - z * z * 0.012, z]), 'paint', { at: [0, 5.75, -1.9] }); for (let k = -4; k <= 4; k += 2) s.put(warp(rbox(1.05, 0.13, 6.04, 0.03), (x, y, z) => [x, y + z * 0.13 - z * z * 0.012, z]), 'accent', { at: [k * 1.05, 5.76, -1.9] }); s.put(rbox(9, 0.85, 0.08, 0.03), 'paint', { at: [0, 0.62, 0.52] }); s.put(rbox(9.05, 0.1, 0.12, 0.03), 'white', { at: [0, 1.06, 0.52] })
    })
  }
  person(far = false) { return this.shape((s) => { if (far) { s.put(egg(0.2, 0.36, 0.15, { seg: 5 }), 'own', { at: [0, 0.4, 0] }); s.put(egg(0.13, 0.15, 0.13, { seg: 5 }), 'skin', { at: [0, 0.84, 0] }); return } s.put(warp(egg(0.19, 0.34, 0.15, { seg: 9 }), (x, y, z) => [x * (1 + y * 0.35), y, z]), 'own', { at: [0, 0.36, 0] }); s.put(egg(0.125, 0.14, 0.125, { seg: 9 }), 'skin', { at: [0, 0.82, 0] }); s.put(egg(0.13, 0.13, 0.132, { seg: 9, lat: [0.03, 0.25] }), { c: '#4a3326', r: 0.8 }, { at: [0, 0.83, -0.01] }); for (const m of [1, -1]) s.put(tube([[m * 0.17, 0.56, 0], [m * 0.3, 0.72, 0.04], [m * 0.27, 0.98, 0.06]], 0.045, { seg: 5, steps: 2 }), 'own') }, 0.5) }
  /** A board with arrows that run to its right, or with back to its left: they always point the way the race goes. */
  banner(back = false) { const d = back ? -1 : 1, way = (l: [number, number][]) => back ? l.map(([x, y]) => [-x, y] as [number, number]).reverse() : l; return this.shape((s) => { s.put(rbox(5, 0.95, 0.07, 0.03), 'paint', { at: [0, 0.55, 0] }); s.put(rbox(4.84, 0.56, 0.09, 0.02), 'white', { at: [0, 0.55, 0] }); for (let k = 0; k < 9; k++) s.put(plate(way([[-0.12, -0.2], [0.05, -0.2], [0.2, 0], [0.05, 0.2], [-0.12, 0.2], [0.03, 0]]), 0.02, 0.004), k % 2 ? 'accent' : 'paint', { at: [d * (-2.0 + k * 0.5), 0.55, 0.05] }) }) }
  cone() { return this.shape((s) => { s.put(rbox(0.44, 0.05, 0.44, 0.02), { c: '#ff6a1a', r: 0.6 }, { at: [0, 0.025, 0] }); s.put(lathe([[0.15, 0.04], [0.05, 0.62], [0.03, 0.66], [0, 0.66]], 14), { c: '#ff6a1a', r: 0.55 }, { rot: FLAT }); s.put(lathe([[0.121, 0.22], [0.086, 0.4]], 14), 'white', { rot: FLAT, scale: 1.02 }) }) }
}

/** A strip that glows and runs forward along the road: boost pads. Built in world space, so it lies on hills and banks. */
export function padMaterial(color: string, color2: string) {
  return new ShaderMaterial({ name: 'pad', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, blending: NormalBlending, uniforms: { ...globalUniforms(), c1: { value: new Color(color) }, c2: { value: new Color(color2) } },
    vertexShader: /* glsl */`varying vec2 vQ; varying vec3 vW; void main() { vQ = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`${GLOBAL_PARS} varying vec2 vQ; varying vec3 vW; uniform vec3 c1, c2; void main() { float x = abs( vQ.x - 0.5 ) * 2.0, e = fwidth( vQ.x ) * 2.0 + 0.01; float ch = fract( vQ.y * 4.0 + x * 0.55 - gTime * 2.6 ), on = smoothstep( 0.0, 0.06, ch ) * ( 1.0 - smoothstep( 0.5, 0.56, ch ) ); float edge = smoothstep( 0.86 - e, 0.86, x ), fade = ( 1.0 - smoothstep( 0.98 - e, 0.98, x ) ) * smoothstep( 0.0, 0.03, vQ.y ) * ( 1.0 - smoothstep( 0.97, 1.0, vQ.y ) );
      vec3 c = mix( c1 * 0.35, mix( c1, c2, vQ.y ) * 2.6, on ); c = mix( c, c2 * 2.8, edge ); vec4 air = gecoAir( vW, cameraPosition ); gl_FragColor = vec4( mix( c, air.rgb, air.a ), fade * 0.94 ); }` })
}
export const beamMaterial = (color: string) => new ShaderMaterial({ name: 'lightwall', ...LIGHT, side: 2, uniforms: { ...globalUniforms(), c: { value: new Color(color) } }, vertexShader: 'varying vec2 vQ; varying vec3 vW; void main() { vQ = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }', fragmentShader: `${GLOBAL_PARS} varying vec2 vQ; varying vec3 vW; uniform vec3 c; void main() { float t = vQ.y, l = 0.5 + 0.5 * sin( vQ.x * 0.6 - gTime * 5.0 ), rail = exp( - pow( ( t - 0.97 ) / 0.035, 2.0 ) ) * 3.2 + exp( - pow( ( t - 0.02 ) / 0.03, 2.0 ) ) * 1.6; float a = ( 1.0 - t ) * 0.1 + rail + step( 0.94, fract( vQ.x / 3.0 ) ) * 0.22; vec4 air = gecoAir( vW, cameraPosition ); gl_FragColor = vec4( c * a * ( 0.75 + 0.25 * l ) * ( 1.0 - air.a ), 1.0 ); }` })
/** Gives back everything under an object to the graphics card. */
export const scrap = (o: Object3D) => o.traverse((x: any) => { if (x.isMesh) { x.geometry.dispose(); for (const m of [x.material].flat()) m.dispose(); x.dispose?.() } })
/** A band of quads from rows of points. */
export function strip(rows: P3[][], uvs?: [number, number][][]): BufferGeometry {
  const C = rows[0].length, p = new Float32Array(rows.length * C * 3), t = new Float32Array(rows.length * C * 2), i: number[] = []; rows.forEach((r, a) => r.forEach((q, b) => { p.set(q, (a * C + b) * 3); if (uvs) t.set(uvs[a][b], (a * C + b) * 2) }))
  for (let a = 0; a < rows.length - 1; a++) for (let b = 0; b < C - 1; b++) { const x = a * C + b, y = x + C; i.push(x, y, x + 1, x + 1, y, y + 1) } const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('uv', new BufferAttribute(t, 2)); g.setIndex(i); g.computeVertexNormals(); g.computeBoundingSphere(); return g
}
