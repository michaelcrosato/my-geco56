// The light of a hand torch: a hot middle, a plateau with the smear and the faint rings of its lens, a clear edge, and soft spill around it.
// One cone light draws all of it, so a torch costs a phone no more than any lamp. Lamps with beam: true wear it.
import { ShaderChunk } from 'three'

/** Added to the decay of a cone light, says that it is a torch. */
export const TORCH = 10
/** Width of the beam itself, as a share of the whole cone with its spill. */
export const CORE = 0.44
/** A beam does not start in a point: it fades as if it came from so many metres behind the lens, and what is near is not burnt. */
export const BACK = 1.2
/** How fast it fades with the distance, as the hand that turns it down close to a wall reckons. */
export const FALL = 1.85
const BEAM = /* glsl */`
float gecoBeam( const in vec3 d, const in vec3 axis, const in float outer ) {
  float c = dot( d, axis ); if ( c <= outer ) return 0.0;
  float r = acos( min( c, 0.999999 ) ) / acos( outer ); vec3 u = normalize( cross( axis, abs( axis.y ) < 0.9 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ) ) ); vec2 q = vec2( dot( d, u ), dot( d, cross( axis, u ) ) ); float a = atan( q.y, q.x + 1e-6 );
  float e = ${CORE.toFixed(2)} * ( 1.0 + 0.022 * sin( a * 2.0 + 0.7 ) + 0.012 * sin( a * 5.0 + 2.1 ) ), x = r / e, beam = smoothstep( 1.16, 0.74, x );
  float lens = 1.0 + 0.1 * sin( x * 15.0 + 1.4 * sin( a * 3.0 + 1.0 ) ) * smoothstep( 0.2, 0.7, x ) + 0.06 * sin( a * 4.0 + x * 5.0 ) * smoothstep( 0.1, 0.5, x );
  float spill = 1.0 - r; return beam * ( 0.36 + 1.05 * exp( -x * x * 5.0 ) + 0.1 * exp( -pow2( ( x - 0.86 ) * 11.0 ) ) ) * lens + 0.15 * spill * spill * ( 1.0 + spill );
}
`
/** @internal */
export function patchBeam() {
  const C = ShaderChunk as Record<string, string>, at = 'float getSpotAttenuation(', was = 'getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos )', far = 'getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay )'
  for (const s of [at, was, far]) if (!C.lights_pars_begin.includes(s)) throw new Error(`three.js has changed: "${s}" is no longer in lights_pars_begin.`)
  C.lights_pars_begin = C.lights_pars_begin.replace(at, () => BEAM + at).replace(was, () => `spotLight.decay > ${TORCH.toFixed(1)} ? gecoBeam( light.direction, spotLight.direction, spotLight.coneCos ) : ${was}`).replace(far, () => `( spotLight.decay > ${TORCH.toFixed(1)} ? ( getDistanceAttenuation( lightDistance + ${BACK.toFixed(1)}, spotLight.distance, spotLight.decay - ${TORCH.toFixed(1)} ) ) : ${far} )`)
}
