// Leaves of the photo-scanned trees: light shines through them, crowns shade as soft volumes, and edges stay full from afar.
import { DoubleSide, MeshLambertMaterial, ShaderChunk, Vector4, type MeshStandardMaterial } from 'three'
import { GLOBALS, ownPaint } from './chunks'

/** Lambert light for leaves: some wraps round, some comes through from behind, a little glances off the wax. uLeaf: how much shines through, how much glances off. */
const LIGHT = ShaderChunk.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', /* glsl */`
	float leafWrap = saturate( dot( geometryNormal, directLight.direction ) * 0.6 + 0.4 ); dotNL = mix( dotNL, leafWrap * leafWrap, 0.6 );
	float leafThrough = ( pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 3.0 ) + ( 1.0 - dotNL ) * 0.16 ) * uLeaf.x;
	reflectedLight.directDiffuse += leafThrough * directLight.color * BRDF_Lambert( material.diffuseColor * vec3( 1.25, 1.2, 0.55 ) );
	reflectedLight.directDiffuse += directLight.color * pow( saturate( dot( leafSheen, normalize( directLight.direction + geometryViewDir ) ) ), 18.0 ) * dotNL * uLeaf.y;
	vec3 irradiance = dotNL * directLight.color;`)

/** Turns the plain material of a scanned tree's leaves into one that behaves like leaves. */
export function leafy(m: MeshStandardMaterial, fine: boolean, has = { sway: true, shaded: true }): MeshLambertMaterial {
  const map: any = m.map, size = map?.wide || (map?.image?.width ?? 1024), uniforms = { uLeaf: { value: new Vector4(0.75, 0.035, size, 0) } }
  const l = new MeshLambertMaterial({ map: m.map, normalMap: m.normalMap, color: m.color, side: DoubleSide, vertexColors: has.shaded, alphaTest: fine ? 0 : 0.4 }); l.name = m.name; l.userData = { ...m.userData, leaf: true, herb: !m.userData.leaf }; l.alphaToCoverage = fine; if (fine) l.alphaTest = 0
  if (has.sway) l.defines = { ...l.defines, GECO_WIND: '0.5' }; l.normalScale.set(1.1, 1.1)
  l.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, GLOBALS, uniforms, ownPaint(l))
    // leaves would throw stripes of shadow on the card they lie on, so they look for shade a little nearer to the sun
    s.vertexShader = s.vertexShader.replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\nuniform vec3 gSunDir;').replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>\n#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0\nvSunShadowWorldPosition.xyz += ( gSunDir * 0.35 + normalize( shadowWorldNormal ) * 0.35 ) * min( 1.0, 0.25 * length( position ) );\n#endif`)
    s.fragmentShader = s.fragmentShader.replace('#include <lights_lambert_pars_fragment>', 'uniform vec4 uLeaf; vec3 leafSheen;\n' + LIGHT)
      .replace('#include <map_fragment>', /* glsl */`{ vec4 t = texture2D( map, vMapUv ); vec2 q = vMapUv * uLeaf.z, dx = dFdx( q ), dy = dFdy( q ); float lod = max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) ), a = t.a * ( 1.0 + lod * 0.07 );
        #ifdef ALPHA_TO_COVERAGE
          a = clamp( ( a - 0.42 ) / max( fwidth( a ), 0.02 ) + 0.5, 0.0, 1.0 ); if ( a < 0.02 ) discard;
        #endif
        diffuseColor *= vec4( t.rgb, a ); }`)
      .replace('float faceDirection', 'float unusedFace').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ), nonPerturbedNormal = normal;\n#ifdef USE_NORMALMAP_TANGENTSPACE\nmat3 tbn = getTangentFrame( - vViewPosition, normal, vNormalMapUv );\n#endif').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nleafSheen = normal;')
  }
  l.customProgramCacheKey = () => 'geco-leafy' + fine + has.sway; return l
}
