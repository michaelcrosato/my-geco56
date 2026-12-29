// What a guide looks like in the world: a column of light over the place, a ring around its foot, and arrows on the ground along the way there.
// The column is worked out for every pixel from how much of it lies in the line of sight, so it has no edges and looks the same from all sides. Far away it
// grows, so that it is seen over woods and houses; behind walls a breath of it is left. Ring and arrows are painted on whatever ground there is.
import { BackSide, BoxGeometry, Color, CustomBlending, CylinderGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, Vector3, type Object3D } from 'three'
import { Shader, type ShaderOptions } from '../../gpu/shader'

const COLUMN = /* wgsl */`#include object, air, behind, noise
struct In { position: vec3f, slot: u32 }
struct Vary { at: vec3f }
/// How wide and how high it is from here.
fn grown() -> vec2f { let far = distance(g.eye, m.foot); return vec2f(max(m.r, far * mix(0.0042, 0.006, smoothstep(130.0, 600.0, far))), clamp(far * 0.3, m.tall, max(m.tall * 8.0, far * 0.14))); }
@vertex fn corner(in: In) -> Vary { let s = grown(); var v: Vary; v.at = m.foot + in.position * vec3f(s.x * 1.04, s.y, s.x * 1.04); v.clip = g.viewProj * vec4f(v.at, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let s = grown(); let d = select(g.look, normalize(v.at - g.eye), g.persp > 0.5); let off = m.foot - v.at;
  // where the line of sight comes nearest to the middle, but not above or below the column
  var t = dot(off.xz, d.xz) / max(dot(d.xz, d.xz), 1e-4); let up = select(-1.0, 1.0, d.y >= 0.0) * max(abs(d.y), 1e-4); let low = off.y / up; let high = (off.y + s.y) / up; t = clamp(t, min(low, high), max(low, high));
  let at = v.at + d * t; let x = distance(at.xz, m.foot.xz) / s.x; if (x >= 1.0) { discard; }
  let body = pow(1.0 - x * x, 1.5); let y = clamp((at.y - m.foot.y) / s.y, 0.0, 1.0); let rise = 0.8 + 0.2 * noise2(vec2f(x * 2.0 + 5.0, at.y * 1.3 / s.x - g.time * 2.2));
  let near = smoothstep(s.x + 0.5, s.x + 4.0, distance(g.eye.xz, m.foot.xz)); let seen = mix(0.17, 1.0, smoothstep(-0.2, 0.5, behindDepth(screenUv(v.clip)) - dot(at - g.eye, g.look)));
  // From hundreds of metres it is a thread in the haze: there it shines more, and up to its end.
  let away = smoothstep(130.0, 600.0, distance(g.eye, m.foot)); let a = min(body * pow(1.0 - y, 1.6 - 0.9 * away) * rise * near * seen * m.k * (1.0 + 0.9 * away) * (1.0 - (0.55 - 0.3 * away) * airAmount(at, g.eye)), 1.0); if (a < 0.004) { discard; }
  return vec4f(mix(m.color, vec3f(1), pow(1.0 - x, 3.0) * 0.45) * g.white * 1.15 * a, a * (0.62 + 0.3 * away));
}`
/** kind 0: an arrow that points along .to; 1: a ring. how: kind, strength, a number that runs along the way, and how much the ground rises along .to. */
const GROUND = /* wgsl */`#include object, air, behind
struct In { position: vec3f, at: vec4f, to: vec4f, how: vec4f }
struct Vary { @flat at: vec4f, @flat to: vec4f, @flat how: vec4f, on: vec3f }
@vertex fn corner(in: In) -> Vary {
  let p = in.position * 2.0; let z = p.z * in.to.w; var v: Vary; v.at = in.at; v.to = in.to; v.how = in.how;
  v.on = in.at.xyz + vec3f(in.to.x * z - in.to.y * p.x * in.to.z, p.y * in.at.w + in.how.w * z, in.to.y * z + in.to.x * p.x * in.to.z); v.clip = g.viewProj * vec4f(v.on, 1); return v;
}
fn band(d: f32, w: f32) -> f32 { let a = fwidth(d) + 1e-5; return smoothstep(w + a, w - a, abs(d)); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let P = behindPlace(v.clip, v.on); let n = cross(dpdx(P), dpdy(P)); let flat = smoothstep(0.35, 0.7, abs(n.y) / max(length(n), 1e-9)); let q = P - v.at.xyz; let z = dot(q.xz, v.to.xy); let x = q.x * -v.to.y + q.z * v.to.x; let y = q.y - v.how.w * z;
  let u = abs(x) / v.to.z; let w = z / v.to.w; let c = w + u * 0.86 - 0.36; let arrow = band(c, 0.29) * band(u, 0.93); let shade = smoothstep(0.66, 0.29, abs(c)) * smoothstep(1.0, 0.86, u);
  let r = length(q.xz) / v.to.z; let ring = band(r - 0.93, 0.028); let wave = fract(g.time * 0.45); let run = smoothstep(0.1, 0.0, abs(r - wave * 0.93)) * (1.0 - wave) * step(r, 0.93); let wash = smoothstep(0.2, 0.93, r) * step(r, 0.93);
  let one = v.how.x > 0.5; let beat = 0.62 + 0.38 * smoothstep(0.55, 1.0, sin((v.how.z * 0.16 + g.time * 0.62) * 6.2832) * 0.5 + 0.5);
  let bright = select(arrow * beat, max(ring, run * 0.4), one); let much = max(bright, select(shade * 0.42, wash * 0.2, one)); let on = v.how.y * m.k * flat * smoothstep(1.0, 0.7, abs(y) / v.at.w) * (1.0 - airAmount(P, g.eye)); let a = much * on; if (a < 0.004) { discard; }
  return vec4f(mix(m.color * 0.12, mix(m.color, vec3f(1), 0.24) * g.white, bright / max(much, 1e-3)) * a, a * 0.9);
}`
/** One arrow or ring on the ground. */
export interface GroundMark { x: number; y: number; z: number; /** Half its height: what lies further from the ground is not painted. */ deep: number; dx: number; dz: number; /** Half its width and length. */ w: number; l: number; kind: 0 | 1; k: number; run: number; rise: number }
const MOST = 18
let column: CylinderGeometry | undefined, box: BoxGeometry | undefined
const blend: Partial<ShaderOptions> = { side: BackSide, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }
/** All that is seen of a guide in one view. */
export class GuideLook {
  readonly foot = new Vector3(); readonly color = new Color(); /** How strongly it is shown, 0 to 1. */ readonly k = { value: 0 }; readonly r = { value: 1 }; readonly tall = { value: 8 }; beam = true; private n = 0
  private body: Mesh; private marks: Mesh; private at: InstancedBufferAttribute; private to: InstancedBufferAttribute; private how: InstancedBufferAttribute
  constructor(into: Object3D) {
    column ??= new CylinderGeometry(1, 1, 1, 12, 1).translate(0, 0.5, 0) as CylinderGeometry; box ??= new BoxGeometry(1, 1, 1); const { k, r, tall } = this, color = { value: this.color }, list = () => { const a = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); a.setUsage(DynamicDrawUsage); return a }
    this.body = new Mesh(column, new Shader({ name: 'guide column', code: COLUMN, uniforms: { foot: { value: this.foot }, color, k, r, tall }, ...blend } as ShaderOptions))
    const geo = new InstancedBufferGeometry(); geo.setAttribute('position', box.attributes.position); geo.setIndex(box.index); geo.setAttribute('at', this.at = list()); geo.setAttribute('to', this.to = list()); geo.setAttribute('how', this.how = list()); geo.instanceCount = 0
    this.marks = new Mesh(geo, new Shader({ name: 'guide marks', code: GROUND, uniforms: { color, k }, ...blend } as ShaderOptions))
    for (const [m, order] of [[this.body, 7], [this.marks, -7]] as const) { m.frustumCulled = m.matrixAutoUpdate = m.visible = false; m.renderOrder = order; m.name = (m.material as Shader).name; m.userData.noCollide = true; into.add(m) }
  }
  /** What lies on the ground just now. */
  lay(l: readonly GroundMark[]) {
    const n = this.n = Math.min(MOST, l.length); for (let i = 0; i < n; i++) { const m = l[i]; this.at.setXYZW(i, m.x, m.y, m.z, m.deep); this.to.setXYZW(i, m.dx, m.dz, m.w, m.l); this.how.setXYZW(i, m.kind, m.k, m.run, m.rise) }
    ;(this.marks.geometry as InstancedBufferGeometry).instanceCount = n; for (const a of [this.at, this.to, this.how]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true }
  }
  /** Is it in the view that is drawn next? */
  show(on: boolean) { on &&= this.k.value > 0.01; this.body.visible = on && this.beam; this.marks.visible = on && this.n > 0 }
  remove() { for (const m of [this.body, this.marks]) { m.removeFromParent(); (m.material as Shader).dispose() } this.marks.geometry.dispose() }
}
