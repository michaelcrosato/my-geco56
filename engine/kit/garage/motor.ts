// The realistic vehicles of the library: one mesh with bones for each, lacquer of any colour, wear and fire by a number, lamps that light.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, AdditiveBlending, DoubleSide, FrontSide, Mesh, MeshPhysicalMaterial, Object3D, ShaderChunk, ShaderMaterial, Skeleton, SkinnedMesh, Bone, Sphere, Vector2, Vector3, type Material } from 'three'
import type { Game } from '../../game'
import { fail, suggest } from '../../core/errors'
import { clamp, toColor, type Tint } from '../../core/math'
import type { ModelData } from '../../core/assets'
import { standing, type Entity } from '../../core/entity'
import type { Lamp } from '../../render/renderer'
import { AIR_GLSL, AIR_PARS, GLOBALS, ownPaint } from '../../render/chunks'
import { worldNoise } from '../../world/bake'
import { Prop, type PropOptions } from '../../world/props'
import type { Part } from '../../render/batch'
import type { VehicleRig } from './model'

/** Which lamps of a vehicle are on. */
export interface MotorLights {
  /** Head lamps, with their beams. */
  head?: boolean
  /** Red ones at the back, and the ones on the number plate and dashboard. */
  tail?: boolean
  brake?: boolean
  /** Indicators. */
  left?: boolean
  right?: boolean
  /** Both indicators at once. */
  hazard?: boolean
  /** White ones for going backwards. */
  back?: boolean
  /** Turning lights of police, ambulance and tractors. */
  alarm?: boolean
  /** Search lights on the roof or on a mast. */
  work?: boolean
}
/** Lamps by number, as pipeline/motors/fit.mjs writes them. */
const LAMPS = { head: 1, tail: 2, brake: 3, left: 4, right: 5, back: 6, blue: 7, red: 8, dash: 9, work: 10, sign: 11 } as const, COUNT = 16
interface MotorMeta { kind: string; sound?: string; tune?: Record<string, number>; lamps: Partial<Record<keyof typeof LAMPS, [number, number, number][]>>; steer?: { at: [number, number, number]; tilt: number }; seat?: [number, number, number]; eye?: [number, number, number]; pose?: string; hinges: Record<string, ['x' | 'y' | 'z', number]>; exhaust?: [number, number, number]; boxes: [number, number, number, number, number, number][]; spin?: { part: string; axis: 'x' | 'y' | 'z'; speed: number }[]; wash?: number; alarm?: string }

