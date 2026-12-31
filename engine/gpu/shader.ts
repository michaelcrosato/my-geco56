// What a material is on the graphics card: its values in one buffer, its pictures, and the shaders for every kind of thing that wears it.
import { AddEquation, AdditiveBlending, AlwaysDepth, BackSide, Color, CustomBlending, DoubleSide, EqualDepth, FrontSide, GreaterDepth, GreaterEqualDepth, LessDepth, LessEqualDepth, Material, Matrix3, MultiplyBlending, NeverDepth, NoBlending, NormalBlending, NotEqualDepth, SubtractiveBlending, Vector2, Vector3, type Texture } from 'three'
import { fail, report, warn } from '../core/errors'
import type { Common } from './common'
import type { Gpu } from './gpu'
import type { Pic } from './pictures'
import type { Thinned } from './shapes'
import { DARK, SURFACE } from './surface'
import { apart, Block, everything, finish, HOLDS, KINDS, kindOf, lent, names, number, rename, resolve, type Attr, type Field, type Flags, type Uniforms, type Values } from './wgsl'

/**
 * WGSL that changes how a built-in material looks or moves. Each piece is some lines that run at one place and may use the names given there.
 * Values are read as m.name, pictures as textureSample(name, nameS, uv).
 */
export interface Hook {
  /** Any name. */
  name: string
  /** Numbers, vectors, colours and textures, as { heat: { value: 1 } }. Change .value whenever you like. */
  uniforms?: Uniforms
  /** Switches for #if, and numbers for $NAME. */
  flags?: Flags
  /** More attributes of the geometry: 'phase: f32'. Read them as in.phase. */
  attrs?: string
  /** What the corners hand to the pixels: 'heat: f32'. Written and read as v.heat. */
  vary?: string
  /** Functions of your own. */
  defs?: string
  /** Changes a corner in the thing's own metres: p (place), n (normal), uv, c (colour). */
  vertex?: string
  /** Changes it in the world: w (place), wn (normal). */
  world?: string
  /** Last of all, v.clip: v.clip = nearer(v.clip, v.at, 0.02) has it cover what lies up to 2 cm before it, without moving in the picture; below 0 it gives way to what lies behind it. */
  clip?: string
  /** Before the material's own pictures are read. uv may be changed here. */
  before?: string
  /** Changes the surface s before the light falls on it: s.albedo, s.normal, s.rough, s.metal, s.glow, s.alpha, s.ao … v.at is the place in the world, spot.flat the normal without dents. */
  surface?: string
  /** The same after tint and before snow and rain. */ worn?: string
  /** The same after everything else, just before the light. */ ready?: string
  /** Changes color after the light. */ lit?: string
  /** Changes color after the air. */ end?: string
  /** What the shadow of a thing with holes needs of surface: lines that set s.alpha. */ holes?: string
  /** For a surface of many pictures: the names of those that only corners read, and with a star behind them those that both read; all others are for pixels alone. Some cards allow each of the two no more than 16, and the engine needs 8 of them, in a level 10. */ corners?: string
  /** vertex and world move corners that lie beside each other alike: so what is small in the picture may be drawn with fewer of them. Say it of whatever sways, bends or grows as a whole, and not of waves on a flat sheet. */ alike?: boolean
}
/** Adds a hook to a material, also to one that many things share. Give the same hook object to several materials and they share the shader. */
export function hook<M extends Material>(m: M, h: Hook): M { const x = m as any; x.hooks = [...(x.hooks ?? []), h]; m.needsUpdate = true; return m }
const copyMaterial = Material.prototype.copy
Material.prototype.copy = function (this: any, from: any) { copyMaterial.call(this, from); if (from.hooks) this.hooks = [...from.hooks]; return this }

export interface ShaderOptions { name: string; code: string; uniforms?: Uniforms; flags?: Flags; /** It reads the light of a level: within #if LEVEL it may #include shade and ask lv. */ common?: boolean; side?: number; transparent?: boolean; opacity?: number; blending?: number; blendSrc?: number; blendDst?: number; blendEquation?: number; blendSrcAlpha?: number; blendDstAlpha?: number; depthTest?: boolean; depthWrite?: boolean; depthFunc?: number; colorWrite?: boolean; premultipliedAlpha?: boolean; polygonOffset?: boolean; polygonOffsetFactor?: number; polygonOffsetUnits?: number; alphaToCoverage?: boolean; toneMapped?: boolean }
/**
 * A material whose shader is all yours. The code is WGSL with struct In (attributes by name), struct Vary (what the corners hand on; clip is always in it),
 * a function marked @vertex and one marked @fragment. #include globals, object, air … brings parts of the engine's library.
 */
export class Shader extends Material {
  readonly isShader = true; code: string; uniforms: Uniforms; flags: Flags; common: boolean
  constructor(o: ShaderOptions = { name: 'shader', code: '' }) { super(); this.type = 'Shader'; const { code, uniforms = {}, flags = {}, common = false, ...rest } = o; this.code = code; this.uniforms = uniforms; this.flags = flags; this.common = common; this.setValues(rest as any) }
  override copy(from: this): this { super.copy(from); this.code = from.code; this.common = from.common; this.flags = { ...from.flags }; this.uniforms = Object.fromEntries(Object.entries(from.uniforms).map(([k, u]) => [k, { value: u.value?.clone && !u.value.isTexture ? u.value.clone() : Array.isArray(u.value) ? u.value.map((x: any) => x?.clone?.() ?? x) : u.value }])); return this }
}

