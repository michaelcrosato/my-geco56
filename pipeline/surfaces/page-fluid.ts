// Runs in the browser: a flat fluid on the graphics card, for magic, ink and shock rings. Light is carried by a flow that a scene describes
// (`flow`), plus one the fluid works out by itself from what pushes it (`push`). Seeded, so the same scene always gives the same frames.
const N = 768
let gl: WebGL2RenderingContext, prog: Record<string, any> = {}
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 q; out vec4 o; const float E = 1.0 / ${N}.0, TAU = 6.2831853; uniform float uT, uDt;
vec2 h2( vec2 p ) { return fract( sin( vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 ) * 2.0 - 1.0; }
float gn( vec2 p ) { vec2 i = floor( p ), f = fract( p ), u = f * f * ( 3.0 - 2.0 * f ); return mix( mix( dot( h2( i ), f ), dot( h2( i + vec2( 1, 0 ) ), f - vec2( 1, 0 ) ), u.x ), mix( dot( h2( i + vec2( 0, 1 ) ), f - vec2( 0, 1 ) ), dot( h2( i + 1.0 ), f - 1.0 ), u.x ), u.y ); }
/* a swirling flow without sources, f whirls across, that comes back after T seconds */
vec2 swirl( vec2 p, float f, float T ) { float e = 0.02, w = TAU * uT / T; vec2 s = p * f + 0.6 * vec2( cos( w ), sin( w ) ); return vec2( gn( s + vec2( 0, e ) ) - gn( s - vec2( 0, e ) ), gn( s - vec2( e, 0 ) ) - gn( s + vec2( e, 0 ) ) ) / ( 2.0 * e ); }
vec2 whirls( vec2 p, float f, float T ) { return swirl( p, f, T ) + 0.6 * swirl( p + 3.7, f * 2.1, T ) + 0.4 * swirl( p - 5.1, f * 4.3, T ); }
/* an explosion at the middle: strong inside R, spreading thinner with distance */
vec2 blast( vec2 p, float Q, float R ) { float r = length( p ); return p * Q * min( 1.0 / ( R * R ), 1.0 / max( r * r, 1e-5 ) ); }
`
/** Moves a field along the flow, then puts back the detail that moving it blurred (MacCormack), kept inside its neighbours. */
const advect = (flow: string) => `uniform sampler2D uV, uS; uniform vec4 uKeep; vec2 F( vec2 x ) { vec2 p = x * 2.0 - 1.0, v = vec2( 0.0 ); float t = uT, r = length( p ), a = atan( p.y, p.x ); ${flow} return v * 0.5 + texture( uV, x ).xy; }
void main() { vec2 m = q - 0.5 * uDt * F( q ), a = q - uDt * F( m ); vec4 f = texture( uS, a ); vec2 b = a + uDt * F( m ); vec4 r = f + 0.5 * ( texture( uS, q ) - texture( uS, b ) );
  vec2 c = ( floor( a / E - 0.5 ) + 0.5 ) * E; vec4 s0 = texture( uS, c ), s1 = texture( uS, c + vec2( E, 0 ) ), s2 = texture( uS, c + vec2( 0, E ) ), s3 = texture( uS, c + E ); r = clamp( r, min( min( s0, s1 ), min( s2, s3 ) ), max( max( s0, s1 ), max( s2, s3 ) ) );
  o = r * uKeep * smoothstep( 0.0, 0.03, min( min( q.x, 1.0 - q.x ), min( q.y, 1.0 - q.y ) ) ); }`
const SRC: Record<string, string> = {
  div: `uniform sampler2D uV; void main() { o = vec4( 0.5 * ( texture( uV, q + vec2( E, 0 ) ).x - texture( uV, q - vec2( E, 0 ) ).x + texture( uV, q + vec2( 0, E ) ).y - texture( uV, q - vec2( 0, E ) ).y ) / E, 0, 0, 1 ); }`,
  jacobi: `uniform sampler2D uP, uD; void main() { o = vec4( ( texture( uP, q + vec2( E, 0 ) ).x + texture( uP, q - vec2( E, 0 ) ).x + texture( uP, q + vec2( 0, E ) ).x + texture( uP, q - vec2( 0, E ) ).x - texture( uD, q ).x * E * E ) * 0.25, 0, 0, 1 ); }`,
  grad: `uniform sampler2D uP, uV; void main() { vec2 g = vec2( texture( uP, q + vec2( E, 0 ) ).x - texture( uP, q - vec2( E, 0 ) ).x, texture( uP, q + vec2( 0, E ) ).x - texture( uP, q - vec2( 0, E ) ).x ) * 0.5 / E; o = vec4( texture( uV, q ).xy - g, 0, 1 ); }`,
  /* strengthens small whirls that the grid smooths away */
  whirl: `uniform sampler2D uV; uniform float uCurl; float w( vec2 p ) { return texture( uV, p + vec2( E, 0 ) ).y - texture( uV, p - vec2( E, 0 ) ).y - texture( uV, p + vec2( 0, E ) ).x + texture( uV, p - vec2( 0, E ) ).x; }
void main() { vec2 g = vec2( abs( w( q + vec2( E, 0 ) ) ) - abs( w( q - vec2( E, 0 ) ) ), abs( w( q + vec2( 0, E ) ) ) - abs( w( q - vec2( 0, E ) ) ) ); g /= length( g ) + 1e-5; o = vec4( texture( uV, q ).xy + vec2( g.y, -g.x ) * w( q ) * uCurl, 0, 1 ); }`,
  /* what the eye sees: thin sheets of light are brightest where they turn edge on */
  look: `uniform sampler2D uS; uniform float uEdge, uGain; void main() { float s = texture( uS, q ).x; vec2 g = vec2( texture( uS, q + vec2( 1.5 * E, 0 ) ).x - texture( uS, q - vec2( 1.5 * E, 0 ) ).x, texture( uS, q + vec2( 0, 1.5 * E ) ).x - texture( uS, q - vec2( 0, 1.5 * E ) ).x ); o = vec4( mix( s, length( g ) * uGain, uEdge ), 0, 0, 1 ); }`,
}
const compile = (frag: string) => { const p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; out vec2 q; void main() { q = a * 0.5 + 0.5; gl_Position = vec4( a, 0, 1 ); }'], [gl.FRAGMENT_SHADER, HEAD + frag]] as [number, string][]) { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) + '\n' + s); gl.attachShader(p, x) } gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return p }
const target = () => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, N, 0, gl.RGBA, gl.FLOAT, null); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f } }
type T = ReturnType<typeof target>
function run(p: WebGLProgram, to: T, uni: Record<string, any>) { gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, N, N); let unit = 0; for (const k in uni) { const l = gl.getUniformLocation(p, k), v = uni[k]; if (v?.t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.t); gl.uniform1i(l, unit++) } else if (typeof v === 'number') gl.uniform1f(l, v); else gl.uniform4fv(l, v) } gl.drawArrays(gl.TRIANGLES, 0, 3) }

export function init() {
  gl = document.createElement('canvas').getContext('webgl2')!; gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); gl.bindVertexArray(gl.createVertexArray()); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  for (const k in SRC) prog[k] = compile(SRC[k])
}
/**
 * o.flow, o.push (vec2 v, in half widths a second) and o.paint (float d, light a second) are GLSL for a place p (-1..1, y up), its distance r and
 * angle a from the middle, at time t. Returns o.frames pictures of o.w × o.h as base64 floats, one value per point.
 */
export async function simulate(o: any) {
  const V = [target(), target()], S = [target(), target()], P = [target(), target()], D = target(), L = target(), move = compile(advect(o.flow ?? '')), live = !!o.push
  const add = live && compile(`uniform sampler2D uV; void main() { vec2 p = q * 2.0 - 1.0, v = vec2( 0.0 ); float t = uT, r = length( p ), a = atan( p.y, p.x ); ${o.push} o = texture( uV, q ) + vec4( v * 0.5 * uDt, 0, 0 ); }`), paint = compile(`uniform sampler2D uS; void main() { vec2 p = q * 2.0 - 1.0; float d = 0.0, t = uT, r = length( p ), a = atan( p.y, p.x ); ${o.paint} o = vec4( min( texture( uS, q ).x + d * uDt, ${(o.most ?? 4).toFixed(2)} ), 0, 0, 1 ); }`)
  const uDt = o.step ?? 1 / 60, total = (o.skip ?? 0) + o.frames, out: string[] = [], raw = new Float32Array(N * N * 4), keepV = Math.exp(-uDt * (o.drag ?? 0.4)); let uT = 0
  for (let f = 0; f < total; f++) {
    for (let k = 0; k < o.steps; k++) {
      if (live) {
        run(move, V[1], { uV: V[0], uS: V[0], uDt, uT, uKeep: [keepV, keepV, 1, 1] }); V.reverse(); run(add as WebGLProgram, V[1], { uV: V[0], uT, uDt }); V.reverse(); run(prog.whirl, V[1], { uV: V[0], uCurl: o.curl ?? 0.2 }); V.reverse()
        run(prog.div, D, { uV: V[0] }); for (let j = 0; j < 50; j++) { run(prog.jacobi, P[1], { uP: P[0], uD: D }); P.reverse() } run(prog.grad, V[1], { uP: P[0], uV: V[0] }); V.reverse()
      }
      const ks = Math.exp(-uDt * (typeof o.fade === 'number' ? o.fade : o.fade[0] + o.fade[1] * uT)); run(paint, S[1], { uS: S[0], uT, uDt }); S.reverse(); run(move, S[1], { uV: V[0], uS: S[0], uDt, uT, uKeep: [ks, ks, 1, 1] }); S.reverse(); uT += uDt
    }
    if (f < (o.skip ?? 0)) continue
    run(prog.look, L, { uS: S[0], uEdge: o.edge ?? 0, uGain: o.gain ?? 6 }); gl.readPixels(0, 0, N, N, gl.RGBA, gl.FLOAT, raw); const { w, h } = o, bw = N / (o.zoom ?? 1) / w, im = new Float32Array(w * h), cy = N * (o.cy ?? 0.5), n = Math.max(3, Math.ceil(bw))
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = Math.floor(N / 2 + (x - w / 2 + (i + 0.5) / n) * bw), v = Math.floor(cy - (y - h / 2 + (j + 0.5) / n) * bw); if (u >= 0 && v >= 0 && u < N && v < N) s += raw[(v * N + u) * 4] } im[y * w + x] = s / (n * n) }
    const b = new Uint8Array(im.buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); out.push(btoa(s)); await new Promise((r) => setTimeout(r, 0))
  }
  for (const x of [...V, ...S, ...P, D, L]) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f) } return out
}