interface Shape { solid: BufferGeometry[]; glass: BufferGeometry[]; bones: { name: string; at: Vector3; parent?: string }[]; meta: MotorMeta; size: Vector3 }
const shapes = new WeakMap<ModelData, Shape>()
/** Joins the parts of a library vehicle into one mesh with bones for the body and one for its glass. */
function shapeOf(md: ModelData): Shape {
  let s = shapes.get(md); if (s) return s
  const root = md.root, meta = md.meta.motor as MotorMeta; root.updateMatrixWorld(true); const bones: Shape['bones'] = [{ name: 'body', at: new Vector3() }], parts: string[] = md.meta.parts ?? []
  for (const p of parts) { const o = root.getObjectByName(p)!, up = o.parent && parts.includes(o.parent.name) ? o.parent.name : /^(wheel|track)/.test(p) ? undefined : 'body'; bones.push({ name: p, at: o.getWorldPosition(new Vector3()), parent: up }) }
  const made: Record<string, BufferGeometry[]> = {}
  for (const kind of ['solid', 'glass']) {
    const list: { m: Mesh; bone: number; lods: (BufferGeometry | undefined)[] }[] = []; root.traverse((o) => { const m = o as Mesh; if (!m.isMesh || /_lod\d$/.test(m.name) || (m.material as Material).name.replace(/ both$/, '') !== `motors/${kind}`) return; list.push({ m, bone: Math.max(0, bones.findIndex((b) => b.name === m.parent!.name)), lods: [1, 2].map((k) => (root.getObjectByName(`${m.name}_lod${k}`) as Mesh | undefined)?.geometry) }) })
    let n = 0; for (const x of list) n += x.m.geometry.attributes.position.count
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Uint8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), idx: number[][] = [[], [], []], v = new Vector3(); let at = 0
    for (const { m, bone, lods } of list) {
      const a = m.geometry.attributes, c = a.position.count; for (let i = 0; i < c; i++) { const k = at + i; v.fromBufferAttribute(a.position as any, i).applyMatrix4(m.matrixWorld).toArray(pos, k * 3); v.fromBufferAttribute(a.normal as any, i).normalize().toArray(nor, k * 3); uv[k * 2] = a.uv.getX(i); uv[k * 2 + 1] = a.uv.getY(i); if (a.color) { col[k * 4] = a.color.getX(i) * 255.5; col[k * 4 + 1] = a.color.getY(i) * 255.5; col[k * 4 + 2] = a.color.getZ(i) * 255.5 } else col[k * 4] = 255; col[k * 4 + 3] = bone; si[k * 4] = bone; sw[k * 4] = 255 }
      ;[m.geometry, ...lods].forEach((g, l) => { const ix = g?.index; if (ix) for (let i = 0; i < ix.count; i += 3) { const [p, q, r] = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (p !== q && q !== r) idx[l].push(p + at, q + at, r + at) } }); at += c
    }
    const attr = { position: new BufferAttribute(pos, 3), normal: new BufferAttribute(nor, 3), uv: new BufferAttribute(uv, 2), color: new BufferAttribute(col, 4, true), skinIndex: new BufferAttribute(si, 4), skinWeight: new BufferAttribute(sw, 4, true) }
    made[kind] = idx.map((ix) => { const g = new BufferGeometry(); for (const [k, a] of Object.entries(attr)) g.setAttribute(k, a); g.setIndex(n < 65536 ? new BufferAttribute(Uint16Array.from(ix), 1) : new BufferAttribute(Uint32Array.from(ix), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g })
  }
  shapes.set(md, s = { solid: made.solid, glass: made.glass, bones, meta, size: new Vector3(...md.meta.size!) }); return s
}

// ---- its surface
const NOISE = /* glsl */`uniform sampler2D uNoise; uniform float uWear, uBurnt, uLamp[ ${COUNT} ]; uniform vec3 uPaint, uPaint2; uniform vec2 uSeed; uniform float uBelt; varying vec3 vRest, vRestN; varying vec4 vMark;
vec2 mBelt( vec2 q ) { if ( uBelt == 0.0 || q.x > 0.125 || q.y < 0.75 || q.y > 0.875 ) return q; return vec2( q.x, 0.75 + 0.0625 * fract( ( q.y - 0.75 ) * 16.0 + uBelt ) ); } // the pads of a track run round
vec2 mNoise( vec2 q ) { return ( texture2D( uNoise, q ).rg - 0.5 ) * 1.8 + 0.5; }
vec2 mPlace() { vec3 a = abs( vRestN ); return ( a.y > 0.62 ? vRest.xz : a.x > a.z ? vRest.zy : vRest.xy + 3.7 ) + uSeed; }`
const VERT = /* glsl */`attribute vec4 color; varying vec3 vRest, vRestN; varying vec4 vMark; uniform float uWear, uBurnt; uniform vec2 uSeed;`
const VERT_MAIN = /* glsl */`vRest = position; vRestN = normal; vMark = color;
  { float dent = max( 0.0, sin( position.z * 2.7 + uSeed.x * 9.0 ) * sin( position.y * 4.1 + uSeed.y * 7.0 ) * sin( position.x * 3.1 + uSeed.x * 5.0 + 1.2 ) ); dent *= dent; if ( color.a < 0.002 || uBurnt > 0.0 ) transformed -= normal * dent * ( smoothstep( 0.35, 1.0, uWear ) * 0.05 + uBurnt * 0.06 ); }`
const patch = (m: MeshPhysicalMaterial, glass: boolean) => {
  m.onBeforeCompile = function (this: any, sh: any) {
    Object.assign(sh.uniforms, GLOBALS, ownPaint(this), this.userData.motor)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN)
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE)
    if (glass) f = f.replace('#include <color_fragment>', /* glsl */`
      vec2 mq = mPlace(); float ma = mNoise( mq * 0.31 ).x * 0.6 + mNoise( mq * 1.7 ).y * 0.4, mLit = uLamp[ int( vMark.g * 15.94 ) ]; float film = uWear * smoothstep( 0.25, 0.85, ma + uWear * 0.25 );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.17, 0.125 ), film ); diffuseColor.a = mix( diffuseColor.a, 0.86, film * 0.85 ); if ( vMark.g > 0.06 ) diffuseColor.a = mix( 0.12, 0.6, film );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( roughness, 0.7, film );').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3( 1.0, 0.9, 0.72 ) * mLit * 1.4;')
      .replace('#include <premultiplied_alpha_fragment>', /* glsl */`{ vec3 shine = min( reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance, gl_FragColor.rgb ); gl_FragColor.rgb = ( gl_FragColor.rgb - shine ) * gl_FragColor.a + shine; }`)
    else f = f.replace('#include <map_fragment>', 'diffuseColor *= texture2D( map, mBelt( vMapUv ) );').replace('#include <normal_fragment_maps>', ShaderChunk.normal_fragment_maps.replace(/vNormalMapUv \)/g, 'mBelt( vNormalMapUv ) )')).replace('#include <color_fragment>', /* glsl */`
      vec3 mk = texture2D( roughnessMap, vRoughnessMapUv ).rgb; float pk = smoothstep( 0.22, 0.42, mk.r ), mRust = 0.0, mDirt = 0.0, mAo = vMark.r; vec3 lampColor = diffuseColor.rgb; int mId = int( vMark.g * 15.94 );
      diffuseColor.rgb *= mix( vec3( 1.0 ), mix( uPaint2, uPaint, smoothstep( 0.6, 0.9, mk.r ) ), pk );
      float bare = 0.0; if ( uWear + uBurnt > 0.0 ) {
        vec2 mq = mPlace(); vec2 na = mNoise( mq * 0.13 ), nb = mNoise( mq * 0.57 + 0.3 ), nc = mNoise( mq * 2.3 + 0.7 ), nd = mNoise( mat2( 0.8, 0.6, -0.6, 0.8 ) * mq * 5.3 ); float w = uWear, big = na.x * 0.6 + nb.y * 0.4, fine = nc.x * 0.6 + nd.y * 0.4, up = saturate( vRestN.y ), low = smoothstep( 0.95, 0.12, vRest.y + ( big - 0.5 ) * 0.9 );
        float lum = dot( diffuseColor.rgb, vec3( 0.25, 0.65, 0.1 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( lum ), diffuseColor.rgb, 0.55 ) * 0.86 + 0.025, pk * w * ( 0.35 + 0.65 * smoothstep( 0.35, 0.7, big ) ) );
        bare = smoothstep( 0.0, 0.035, nd.x * 0.2 + nc.y * 0.4 + nb.x * 0.4 + vMark.b * 0.14 - 0.9 + w * 0.2 ) * max( pk, 0.6 * step( 0.5, mk.b ) );
        mRust = max( pk, step( 0.5, mk.b ) * 0.9 ) * smoothstep( 0.0, 0.09, fine * 0.55 + nb.x * 0.45 + vMark.b * 0.15 + low * 0.14 - 1.13 + w * 0.5 ) * smoothstep( 0.12, 0.4, w );
        float run = mNoise( vec2( mq.x * 2.1, mq.y * 0.09 ) ).x; mDirt = saturate( w * ( low * ( 0.45 + 0.75 * fine ) * 1.15 + up * 0.5 * smoothstep( 0.35, 0.75, big ) + ( 1.0 - up ) * 0.4 * smoothstep( 0.55, 0.8, run ) + ( 1.0 - mAo ) * 0.35 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.31, 0.3, 0.28 ), bare * 0.8 * smoothstep( 0.2, 0.5, w ) );
        vec3 rusty = mix( vec3( 0.21, 0.075, 0.024 ), vec3( 0.06, 0.028, 0.016 ), nc.y ) * ( 0.7 + 0.6 * nd.x ); diffuseColor.rgb = mix( diffuseColor.rgb, rusty, mRust );
        diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.115, 0.086, 0.056 ), vec3( 0.2, 0.165, 0.12 ), up * 0.6 + nc.x * 0.4 ), mDirt * 0.88 );
        if ( uBurnt > 0.0 ) { float ash = smoothstep( 0.35, 0.75, big + ( nc.x - 0.5 ) * 0.5 ); vec3 b = mix( mix( vec3( 0.014 ), rusty * 1.5, ash ), vec3( 0.23, 0.2, 0.18 ), 0.55 * smoothstep( 0.62, 0.85, nb.x * 0.7 + nd.x * 0.3 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, b, uBurnt ); mRust = max( mRust, uBurnt ); }
      }
      diffuseColor.rgb *= mix( 1.0, mAo, 0.45 );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( roughness * mk.g, 0.55, bare * 0.5 ), 0.93, max( mRust, mDirt ) );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * mk.b * ( 1.0 - max( mRust, mDirt ) );')
      .replace('#include <emissivemap_fragment>', 'if ( mId > 0 ) totalEmissiveRadiance += ( lampColor + lampColor * lampColor ) * uLamp[ mId ] * ( 1.0 - uBurnt );')
      .replace('#include <lights_physical_fragment>', /* glsl */`#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= max( pk, step( 0.5, float( mId ) ) ) * ( 1.0 - max( mRust, mDirt * 0.95 ) ) * ( 1.0 - 0.55 * uWear ); material.clearcoatRoughness = max( material.clearcoatRoughness, 0.32 * uWear );
      #endif`).replace('#include <aomap_fragment>', /* glsl */`{ float mDown = 0.8 * smoothstep( 0.05, -0.35, inverseTransformDirection( reflect( - normalize( vViewPosition ), normal ), viewMatrix ).y ); vec3 mGrey = vec3( 0.25, 0.65, 0.1 ); reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, vec3( dot( reflectedLight.indirectSpecular, mGrey ) ), mDown ); /* the road it stands on, not the meadow of the sky */
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect = mix( clearcoatSpecularIndirect, vec3( dot( clearcoatSpecularIndirect, mGrey ) ), mDown );
      #endif
      } reflectedLight.indirectDiffuse *= mAo; reflectedLight.indirectSpecular *= mAo * mAo;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= smoothstep( 0.1, 0.8, mAo );
      #endif`)
    sh.fragmentShader = f
  }
  m.customProgramCacheKey = () => glass ? 'motor glass' : 'motor'
}
export interface MotorLook { color?: Tint; accent?: Tint; wear?: number; wreck?: boolean; lights?: boolean | MotorLights; seed?: number }
const PAINTS = ['#7d1f1c', '#23405f', '#c9c6ba', '#4a5347', '#8c8f91', '#2a2d30', '#b59b62', '#5f2a1c', '#e2e2dd', '#35586a', '#6b6a3c', '#a8431f'], OWN: Record<string, [string, string?]> = { real_police_car: ['#f0f1f0', '#101418'], real_ambulance: ['#eeeeea', '#d2450f'], real_jeep: ['#474a31'], real_bus: ['#d9cfb4', '#8c2a20'], real_tractor: ['#a62a1c', '#d8d2c0'], real_forklift: ['#d8901a', '#26282a'], real_snowcat: ['#c2321c', '#e6e2d4'], real_helicopter: ['#e4e4de', '#a02a1c'], real_boat: ['#e9e8e2', '#1f4a63'], real_motorbike: ['#1d2f4c', '#c9c9c4'] }
/** Paint, wear and lamps of one vehicle, or of a batch of equal ones. */
export class Skin {
  readonly solid: MeshPhysicalMaterial; readonly glass: MeshPhysicalMaterial; lights: MotorLights = {}
  readonly u = { uNoise: { value: null as any }, uWear: { value: 0 }, uBelt: { value: 0 }, uBurnt: { value: 0 }, uPaint: { value: new Color() }, uPaint2: { value: new Color() }, uSeed: { value: new Vector2() }, uLamp: { value: new Float32Array(COUNT) } }
  constructor(readonly g: Game, name: string, o: MotorLook) {
    const low = g.render.quality.name === 'low', t = (k: string) => g.assets.texture(`motors/machines${k}`), s = this.solid = new MeshPhysicalMaterial({ map: t(''), normalMap: t('_n'), roughnessMap: t('_pack'), roughness: 1, metalness: 1, clearcoat: low ? 0 : 1, clearcoatRoughness: 0.035, vertexColors: false }); s.name = 'motor';
    const gl = this.glass = new MeshPhysicalMaterial({ color: '#2c3633', roughness: 0.025, metalness: 0, transparent: true, opacity: 0.32, premultipliedAlpha: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, envMapIntensity: 1.25 }); gl.name = 'motor glass'; gl.ior = 1.6
    const own = OWN[name] ?? [], seed = o.seed ?? 0; toColor(o.color ?? own[0] ?? PAINTS[seed % PAINTS.length], this.u.uPaint.value); toColor(o.accent ?? own[1] ?? '#d9d6cb', this.u.uPaint2.value); this.u.uNoise.value = worldNoise(g); this.u.uSeed.value.set(seed * 0.37 % 5, seed * 0.61 % 5)
    for (const m of [s, gl]) { m.userData.motor = this.u; patch(m, m === gl) } this.wear(o.wreck ? Math.max(0.8, o.wear ?? 1) : o.wear ?? 0); this.u.uBurnt.value = o.wreck ? 1 : 0; this.lights = lightsOf(o.lights)
  }
  wear(k: number) { if (!(k >= 0 && k <= 1)) fail(`wear is ${k}.`, '0 is new, 0.5 an old one in daily use, 1 a rusty hulk: { wear: 0.5 }.'); this.u.uWear.value = k }
  /** Indicators blink, turning lights turn. */
  frame(t: number) {
    const L = this.lights, l = this.u.uLamp.value, night = 1 - GLOBALS.gWhite.value, k = 0.75 + 1.5 * (1 - night), on = (b: any, x: number) => b ? x * k : 0, tick = t * 1.45 % 1 < 0.52, turn = (off: number) => { const a = (t * 1.9 + off) % 1; return L.alarm ? (a < 0.09 || a > 0.17 && a < 0.27 ? 1 : a < 0.4 ? 0.12 : 0.02) * 10 * k : 0 }
    l[LAMPS.head] = on(L.head, 4.2); l[LAMPS.tail] = on(L.tail, 1.9) + on(L.brake, 7); l[LAMPS.brake] = on(L.brake, 9); l[LAMPS.left] = on((L.left || L.hazard) && tick, 5); l[LAMPS.right] = on((L.right || L.hazard) && tick, 5); l[LAMPS.back] = on(L.back, 4); l[LAMPS.dash] = on(L.tail, 0.32); l[LAMPS.work] = on(L.work, 8); l[LAMPS.sign] = on(L.tail, 1.1); l[LAMPS.blue] = turn(0); l[LAMPS.red] = turn(0.5)
  }
  dispose() { this.solid.dispose(); this.glass.dispose() }
}
export const lightsOf = (o?: boolean | MotorLights): MotorLights => o === true ? { head: true, tail: true } : !o ? {} : { ...o }