/** Which way a thing is drawn. skin: only its depth, once more after all that is late: see Pipeline.render(). */
export type Way = 'solid' | 'late' | 'shadow' | 'skin'
/** What kind of thing wears a material, as far as its shader cares. */
export interface Wearer { key: string; flags: Flags; /** Numbers that each copy has for itself, by name, and how many: they lie in rows of its own, and a shader reads them like any attribute. */ rows?: [string, number][] }
export interface Program { id: number; name: string; text: string; module: GPUShaderModule; /** @internal The browser has not read its text yet. */ readonly unread?: boolean; attrs: Attr[]; vertex: string; fragment: string; /** It reads what the scene has in common. */ common?: Common; /** It asks nothing of the material: see DARK. */ free?: boolean }

/** The names of what a ready material hands to its shader: valuesOf(), and its pictures. */
const OURS = /^(color|opacity|glow|rough|metal|bump|cut|aoPower|coat|coatRough|envPower|sheen|size|shrink|spin|uvMat|uv_(alpha|bump|rough|metal|ao|glow)|map|alphaMap|normalMap|ormMap|aoMap|roughMap|metalMap|emissiveMap)$/, told = new WeakMap<Hook, Hook>()
/** A hook whose own values or pictures are called like some of these: they get a tail, and in its lines they are meant. */
const own = (h: Hook): Hook => {
  let x = told.get(h); if (x) return x; const twice = Object.keys(h.uniforms ?? {}).filter((k) => OURS.test(k)); told.set(h, x = h); if (!twice.length) return x
  const at = (k: string) => kindOf(h.uniforms![k].value, k, h.name) ? `m\\.${k}` : `${k}S?`, to = (w: string) => /[a-z]S$/.test(w) ? `${w.slice(0, -1)}_ownS` : `${w}_own`
  x = { ...h, uniforms: Object.fromEntries(Object.entries(h.uniforms!).map(([k, u]) => [twice.includes(k) ? `${k}_own` : k, u])) }; for (const k in h) if (k !== 'name' && typeof (h as any)[k] === 'string') (x as any)[k] = rename((h as any)[k], twice.map(at).join('|'), to, HOLDS.test(k)); told.set(h, x); return x
}
const hooksOf = (m: any): Hook[] => (m.hooks ?? []).map(own)
const WHITE = new Color(1, 1, 1), ref = (get: () => any) => ({ get value() { return get() } })
/** The values of a built-in material under the names its shader knows them by. */
function valuesOf(m: any): Uniforms {
  const glow = new Vector3(), one = new Vector2(1, 1), still = new Matrix3(), k = (x: unknown, or: number) => typeof x === 'number' ? x : or
  return {
    color: ref(() => m.color ?? WHITE), opacity: ref(() => m.opacity), glow: ref(() => { const e = m.emissive, p = k(m.emissiveIntensity, 1); return e ? glow.set(e.r * p, e.g * p, e.b * p) : glow }), rough: ref(() => k(m.roughness, 1)), metal: ref(() => k(m.metalness, 0)), bump: ref(() => m.normalScale ?? one), cut: ref(() => m.alphaTest),
    aoPower: ref(() => k(m.aoMapIntensity, 1)), coat: ref(() => k(m.clearcoat, 0)), coatRough: ref(() => k(m.clearcoatRoughness, 0)), envPower: ref(() => k(m.envMapIntensity, 1)), sheen: ref(() => k(m.sheen, 0)), size: ref(() => k(m.size, 1)), shrink: ref(() => m.sizeAttenuation ? 1 : 0), spin: ref(() => k(m.rotation, 0)), uvMat: ref(() => { const t = m.map as Texture | null; if (!t) return still; if (t.matrixAutoUpdate) t.updateMatrix(); return t.matrix }),
  }
}
/** Smooth enough in some places to mirror things, as far as anybody knows: userData.rough is the mean of its picture of roughness. What has none shares one shader with all that are like it, polished or not. */
const smooth = (m: any) => !m.roughnessMap || m.roughness * (m.userData.rough ?? 0) * 0.8 < 0.52 || m.clearcoat > 0
/** Lines of a hook that give a corner another place. */
const MOVES = { vertex: /(^|[^\w.])p\s*(\.\w+|\[[^\]]*\])?\s*[-+*\/]?=(?!=)|&p\b/, world: /(^|[^\w.])w\s*(\.\w+|\[[^\]]*\])?\s*[-+*\/]?=(?!=)|&w\b/ }, PICS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']
const moved = (t: any) => !!t && (t.offset.x !== 0 || t.offset.y !== 0 || t.repeat.x !== 1 || t.repeat.y !== 1 || t.rotation !== 0 || !t.matrixAutoUpdate)
/** The pictures of a material beside its map, and by which switch its shader knows where each lies. Whoever says nothing about that lies where the map does. */
const LIES = { alphaMap: 'UV_ALPHA', normalMap: 'UV_BUMP', roughnessMap: 'UV_ROUGH', metalnessMap: 'UV_METAL', aoMap: 'UV_AO', emissiveMap: 'UV_GLOW' }
const apartFrom = (t: any, a: any) => t !== a && moved(t) && !(a && t.offset.equals(a.offset) && t.repeat.equals(a.repeat) && t.center.equals(a.center) && t.rotation === a.rotation), placed = (t: any): Matrix3 => { if (t.matrixAutoUpdate) t.updateMatrix(); return t.matrix }
/** The way from where the map lies to where this one does. */
const wayTo = (m: any, k: string) => { const to = new Matrix3(), back = new Matrix3(); return ref(() => { if (!m[k]) return to.identity(); to.copy(placed(m[k])); return moved(m.map) ? to.multiply(back.copy(placed(m.map)).invert()) : to }) }
/**
 * All that a material of three.js says of itself, one thing after the other, beside what it said last time: what sign() and valuesOf() go by, and of its pictures which they are, how they lie and how they are looked at. True if anything
 * is another one. Anybody may change any of it at any time without a word, so it is looked at for every picture of the game; but hardly any material changes, and this spares all the others whatever follows from it.
 */
