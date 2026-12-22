// Magic and shock rings, from the flat fluid in page-fluid.ts. All are greys to be coloured by the game: fire, frost, poison or holy light.
import { clamp } from './img.mjs'

const V = (s) => s.replace(/\s+/g, ' ')
/** flow: how light is carried. push: what stirs the fluid. paint: where light comes in. See page-fluid.ts. Loops repeat after T seconds by themselves. */
export const FLUIDS = {
  magic_burst: { tags: 'magic burst spell cast impact explosion energy wisps', frames: 24, across: 6, cell: [192, 192], fps: 22, heat: true, peak: 5, sim: {
    steps: 3, step: 1 / 90, curl: 0.16, drag: 1.2, fade: [0.5, 4.2], most: 3, edge: 0.88, gain: 9,
    flow: V(`v += blast( p, 1.25 * exp( -t * 5.0 ), 0.16 ) + vec2( -p.y, p.x ) * 5.0 * exp( -t * 3.0 ) * exp( -r * r * 5.0 ) + whirls( p, 3.2, 9.0 ) * 0.62 * smoothstep( 0.0, 0.2, t );`),
    push: V(`v += normalize( p + 1e-4 ) * smoothstep( 0.12, 0.0, t ) * 46.0 * smoothstep( 0.32, 0.1, r ) * gn( vec2( a * 3.5, 3.0 ) );`),
    paint: V(`d += 90.0 * smoothstep( 0.06, 0.0, t ) * smoothstep( 0.16, 0.06, r ) * ( pow( abs( sin( a * 9.0 + 6.0 * gn( p * 14.0 ) ) ), 3.0 ) + 0.8 * abs( gn( p * 22.0 ) ) );`) } },
  magic_swirl: { tags: 'magic swirl vortex aura portal spiral charge whirl loop', frames: 32, across: 8, cell: [160, 160], fps: 20, heat: true, loop: true, peak: 4, sim: {
    steps: 3, step: 1 / 60, skip: 64, fade: 1.5, most: 3, edge: 0.35, gain: 8, zoom: 1.04,
    flow: V(`v += ( vec2( -p.y, p.x ) * 2.5 - p * 0.62 ) / max( r, 0.16 ) + whirls( p, 2.6, 1.6 ) * 0.3;`),
    paint: V(`for ( float i = 0.0; i < 3.0; i ++ ) { float b = i * TAU / 3.0 + t * TAU / 3.0 / 1.6; vec2 c = vec2( cos( b ), sin( b ) ) * 0.84; d += 20.0 * smoothstep( 0.085, 0.0, length( p - c ) ); }`) } },
  magic_orb: { tags: 'magic orb energy ball plasma spell projectile charge loop', frames: 32, across: 8, cell: [128, 128], fps: 20, heat: true, loop: true, peak: 5, sim: {
    steps: 3, step: 1 / 60, skip: 48, fade: 3.4, most: 3, edge: 0.6, gain: 9, zoom: 1.55,
    flow: V(`v += whirls( p, 3.4, 1.6 ) * 0.85 - p * 1.5 * smoothstep( 0.25, 0.62, r ) + vec2( -p.y, p.x ) * 0.8;`),
    paint: V(`d += 7.0 * smoothstep( 0.5, 0.42, r ) * smoothstep( 0.26, 0.46, r ) + 16.0 * smoothstep( 0.2, 0.0, r );`) } },
  magic_rise: { tags: 'magic rise heal levelup buff aura wisps upward column loop', frames: 32, across: 8, cell: [128, 224], fps: 20, heat: true, loop: true, peak: 4, foot: true, sim: {
    steps: 3, step: 1 / 60, skip: 72, fade: 1.15, most: 3, edge: 0.45, gain: 8, zoom: 1.75, cy: 0.5,
    flow: V(`v += vec2( 0.0, 1.15 ) + whirls( p * vec2( 1.0, 0.7 ), 2.4, 1.6 ) * 0.42 - vec2( p.x * 0.9, 0.0 );`),
    paint: V(`for ( float i = 0.0; i < 7.0; i ++ ) { float k = mod( i * 3.0, 7.0 ), x = ( i - 3.0 ) * 0.125, g = pow( 0.5 + 0.5 * sin( TAU * ( t / 1.6 + k / 7.0 ) ), 3.0 ); d += 26.0 * g * smoothstep( 0.05, 0.0, length( ( p - vec2( x, -0.9 ) ) * vec2( 1.0, 0.5 ) ) ); }`) } },
  ring_burst: { tags: 'shockwave ring burst dust blast wave nova impact ground', frames: 20, across: 5, cell: [192, 192], fps: 26, heat: true, peak: 3, sim: {
    steps: 3, step: 1 / 90, curl: 0.18, drag: 1.5, fade: [0.2, 5.5], most: 3, edge: 0.5, gain: 9,
    flow: V(`v += blast( p, 1.9 * exp( -t * 4.6 ), 0.1 ) + whirls( p, 5.0, 9.0 ) * 0.42 * smoothstep( 0.03, 0.3, t );`),
    push: V(`v += normalize( p + 1e-4 ) * smoothstep( 0.08, 0.0, t ) * 30.0 * smoothstep( 0.3, 0.1, r ) * gn( vec2( a * 7.0, 2.0 ) );`),
    paint: V(`d += 330.0 * step( t, 0.012 ) * smoothstep( 0.05, 0.0, abs( r - 0.12 ) ) * ( 0.6 + 0.8 * gn( p * 30.0 ) );`) } },
}
/** Turns the pictures that came back into frames for a sheet. */
export function toFrames(job, list) {
  const im = list.map((s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) }), top = Math.max(...im.map((f) => { const a = Float32Array.from(f).sort(); return a[Math.floor(a.length * 0.995)] })) || 1
  return im.map((f) => {
    const g = f.map((v) => clamp(v / top) ** 1.2 * (job.peak ?? 1)); return { rgb: [g, g, g] }
  })
}
