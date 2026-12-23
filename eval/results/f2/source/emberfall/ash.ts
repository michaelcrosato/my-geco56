import { THREE, type Game } from 'geco'
import { AT } from './data'

/** The look of the game: everything that grows is ash, and colour comes back in rings around the fires that burn. */
export function ashLand(g: Game) {
  const fires = Array.from({ length: 14 }, () => new THREE.Vector4(0, 0, 0, 0)), uniforms = { uFires: { value: fires }, uMire: { value: new THREE.Vector3(88, -28, 46) }, uCinder: { value: new THREE.Vector3(AT.cinder[0], AT.cinder[1], 44) }, uRidge: { value: new THREE.Vector3(AT.ridge[0], AT.ridge[1], 46) } }
  const done = new WeakSet<THREE.Material>(), names = new Set<string>()
  const wrap = (m: THREE.Material) => {
    if (done.has(m)) return; done.add(m); if (!/^(ground|stone|flora|grass|far|crowd|horizon)/.test(m.name)) { names.add(m.name); return }
    const old = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m)
    m.onBeforeCompile = function (this: any, s: any, r: any) {
      old.call(this, s, r); if (!s.vertexShader.includes('#include <project_vertex>') || !s.fragmentShader.includes('#include <alphatest_fragment>')) return; Object.assign(s.uniforms, uniforms)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAsh;').replace('#include <project_vertex>', '#include <project_vertex>\nvAsh = ( transpose( mat3( viewMatrix ) ) * mvPosition.xyz + cameraPosition ).xz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vAsh; uniform vec4 uFires[14]; uniform vec3 uMire, uCinder, uRidge;`).replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
{ float wob = sin( vAsh.x * 0.9 + sin( vAsh.y * 0.7 ) * 2.0 ) * 0.5 + sin( vAsh.y * 2.3 + vAsh.x * 1.7 ) * 0.25, warm = 0.0, edge = 0.0;
  for ( int i = 0; i < 14; i++ ) { float r = uFires[ i ].z; if ( r <= 0.0 ) continue; float d = distance( vAsh, uFires[ i ].xy ) + wob * min( 2.5, r * 0.12 ); warm = max( warm, 1.0 - smoothstep( r - min( 9.0, r * 0.45 ), r, d ) ); edge += uFires[ i ].w * exp( - abs( d - r ) * 0.8 ); }
  float l = dot( diffuseColor.rgb, vec3( 0.34, 0.5, 0.16 ) ), wm = 1.0 - smoothstep( uMire.z * 0.62, uMire.z, distance( vAsh, uMire.xy ) ), wc = 1.0 - smoothstep( uCinder.z * 0.6, uCinder.z, distance( vAsh, uCinder.xy ) ), wr = 1.0 - smoothstep( uRidge.z * 0.55, uRidge.z, distance( vAsh, uRidge.xy ) );
  vec3 live = diffuseColor.rgb; live = mix( live, l * vec3( 0.62, 1.35, 0.72 ), wm * 0.72 ); live = mix( live, l * vec3( 0.78, 1.42, 0.5 ), wc * 0.6 ); live = mix( live, l * vec3( 0.72, 1.22, 0.86 ), wr * 0.68 );
  vec3 ash = mix( vec3( l ) * vec3( 0.96, 1.0, 1.03 ) * 1.08 + 0.012, diffuseColor.rgb, 0.16 ); ash = mix( ash, l * vec3( 0.66, 0.95, 0.98 ), wm * 0.7 ); ash = mix( ash, l * vec3( 0.62, 0.5, 0.52 ), wc * 0.85 ); ash = mix( ash, l * vec3( 0.92, 1.05, 1.22 ), wr * 0.7 );
  diffuseColor.rgb = mix( ash, live, warm ); totalEmissiveRadiance += vec3( 1.0, 0.42, 0.1 ) * edge; }`)
    }
    m.customProgramCacheKey = () => (key?.() ?? '') + '|ash'; m.needsUpdate = true
  }
  const paint = () => g.scene.traverse((o: any) => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) wrap(m) })
  let n = 0
  return { paint, names, add(x: number, z: number, r: number, slow = 0) { const v = fires[n++]; if (!v) return; v.set(x, z, slow ? 0.1 : r, 0); if (slow) { v.w = r > 30 ? 1.2 : 0.45; g.tween(v, { z: r }, slow); g.tween(v, { w: 0 }, slow) } return v } }
}