function news(m: any, list: unknown[]): boolean {
  _list = list; _at = 0; _new = false; const c = m.color, e = m.emissive, b = m.normalScale
  say(m.side); say(m.blending); say(m.transparent); say(m.depthWrite); say(m.depthTest); say(m.depthFunc); say(m.colorWrite); say(m.alphaToCoverage); say(m.alphaTest); say(m.wireframe); say(m.polygonOffset); say(m.vertexColors); say(m.flatShading); say(m.fog); say(m.opacity)
  say(m.roughness); say(m.metalness); say(m.userData.rough); say(m.clearcoat); say(m.clearcoatRoughness); say(m.sheen); say(m.emissiveIntensity); say(m.aoMapIntensity); say(m.envMapIntensity); say(m.size); say(m.sizeAttenuation); say(m.rotation)
  if (c) { say(c.r); say(c.g); say(c.b) } if (e) { say(e.r); say(e.g); say(e.b) } if (b) { say(b.x); say(b.y) }
  const { map, normalMap, roughnessMap: r, metalnessMap, aoMap, emissiveMap, alphaMap } = m; pictured(map); pictured(normalMap); pictured(r); say(metalnessMap); if (metalnessMap !== r) pictured(metalnessMap); say(aoMap); if (aoMap !== r) pictured(aoMap); pictured(emissiveMap); pictured(alphaMap); return _new
}
let _list: unknown[] = [], _at = 0, _new = false
const say = (v: unknown) => { if (_list[_at] !== v) { _list[_at] = v; _new = true } _at++ }
const pictured = (t: any) => {
  say(t); if (!t) return; if (!t.matrixAutoUpdate || t.renderTarget) _new = true /* whoever puts numbers into its matrix tells nobody */; const { offset: o, repeat: q, center: c } = t
  say(t.version); say(t.format); say(t.isSheet ? t.card : undefined); say(t.wrapS); say(t.wrapT); say(t.magFilter); say(t.minFilter); say(t.anisotropy); say(o.x); say(o.y); say(q.x); say(q.y); say(c.x); say(c.y); say(t.rotation)
}
const LIT = /^Mesh(Standard|Physical|Lambert|Phong|Toon)Material$/, DULL = /^Mesh(Lambert|Phong|Toon)Material$/, KNOWN = /^(Mesh(Standard|Physical|Lambert|Phong|Toon|Basic)|LineBasic|LineDashed|Points|Sprite)Material$/
/** What three.js materials can be told and this renderer does not draw, each with what does the same here. */
const UNSEEN: Record<string, string> = {
  transmission: "For glass: transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0. For what bends the picture behind it: a Shader with '#include behind'.", iridescence: 'Turn s.albedo with the angle in hook(material, { surface }).', anisotropy: 'Lower the roughness instead.',
  bumpMap: 'Use a normalMap, or turn s.normal in hook(material, { surface }).', displacementMap: 'Move the corners: hook(material, { vertex: `p += n * …;` }).', lightMap: 'Use emissiveMap, or add to s.glow in hook(material, { surface }).', envMap: 'Everything reflects its surroundings by itself. Other ones: g.render.setEnvironment(texture).',
  specularMap: 'Use roughnessMap and metalnessMap.', dashSize: 'A line is whole: make a LineSegments with a piece for every dash.', gradientMap: "Use the look 'toon'.", clippingPlanes: 'Cut in hook(material, { before: `if (v.at.y > 2.0) { discard; }` }).',
}