// ---- the beams one sees in the air
let beamShape: BufferGeometry | undefined
const beamMaterial = () => new ShaderMaterial({ name: 'motor beam', transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { ...GLOBALS, uK: { value: 0 } },
  vertexShader: 'attribute float along; varying float vA; varying vec3 vW, vN; void main() { vA = along; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vN = mat3( modelMatrix ) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `${AIR_PARS} uniform float uK, gWhite; varying float vA; varying vec3 vW, vN; ${AIR_GLSL} void main() { float e = pow( abs( dot( normalize( vN ), normalize( cameraPosition - vW ) ) ), 2.4 ), near = smoothstep( 0.6, 3.0, distance( vW, cameraPosition ) ), haze = 0.35 + clamp( gFog.x * 60.0, 0.0, 1.6 ); gl_FragColor = vec4( vec3( 1.0, 0.86, 0.62 ) * e * near * pow( 1.0 - vA, 2.0 ) * smoothstep( 0.0, 0.04, vA ) * uK * haze * 0.16 * pow( 1.0 - gWhite, 1.2 ), 1.0 ); }` })
function beam(places: [number, number, number][], mat: ShaderMaterial) {
  if (!beamShape) { const n = 20, rows = 7, L = 11, p: number[] = [], no: number[] = [], a: number[] = [], ix: number[] = []; for (let i = 0; i <= rows; i++) for (let j = 0; j <= n; j++) { const s = (i / rows) ** 1.6, r = 0.07 + s * 2.5, w = j / n * Math.PI * 2; p.push(Math.cos(w) * r, Math.sin(w) * r * 0.55 - s * 0.7, s * L); no.push(Math.cos(w), Math.sin(w), -0.2); a.push(s); if (i < rows && j < n) { const q = i * (n + 1) + j; ix.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1) } } beamShape = new BufferGeometry(); beamShape.setAttribute('position', new BufferAttribute(Float32Array.from(p), 3)); beamShape.setAttribute('normal', new BufferAttribute(Float32Array.from(no), 3)); beamShape.setAttribute('along', new BufferAttribute(Float32Array.from(a), 1)); beamShape.setIndex(ix) }
  const o = new Group(); for (const q of places) { const m = new Mesh(beamShape, mat); m.position.set(q[0], q[1], q[2] + 0.02); m.userData.noCollide = true; m.renderOrder = 5; o.add(m) } return o
}

/** One vehicle that can move its parts. */
export class MotorModel {
  readonly root = new Group(); readonly bones: Record<string, Object3D> = {}; readonly shape: Shape; readonly skin: Skin; readonly solid: SkinnedMesh; readonly glass: SkinnedMesh; readonly meta: MotorMeta
  private level = 0; private beams?: Object3D
  constructor(readonly g: Game, readonly name: string, o: MotorLook) {
    const s = this.shape = shapeOf(g.assets.model(name)); this.meta = s.meta; this.skin = new Skin(g, name, o); this.root.name = name
    const list = s.bones.map((b) => { const x = new Bone(); x.name = b.name; this.bones[b.name] = x; return x }); s.bones.forEach((b, i) => { const p = b.parent ? s.bones.find((x) => x.name === b.parent)! : undefined; list[i].position.copy(b.at); if (p) list[i].position.sub(p.at); (p ? this.bones[p.name] : this.root).add(list[i]) })
    if (s.meta.steer && this.bones.steering) { const c = new Object3D(), w = this.bones.steering, p = w.parent!; c.name = 'column'; c.position.copy(w.position); c.rotation.x = s.meta.steer.tilt * Math.PI / 180; p.add(c); c.add(w); w.position.set(0, 0, 0); w.rotation.x = -c.rotation.x }
    this.root.updateMatrixWorld(true); const skel = new Skeleton(list), mesh = (geo: BufferGeometry, m: Material) => { const x = new SkinnedMesh(geo, m); x.bind(skel, x.matrixWorld); x.receiveShadow = true; x.boundingSphere = new Sphere(geo.boundingSphere!.center.clone(), geo.boundingSphere!.radius * 1.2); this.root.add(x); return x }
    if (s.meta.steer && this.bones.steering) { this.bones.steering.rotation.x = 0; this.bones.steering.updateMatrixWorld(true); const i = list.indexOf(this.bones.steering as Bone); skel.boneInverses[i].copy(this.bones.steering.matrixWorld).invert() }
    this.solid = mesh(s.solid[0], this.skin.solid); this.solid.castShadow = true; this.solid.name = 'motor'; this.glass = mesh(s.glass[0], this.skin.glass); this.glass.name = 'motor glass'; this.glass.renderOrder = 2; if (o.wreck) this.glass.visible = false
    this.show()
  }
  /** The body leans on its springs; its wheels stay on the road. */ get body() { return this.bones.body }
  get names() { return Object.keys(this.meta.hinges ?? {}).concat(Object.keys(this.bones).filter((n) => /^door/.test(n) && !this.meta.hinges?.[n])) }
  hinge(name: string): { ob: Object3D; axis: 'x' | 'y' | 'z'; by: number; slide?: boolean } {
    if (!this.names.includes(name)) fail(`${this.name} has no part called "${name}" that opens.`, this.names.length ? `${suggest(name, this.names)}` : 'Nothing on it opens.')
    const h = this.meta.hinges?.[name] ?? ['y', /l$/.test(name) ? 1.15 : -1.15]; return { ob: this.bones[name], axis: h[0], by: h[1], slide: /slide/.test(name) }
  }
  lights(o: MotorLights) { this.skin.lights = o; this.show() }
  private show() {
    const on = this.skin.lights.head, at = this.meta.lamps.head ?? []; if (on && !this.beams && at.length && this.g.render.quality.name !== 'low') { const m = beamMaterial(); m.uniforms.uK.value = 1; this.beams = beam(at, m); (this.bones.head ?? this.body).add(this.beams) } if (this.beams) this.beams.visible = !!on
  }
  frame(t: number) {
    this.skin.frame(t); let d = Infinity; for (const r of this.g.render.rigs) d = Math.min(d, r.three.position.distanceTo(this.solid.getWorldPosition(_v)) * r.three.fov / 60)
    const size = Math.max(4, this.shape.size.z) / 4.5 * this.g.render.quality.view, k = d < 13 * size ? 0 : d < 42 * size ? 1 : 2; if (k !== this.level) { this.level = k; this.solid.geometry = this.shape.solid[k]; this.glass.geometry = this.shape.glass[k] }
  }
  dispose() { this.skin.dispose(); this.solid.skeleton.dispose() }
  /** What g.vehicle needs to drive it. */
  rig(): VehicleRig {
    const s = this.shape, m = this.meta, seat = new Object3D(); seat.name = 'seat'; if (m.seat) seat.position.fromArray(m.seat); this.body.add(seat)
    const wheels = s.bones.filter((b) => /^wheel/.test(b.name)), mid = (Math.max(...wheels.map((w) => w.at.z)) + Math.min(...wheels.map((w) => w.at.z))) / 2
    return { chassis: this.body, wheels: wheels.map((b) => ({ node: this.bones[b.name], r: b.at.y, x: b.at.x, y: b.at.y, z: b.at.z, steer: /tractor|forklift/.test(this.name) ? /forklift/.test(this.name) ? b.at.z < mid : b.at.z > mid : b.at.z > mid + 0.2, spin: 0, drop: 0, lean: Math.abs(b.at.x) < 0.05 })), size: s.size.clone(), ride: m.kind === 'boat' ? -0.3 : 0, seat, pose: m.pose ?? 'drive', exhausts: m.exhaust ? [new Vector3(...m.exhaust)] : [], flames: [], rotors: (m.spin ?? []).map((r) => ({ node: this.bones[r.part], axis: new Vector3(r.axis === 'x' ? 1 : 0, r.axis === 'y' ? 1 : 0, r.axis === 'z' ? 1 : 0), speed: r.speed })), steering: this.bones.steering, bars: this.bones.bars, squash: false, barrelZ: 0, motor: this }
  }
}
const _v = new Vector3()

// ---- lamps that light the road
/** The lights a vehicle throws on the world around it. */
export class Beams {
  private made: Partial<Record<string, Lamp[]>> = {}
  constructor(readonly g: Game, readonly e: Entity, readonly meta: MotorMeta) {}
  set(L: MotorLights) {
    const at = this.meta.lamps, s = this.e.scale.x, mid = (l: [number, number, number][]) => l.reduce((a, p) => [a[0] + p[0] / l.length, a[1] + p[1] / l.length, a[2] + p[2] / l.length], [0, 0, 0]).map((x) => x * s) as [number, number, number], need = (k: string, on: any, make: () => Lamp[]) => { if (on && !this.made[k]) this.made[k] = make(); for (const l of this.made[k] ?? []) { l.enabled = !!on; l._looks = true } }
    if (at.head?.length) need('head', L.head, () => { const p = mid(at.head!); return [this.g.light({ on: this.e, pos: [p[0], p[1], p[2] + 0.12], toward: [p[0] * 0, -0.09, 1] as any, cone: 0.95, power: 7, range: 42, color: '#ffe6bd', shadow: true }), ...at.head!.map((q) => this.g.light({ on: this.e, pos: q.map((x, i) => x * s + (i === 2 ? 0.1 : 0)) as any, power: 0.22, range: 2.2, color: '#ffe6bd', glow: true }))] })
    if (at.tail?.length) need('tail', L.tail, () => [this.g.light({ on: this.e, pos: mid(at.tail!).map((x, i) => x - (i === 2 ? 0.3 : 0)) as any, power: 0.16, range: 4, color: '#ff2a12' })])
    if (at.work?.length) need('work', L.work, () => { const p = mid(at.work!), way = p[2] < -1 ? -1 : 1; return [this.g.light({ on: this.e, pos: [p[0], p[1], p[2] + 0.15 * way], toward: [0, -0.3, way] as any, cone: 1.2, power: 7, range: 34, color: '#fff2d8' })] })
    for (const k of ['blue', 'red'] as const) if (at[k]?.length) need(k, L.alarm, () => { const p = mid(at[k]!); return [this.g.light({ on: this.e, pos: [p[0], p[1] + 0.25, p[2]], power: 1, range: 9, color: this.meta.alarm ?? (k === 'blue' ? '#2a62ff' : '#ff2418'), glow: true })] })
    this.on = L
  }
  private on: MotorLights = {}
  frame(u: Float32Array) { if (!this.on.alarm) return; for (const k of ['blue', 'red'] as const) for (const l of this.made[k] ?? []) l.power = Math.max(0.001, u[LAMPS[k]] * 0.1) }
}

/** A realistic vehicle standing about: g.prop('real_sedan', { color, wear, lights }). */
export class Motor extends Prop {
  /** @internal */ _model?: MotorModel; private skin: Skin; private look: MotorLook; private lit?: Beams; private meta: MotorMeta; private angles: Record<string, number> = {}; private turning = 0
  constructor(g: Game, readonly model: string, o: PropOptions, look: MotorLook) {
    const key = () => `${model}|motor|${JSON.stringify(look)}`, shape = shapeOf(g.assets.model(model)), lists = kinds(g); let k = lists.skins.get(key()); if (!k) lists.skins.set(key(), k = new Skin(g, model, look))
    super(g, standing(o), key(), () => partsFor(shape, k!, o.shadow !== false, !!look.wreck), () => { const m = this._model = new MotorModel(g, model, look); m.lights(this.skin.lights); this.skin = m.skin; lists.models.add(m); this.dress(); return m.root })
    this.skin = k; this.look = look; this.meta = shape.meta; this.on('remove', () => this.drop()); if (look.lights) (this.lit = new Beams(g, this, this.meta)).set(this.skin.lights)
  }
  private drop() { if (this._model) { kinds(this.g).models.delete(this._model); this._model.dispose(); this._model = undefined } }
  private free() { void this.object; return this._model! }
  /** A burnt one lies on its rims and has lost a door. */
  private dress() {
    if (!this.look.wreck) return; const m = this._model!, seed = this.look.seed ?? 0, doors = Object.keys(m.bones).filter((n) => /^door_/.test(n)); for (const [n, b] of Object.entries(m.bones)) if (/^wheel/.test(n)) b.position.y -= 0.035
    if (doors.length) m.bones[doors[seed % doors.length]].scale.setScalar(1e-4); m.body.position.y -= 0.055; m.body.rotation.set(seed % 3 * 0.006 - 0.006, 0, seed % 2 ? 0.014 : -0.014)
  }
  /** Its lamps: true for head and tail lights, or some: { head, tail, brake, left, right, hazard, back, alarm, work }. */
  lights(on: boolean | MotorLights = true) {
    const L = lightsOf(on); if (!this._model) { this.look = { ...this.look, lights: on }; this.free() } this._model!.lights(L); (this.lit ??= new Beams(this.g, this, this.meta)).set(L); return this
  }
  /** Names of what opens: door_l, door_r, bonnet, boot … */ get doors() { return Object.keys(this.meta.hinges ?? {}).concat((this.g.assets.meta('model', this.model)!.parts ?? []).filter((n) => /^door/.test(n) && !this.meta.hinges?.[n])) }
  /** Opens a door, the bonnet or the boot: car.open('boot'). Without a name the driver's door. close() shuts it. Can be awaited. */
  override open(name: string | number | unknown = 'door_l', seconds = 0.7): Promise<unknown> { return this.move(typeof name === 'string' ? name : 'door_l', true, typeof name === 'number' ? name : seconds) }
  override close(name: string | number = 'door_l', seconds = 0.5): Promise<unknown> { return this.move(typeof name === 'string' ? name : 'door_l', false, typeof name === 'number' ? name : seconds) }
  /** Is this one open? */ opened(name = 'door_l') { return !!this.angles[name] }
  private move(name: string, on: boolean, seconds: number): Promise<unknown> {
    const h = this.free().hinge(name); if (!!this.angles[name] === on) return Promise.resolve(); this.angles[name] = on ? 1 : 0; this.isOpen = Object.values(this.angles).some(Boolean); this.g.sfx?.(on ? 'car_door_1' : 'car_door_2', { at: this, volume: 0.6 }); this.emit(on ? 'open' : 'close', name)
    const to: any = h.slide ? h.ob.position : h.ob.rotation; const rest = this._rest[name] ??= to[h.axis]; return this.g.tween(to, { [h.axis]: rest + (on ? h.by : 0) }, seconds, { ease: on ? 'out' : 'in' } as any) as any
  }
  private _rest: Record<string, number> = {}
  /** Turns the rotor of a helicopter, or the engine of anything else shakes it: 1 is full speed, 0 stops. */
  override spin(speed = 1) { const m = this.free(); if (!m.meta.spin) fail(`${this.label} has no rotor.`, "real_helicopter has one. Wheels: car.part('wheel_fl').rotation.x."); this.turning = speed; return this }
  /** Rust, dirt, dents: 0 is new, 1 a hulk. */ override wear(amount: number) { if (!this._model) { this.look = { ...this.look, wear: amount } } this.free().skin.wear(amount); return this }
  /** @internal */ _shown(t: number, dt: number) { const m = this._model; if (m) { m.frame(t); if (this.turning) for (const s of m.meta.spin ?? []) m.bones[s.part].rotation[s.axis] += s.speed * this.turning * dt } this.lit?.frame(this.skin.u.uLamp.value) }
}
const partsFor = (s: Shape, k: Skin, shadow: boolean, bare: boolean): Part[] => { const off = [0, 0.012, 0.04], local = new Object3D().matrix; return [{ lods: s.solid, off, material: k.solid, local, shadow }, ...(bare || !s.glass[0].index!.count ? [] : [{ lods: s.glass, off, material: k.glass, local, shadow: false }])] }
interface Kinds { skins: Map<string, Skin>; models: Set<MotorModel>; props: Set<Motor> }
const all = new WeakMap<Game, Kinds>()
export const kinds = (g: Game) => { let k = all.get(g); if (!k) all.set(g, k = { skins: new Map(), models: new Set(), props: new Set() }); return k }
export const motorsFrame = (g: Game, dt: number) => { const k = kinds(g), t = GLOBALS.gTime.value; for (const s of k.skins.values()) s.frame(t); for (const p of k.props) if (p.alive) p._shown(t, dt); else k.props.delete(p) }
export const motorsEnd = (g: Game) => { const k = kinds(g); for (const s of k.skins.values()) s.dispose(); for (const m of k.models) m.dispose(); k.skins.clear(); k.models.clear(); k.props.clear() }
/** Boxes one bumps into: cheap, and nobody gets stuck in a wheel arch. */
export const hullOf = (md: ModelData) => { const o = new Object3D(); for (const [x, y, z, w, h, d] of (md.meta.motor as MotorMeta).boxes) { const m = new Mesh(new BoxGeometry(w, h, d)); m.position.set(x, y, z); o.add(m) } return o }
/** Makes the vehicle that g.prop was asked for. */
export function parkMotor(g: Game, name: string, o: PropOptions): Motor {
  const { color, accent, wear, lights, wreck, ...rest } = o, list = kinds(g), look: MotorLook = { color, accent, wear, lights, wreck, seed: color === undefined || wear ? Math.abs(Math.round((Array.isArray(o.pos) ? (o.pos[0] as number) * 7 + (o.pos.at(-1) as number) * 13 : list.props.size))) % 12 : 0 }
  const e = new Motor(g, name, { name, ...rest } as PropOptions, look), md = g.assets.model(name); if (o.body !== 'none') g.physics.add(e, { shape: o.body === 'dynamic' ? 'hull' : 'mesh', ...rest } as any, hullOf(md)); e._batch(); list.props.add(e); if (wreck) void e.object; return e
}
void FrontSide; void clamp