/** A material on the card. */
export class Dress {
  /** Another number whenever its shaders or how it is drawn have changed. */ stamp = 0
  readonly own: boolean; private readonly lit: boolean; private common?: Common; group!: GPUBindGroup; layout!: GPUBindGroupLayout; /** Drawn after all that is solid. */ late = false
  /** Its shader reads the lists of an InstancedMesh itself. */ lists = false; /** A hook moves its corners: they may lie outside of the ball round its shape. */ stirs = false; /** Parts of its shape are cut out, as round leaves. */ cut = false
  /** How its shapes may be made simpler where they are small in the picture: see thin.ts. Nothing if it moves their corners in a way of its own. */ simple: Thinned | null = null
  /** @internal The version of its material for which all who rest in it have shaders. */ known: number; /** @internal How often it was another one: see Gpu.changed(). */ changes = 0
  private sig = NaN; private version = -1; private frame = -1; /** What its material said last: see news(). The number of the pictures then; and how many of its values and pictures are the material's own: those of hooks come behind them. */ private readonly said: unknown[] = []; private turn = -1; private mine = 0; private worn = 0; private block!: Block; /** @internal Its values on the card. */ buffer?: GPUBuffer; private fields: Values = []; private pics: { name: string; u: { value: any }; stamp: number; type: string; /** Some cards cannot mix the pixels of every kind of picture: that is another binding. */ sample: GPUTextureSampleType; soft: boolean }[] = []; private decl = ''; private flags: Flags = {}; private programs = new Map<string, Program>()
  constructor(readonly m: Material, readonly gpu: Gpu) {
    const x = m as any; this.own = !!x.isShader; this.lit = LIT.test(m.type) || !!x.common
    if (!this.own && !KNOWN.test(m.type)) fail(`The material "${m.name || m.type}" (${m.type}) cannot be drawn: this engine draws with WebGPU, whose shaders are written in WGSL.`, 'Use MeshStandardMaterial and its relatives, change one with hook(material, { surface: `s.glow = …;` }), or write your own with new Shader({ name, code }). See: ./geco docs shaders')
    if (Object.hasOwn(m, 'onBeforeCompile')) report(new Error(`The material "${m.name || m.type}" has onBeforeCompile, which only WebGL knew.\n  Fix: write the change in WGSL: hook(material, { surface: \`s.albedo *= 0.5;\` }). See: ./geco docs shaders`))
    this.known = m.version; m.addEventListener('dispose', this.gone)
  }
  /** @internal nobody asks for it any more */ leave() { this.m.removeEventListener('dispose', this.gone) }
  private gone = () => { this.leave(); for (const b of [this.buffer, ...this.olds.map((o) => o.buffer)]) if (b) this.gpu.pictures.later(b); this.gpu.forget(this) }
  /** What it was before: it may change time and again before the shaders of the first change are there, as when a device gives something up and takes it back. The one that is still worn is never forgotten. */ private readonly olds: { stamp: number; m: Material; group: GPUBindGroup; again(): void; buffer: GPUBuffer; pics: Dress['pics']; within?: Common; /** The last picture somebody wore it in. */ worn: number }[] = []; /** What the scene had in common when it was made. */ private within?: Common
  /** @internal As it was when it had this stamp, if the scene is the same and none of its pictures has gone. Whoever wore it goes on like that until the shaders of the changed material are there. */
  before(stamp: number): Dress | undefined { const o = this.olds.find((x) => x.stamp === stamp); if (o) o.worn = this.gpu.frame; return o && o.within === this.common && o.pics.every((p) => this.gpu.picture(p.u.value, p.type).stamp === p.stamp) ? o as unknown as Dress : undefined }
  /** The state that may be changed without telling anybody, as one number. */
  private sign(): number {
    const m = this.m as any; let s = m.side * 8 + m.blending; const b = (v: unknown) => { s = s * 2 + (v ? 1 : 0) }
    b(m.transparent); b(m.depthWrite); b(m.depthTest); b(m.colorWrite); b(m.alphaToCoverage); b(m.alphaTest > 0); b(m.wireframe); b(m.polygonOffset); b(m.vertexColors); b(m.flatShading); s = s * 8 + m.depthFunc; if (this.own) return s
    b(m.map); b(m.normalMap); b(m.normalMap?.format === 1030); b(m.roughnessMap); b(m.metalnessMap); b(m.aoMap); b(m.emissiveMap); b(m.alphaMap); b(m.roughnessMap === m.metalnessMap && (m.aoMap === m.roughnessMap || !m.aoMap)); b(moved(m.map)); b(m.fog !== false); b(smooth(m)); for (const k in LIES) b(apartFrom(m[k], m.map)); return s
  }
  /** One of its pictures is another one since it was brought up to date for this picture of the game. */ again() { this.frame = -1; this.use() }
  /** Brings it up to date, once per picture. */
  use(): this {
    const { gpu, m } = this, { pictures } = gpu; if (this.frame === gpu.frame) return this; this.frame = gpu.frame
    const common = this.lit ? gpu.common : undefined, calm = !this.own && !news(m, this.said) && this.turn === pictures.turn && m.version === this.version && common === this.common && !gpu.painted
    if (!calm) { this.turn = -1; const sig = this.sign(); if (sig !== this.sig || m.version !== this.version || common !== this.common) { this.sig = sig; this.version = m.version; this.common = common; this.rebuild() } }
    if (this.block.write(this.fields, calm ? this.mine : 0)) gpu.device.queue.writeBuffer(this.buffer!, 0, this.block.data)
    let other = false; for (let i = calm ? this.worn : 0; i < this.pics.length; i++) { const p = this.pics[i], pic = gpu.picture(p.u.value, p.type), s = pic.stamp; if (s !== p.stamp) { p.stamp = s; if (pic.type !== p.type || pic.sample !== p.sample) { this.rebuild(); return this } other = true } } if (other) this.bind()
    if (!calm && !this.own) { let all = true; for (let i = 0; i < this.worn; i++) { const t = this.pics[i].u.value; if (t && (!pictures.there(t) || gpu.painted?.includes(t))) all = false } if (all) this.turn = pictures.turn } // one that is still on its way is looked for until it has come
    return this
  }
  private rebuild() {
    if (this.buffer) { this.olds.push({ stamp: this.stamp, m: this.m, group: this.group, again() {}, buffer: this.buffer, pics: this.pics, within: this.within, worn: this.gpu.frame }); if (this.olds.length > 6) { let i = 0; this.olds.forEach((o, k) => { if (o.worn < this.olds[i].worn) i = k }); this.gpu.pictures.later(this.olds.splice(i, 1)[0].buffer) } } this.within = this.common
    const { gpu } = this, m = this.m as any, hooks: Hook[] = this.own ? [] : hooksOf(m), where = `The shader of "${m.name || m.type}"`; this.stamp = gpu.next(); this.programs.clear(); this.late = m.transparent || !!m.userData.late
    if (!this.own) for (const k in UNSEEN) if (Array.isArray(m[k]) ? m[k].length : m[k]) warn(`The material "${m.name || m.type}" has ${k}, which is not drawn.`, UNSEEN[k])
    this.lists = this.own || hooks.some((h) => /\bim[0-3]\b|\binstanceColor\b/.test(Object.values(h).filter((x) => typeof x === 'string').join('\n')))
    if (!this.own && !this.late) { if (m.blending > NormalBlending) warn(`The material "${m.name || m.type}" mixes with what lies behind it (blending), but is drawn like something solid: before the sky, and in any order.`, 'Say transparent: true as well.'); if (m.stencilWrite) warn(`The material "${m.name || m.type}" has stencilWrite, which counts only among things one can look through.`, 'Say transparent: true for all that share the stencil, and give them their order with mesh.renderOrder.') }
    const given: Uniforms = {}, code = everything(this.own ? m.code as string : hooks.map((h) => Object.values(h).filter((x) => typeof x === 'string').join('\n')).join('\n')); if (this.own) Object.assign(given, m.uniforms)
    else for (const h of hooks) for (const [k, u] of Object.entries(h.uniforms ?? {})) { if (given[k] && given[k] !== u) fail(`${where}: two hooks bring a value called "${k}".`, 'Give one of them another name. If it is one hook given twice: g.mat() hands the same material to all who ask for it, so change a copy: hook(g.mat(…).clone(), { … }).'); given[k] = u }
    const taken = [...hooks.map((h) => h.flags), this.own && m.flags].flatMap((x) => Object.keys(x || {})).find((k) => k in gpu.turns || k === 'GL' || k === 'UP' || k === 'SHADOW'); if (taken) fail(`${where}: ${taken} is a switch that the engine turns for all shaders.`, 'Give your flag another name.')
    const values: Uniforms = this.own ? {} : valuesOf(m), pics: Uniforms = {}, f: Flags = this.flags = { ...(this.own ? m.flags : {}) }
    if (!this.own) {
      Object.assign(f, { LIT: LIT.test(m.type), MATT: DULL.test(m.type) ? '1.0' : '0.0', FACETS: !!m.flatShading, BOTH: m.side !== FrontSide /* seen from behind, it faces whoever sees it: a room is a box turned inside out */, OPAQUE: !m.transparent, ADD: m.blending === AdditiveBlending, NO_AIR: m.fog === false })
      if (m.map) { f.MAP = 1; pics.map = ref(() => m.map); f.UVMAT = moved(m.map) } if (m.alphaMap) { f.ALPHAMAP = 1; pics.alphaMap = ref(() => m.alphaMap) } if (m.normalMap && f.LIT) { f.NMAP = m.normalMap.format === 1030 ? 2 : 1; pics.normalMap = ref(() => m.normalMap) }
      if (f.LIT) { const { roughnessMap: r, metalnessMap: e, aoMap: a } = m; if (r && r === e && (a === r || !a)) { f.ORM = 1; pics.ormMap = ref(() => m.roughnessMap); if (!a) values.aoPower = { value: 0 } } else { if (a) { f.AOMAP = 1; pics.aoMap = ref(() => m.aoMap) } if (r) { f.ROUGHMAP = 1; pics.roughMap = ref(() => m.roughnessMap) } if (e) { f.METALMAP = 1; pics.metalMap = ref(() => m.metalnessMap) } } }
      if (m.emissiveMap) { f.GLOWMAP = 1; pics.emissiveMap = ref(() => m.emissiveMap) }
      for (const [k, flag] of Object.entries(LIES)) { const own = apartFrom(m[k], m.map), name = flag.toLowerCase(); f[flag] = own ? `(m.${name} * vec3f(uv, 1.0)).xy` : 'uv'; if (own) values[name] = wayTo(m, k) }
      for (const h of hooks) Object.assign(f, h.flags)
    }
    const moves = (h: Hook) => (MOVES.vertex.test(resolve(h.vertex ?? '', f, where)) || MOVES.world.test(resolve(h.world ?? '', f, where)))
    this.stirs = this.own || hooks.some(moves); this.cut = m.alphaTest > 0 || m.alphaToCoverage || hooks.some((h) => h.holes); this.simple = this.own || m.alphaTest > 0 || m.alphaToCoverage || hooks.some((h) => !h.alike && moves(h)) ? null : { facets: !!m.flatShading, textured: PICS.some((k) => m[k]) || hooks.some((h) => /\buv\b/.test(`${h.vertex}${h.before}${h.surface}${h.holes}`)) }
    this.mine = Object.keys(values).length; this.worn = Object.keys(pics).length; const text = `${code} ${Object.values(f).filter((x) => typeof x === 'string').join(' ')}`; for (const [k, u] of Object.entries(given)) { const kind = kindOf(u.value, k, where); if (new RegExp(`\\b${k}\\b`).test(text) /* whoever lends all that a land has does not make each shader compare and send it in every picture */) (kind ? values : pics)[k] = u }
    this.block = new Block('Values', Object.entries(values).map(([k, u]): Field => ({ name: k, ...kindOf(u.value, k, where)! })), where)
    this.buffer = gpu.device.createBuffer({ label: m.name || m.type, size: this.block.size * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); this.fields = this.block.of(values); this.block.write(this.fields); gpu.device.queue.writeBuffer(this.buffer, 0, this.block.data)
    // Every picture gets its place and, where the code asks for it by name, its sampler.
    const who = (name: string) => { const h = hooks.find((h) => h.corners !== undefined && h.uniforms?.[name]); return !h ? BOTH_STAGES : h.corners!.split(' ').includes(name) ? 1 : h.corners!.includes(`${name}*`) ? BOTH_STAGES : 2 }
    let at = 1; const lines = [this.block.wgsl, '@group(1) @binding(0) var<uniform> m: Values;'], entries: GPUBindGroupLayoutEntry[] = [{ binding: 0, visibility: BOTH_STAGES, buffer: {} }]
    this.pics = Object.entries(pics).map(([name, u]) => {
      const pic = gpu.picture(u.value, u.as && (u.as === 'depth' && gpu.card.kind === 'webgl2' ? 'texture_2d<f32>' : KINDS[u.as])), soft = !this.own && !given[name] || new RegExp(`\\b${name}S\\b`).test(code), visibility = who(name); lines.push(`@group(1) @binding(${at}) var ${name}: ${pic.type};`); entries.push({ binding: at++, visibility, texture: { sampleType: pic.sample, viewDimension: pic.dim, multisampled: !!pic.multi } })
      if (soft) { lines.push(`@group(1) @binding(${at}) var ${name}S: ${pic.compare ? 'sampler_comparison' : 'sampler'};`); entries.push({ binding: at++, visibility, sampler: { type: pic.compare ? 'comparison' : pic.sample === 'float' ? 'filtering' : 'non-filtering' } }) }
      return { name, u, stamp: pic.stamp, type: pic.type, sample: pic.sample, soft }
    })
    this.decl = lines.join('\n'); this.layout = gpu.layout(entries); this.bound.length = 0; this.bind()
  }
  /** What it was bound with, by the stamps of the pictures in it: of two sheets one is painted while the other is read, and they take turns. A shader may read two such pairs: that makes four groups, and each is found again. */ private readonly bound: { of: number[]; group: GPUBindGroup }[] = []
  private bind() {
    const had = this.bound.find((x) => this.pics.every((p, i) => p.stamp === x.of[i])); if (had) { this.group = had.group; return } let at = 1; const entries: GPUBindGroupEntry[] = [{ binding: 0, resource: { buffer: this.buffer! } }]
    for (const p of this.pics) { const pic = this.gpu.picture(p.u.value, p.type); entries.push({ binding: at++, resource: pic.view }); if (p.soft) entries.push({ binding: at++, resource: pic.sampler }) }
    this.group = this.gpu.device.createBindGroup({ label: this.m.name || this.m.type, layout: this.layout, entries }); this.bound.push({ of: this.pics.map((p) => p.stamp), group: this.group }); if (this.bound.length > 4) this.bound.shift()
  }
  /** May some of it be smooth enough to mirror what stands around it? Of what is rough all over the shaders need not know how. */
  private shiny() { const m = this.m as any, { COVER, TIDE, LV_AGE } = this.gpu.turns; return this.own || this.lit && !DULL.test(m.type) && (COVER || TIDE || LV_AGE || smooth(m) || !!m.hooks?.some((h: Hook) => /\brough\b/.test(`${h.surface}${h.worn}${h.ready}`))) }
  /** The shaders for one kind of wearer. */
  program(w: Wearer, way: Way, samples: number): Program {
    const { gpu } = this, bare = way === 'shadow' || way === 'skin', key = `${w.key}|${bare ? 's' + (gpu.turns.GATES ? 'g' : '') + (gpu.turns.VEIL ? 'v' : '') : (samples > 1 ? 'm' : 'o') + (way === 'late' ? 'l' : '') + gpu.turned}`; let p = this.programs.get(key); if (p) return p
    const m = this.m as any, common = bare ? undefined : this.common, where = `The shader of "${m.name || m.type}"`, f: Flags = { ...w.flags, ...this.flags, ...common?.flags, GL: gpu.card.kind === 'webgl2', ...gpu.turns, SOFT: gpu.turns.SOFT && gpu.card.kind !== 'webgl2', NEAR: gpu.turns.NEAR && way === 'solid', SHINE: gpu.turns.SHINE && !bare && !w.flags.SKIN && !w.flags.SWAY && this.shiny() /* nobody looks for a mirror in people, beasts and leaves */, UP: '-1.0', SHADOW: bare }
    if (!this.own) { const a2c = m.alphaToCoverage && (samples > 1 || bare); f.A2C = a2c; f.CUT = !a2c && (m.alphaTest > 0 || m.alphaToCoverage); if (!w.flags.COLOR || !(m.vertexColors || f.COLORS)) f.COLOR = 0; if (!f.MAP && !f.ALPHAMAP && !f.CUTS) f.CUT = f.A2C = 0; if (!w.flags.SWAY) f.WIND = 0; if (f.A2C || f.CUT || f.WIND) f.THIN = 1; if (w.flags.SKIN && f.PEOPLE === undefined) f.PEOPLE = 1; const [snow, wet, flat] = f.PEOPLE ? ['0.65', '0.7', '0.5'] : f.WIND ? ['0.72', '0.35', '0.0'] : ['1.0', '1.0', '0.0']; f.KEEP_SNOW ??= snow; f.KEEP_WET ??= wet; f.KEEP_FLAT ??= flat }
    if (bare) { const q = this.dark(f, where); if (q) { this.programs.set(key, q); return q } }
    let code = this.own ? apart({ code: m.code as string }, new Set(lent(m.code)), '_own').code : SURFACE
    if (!this.own) {
      const given = hooksOf(m), taken = new Set([...names(SURFACE), ...HANDED, ...given.flatMap((h) => lent(h.defs ?? ''))]), hooks = given.map((h, i) => apart(h, taken, `_${i}`))
      const all = (k: keyof Hook, wrap = true) => hooks.map((h) => h[k] ? wrap ? `  { // ${h.name}\n${h[k]}\n  }` : h[k] as string : '').join('\n'); code = code.replace(/^\s*\/\/!(\w+)$/gm, (_, k) => k === 'material' ? this.decl : ['attrs', 'vary', 'defs', 'vertex', 'world', 'clip', 'before', 'surface', 'worn', 'ready', 'lit', 'end', 'holes'].includes(k) ? all(k, !['attrs', 'vary', 'defs'].includes(k)) : '') } else code = code.includes('//!material') ? code.replace('//!material', () => this.decl) : `${this.decl}\n${code}`
    w.rows?.forEach(([name, n], k) => { code = code.replace(/struct\s+In\s*\{[^}]*\}/, (all) => all.replace(new RegExp(`\\b${name}\\s*:\\s*[\\w<>]+[ \\t]*,?`, 'g'), '')).replace(new RegExp(`\\bin\\.${name}\\b`, 'g'), `bone(u32(moreOf(in.slot).y) + ${k}u)${['.x', '.xy', '.xyz', ''][n - 1]}`) })
    const text = finish(`${this.own ? 'diagnostic(off, derivative_uniformity);\n' : ''}${code}`, f, where)
    p = gpu.compile(m.name || m.type, text, where, common); this.programs.set(key, p); return p
  }
  /** What draws nothing but the depth of a thing, if its material neither moves corners nor cuts holes: one shader for all of these. */
  private dark(f: Flags, where: string): Program | undefined {
    if (this.own || f.CUT || f.A2C || f.CUTS || f.POINTS || f.SPRITE || f.MANY || f.HALF && f.GATES) return; const has = (code: string | undefined, sets: RegExp) => !!code && sets.test(resolve(code, f, where))
    if (((this.m as any).hooks as Hook[] | undefined)?.some((h) => has(h.vertex, MOVES.vertex) || has(h.world, MOVES.world))) return
    const own: Flags = { GL: f.GL, SKIN: f.SKIN, COPIES: f.COPIES, LISTED: f.LISTED, WIND: f.WIND, BEND: f.WIND ? f.BEND : 0 }, p = this.gpu.compile('shape', finish(DARK, own, where), where); p.free = true; return p
  }
  /** How the card mixes, tests and writes, for a kind of target. only: which side to leave out, whatever the material says. */
  state(way: Way, only?: GPUCullMode): { key: string; blend?: GPUBlendState; write: number; depthWrite: boolean; depth: GPUCompareFunction; cull: GPUCullMode; bias: [number, number]; stencil?: { face: GPUStencilFaceState; read: number; write: number; ref: number } } {
    const m = this.m as any
    if (way === 'shadow' || way === 'skin') return { key: way, write: 0, depthWrite: true, depth: way === 'skin' ? 'greater-equal' : 'less-equal', cull: 'none', bias: [0, 0] }
    const blend = blendOf(m), stencil = m.stencilWrite ? { face: { compare: STENCIL[m.stencilFunc] ?? 'always', failOp: OPS[m.stencilFail] ?? 'keep', depthFailOp: OPS[m.stencilZFail] ?? 'keep', passOp: OPS[m.stencilZPass] ?? 'keep' } as GPUStencilFaceState, read: m.stencilFuncMask, write: m.stencilWriteMask, ref: m.stencilRef } : undefined
    const s = { blend, write: m.colorWrite ? 15 : 0, depthWrite: m.depthWrite && m.depthTest, depth: m.depthTest ? TURNED[m.depthFunc] ?? 'greater-equal' : 'always' as GPUCompareFunction, cull: only ?? (m.side === FrontSide ? 'back' : m.side === BackSide ? 'front' : 'none') as GPUCullMode, bias: m.polygonOffset ? [-m.polygonOffsetUnits * 48, -m.polygonOffsetFactor] as [number, number] : [0, 0] as [number, number], stencil }
    return { ...s, key: JSON.stringify([blend, s.write, s.depthWrite, s.depth, s.cull, s.bias, stencil]) }
  }
}
const BOTH_STAGES = 3, /** What SURFACE hands from corners to pixels itself. */ HANDED = ['clip', 'at', 'rel', 'face', 'uv', 'color', 'fade', 'id'].map((k) => `v.${k}`)
/** Depth runs from 1 near to 0 far, so every test is turned round. */
const TURNED: Record<number, GPUCompareFunction> = { [NeverDepth]: 'never', [AlwaysDepth]: 'always', [LessDepth]: 'greater', [LessEqualDepth]: 'greater-equal', [EqualDepth]: 'equal', [GreaterEqualDepth]: 'less-equal', [GreaterDepth]: 'less', [NotEqualDepth]: 'not-equal' }
const STENCIL: Record<number, GPUCompareFunction> = { 512: 'never', 513: 'less', 514: 'equal', 515: 'less-equal', 516: 'greater', 517: 'not-equal', 518: 'greater-equal', 519: 'always' }
const OPS: Record<number, GPUStencilOperation> = { 0: 'zero', 7680: 'keep', 7681: 'replace', 7682: 'increment-clamp', 7683: 'decrement-clamp', 34055: 'increment-wrap', 34056: 'decrement-wrap', 5386: 'invert' }
const FACTOR: Record<number, GPUBlendFactor> = { 200: 'zero', 201: 'one', 202: 'src', 203: 'one-minus-src', 204: 'src-alpha', 205: 'one-minus-src-alpha', 206: 'dst-alpha', 207: 'one-minus-dst-alpha', 208: 'dst', 209: 'one-minus-dst', 210: 'src-alpha-saturated', 211: 'constant', 212: 'one-minus-constant' }
const EQUATION: Record<number, GPUBlendOperation> = { 100: 'add', 101: 'subtract', 102: 'reverse-subtract', 103: 'min', 104: 'max' }
function blendOf(m: any): GPUBlendState | undefined {
  const mix = (a: GPUBlendFactor, b: GPUBlendFactor, c: GPUBlendFactor = a, d: GPUBlendFactor = b): GPUBlendState => ({ color: { srcFactor: a, dstFactor: b, operation: 'add' }, alpha: { srcFactor: c, dstFactor: d, operation: 'add' } }), pre = m.premultipliedAlpha
  if (m.blending === NoBlending) return; if (m.blending === CustomBlending) { const op = EQUATION[m.blendEquation ?? AddEquation] ?? 'add', s = FACTOR[m.blendSrc] ?? 'one', d = FACTOR[m.blendDst] ?? 'zero', least = op === 'min' || op === 'max'; return { color: { srcFactor: least ? 'one' : s, dstFactor: least ? 'one' : d, operation: op }, alpha: { srcFactor: least ? 'one' : FACTOR[m.blendSrcAlpha] ?? alphaOf(s), dstFactor: least ? 'one' : FACTOR[m.blendDstAlpha] ?? alphaOf(d), operation: EQUATION[m.blendEquationAlpha] ?? op } } }
  if (m.blending === AdditiveBlending) return pre ? mix('one', 'one') : mix('src-alpha', 'one', 'one', 'one'); if (m.blending === MultiplyBlending) return mix('dst', 'one-minus-src-alpha', 'zero', 'one'); if (m.blending === SubtractiveBlending) return mix('zero', 'one-minus-src', 'zero', 'one')
  if (m.transparent) return pre ? mix('one', 'one-minus-src-alpha') : mix('src-alpha', 'one-minus-src-alpha', 'one', 'one-minus-src-alpha'); return
}
const alphaOf = (f: GPUBlendFactor): GPUBlendFactor => f === 'src' ? 'src-alpha' : f === 'one-minus-src' ? 'one-minus-src-alpha' : f === 'dst' ? 'dst-alpha' : f === 'one-minus-dst' ? 'one-minus-dst-alpha' : f
/** Splits a finished text into what the card needs to know. */
export function readProgram(name: string, text: string, where: string): Omit<Program, 'id' | 'module' | 'common'> {
  const n = number(text, where), vertex = /@vertex\s+fn\s+(\w+)/.exec(n.code)?.[1] ?? fail(`${where} has no function for the corners.`, 'Write one: @vertex fn corner(in: In) -> Vary { … }'), fragment = /@fragment\s+fn\s+(\w+)/.exec(n.code)?.[1] ?? ''
  return { name, text: n.code, attrs: n.attrs, vertex, fragment }
}
export type { Pic }
