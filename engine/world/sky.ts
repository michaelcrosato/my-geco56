import { BackSide, Color, Mesh, Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { check } from '../core/errors'
import { GLOBALS, setColor } from '../render/chunks'

export interface SkyOptions {
  /** Hour of the day, 0 to 24. Default 14. */
  time?: number
}
declare module '../game' { interface Game { /** Sun, sky, air and the light they give. */ sky(o?: SkyOptions): void } }
export const skyPlugin: Plugin = {
  name: 'sky',
  install(g) {
    g.sky = (o = {}) => {
      check(o, 'SkyOptions', 'g.sky')
      const t = o.time ?? 14, a = (t - 6) / 12 * Math.PI, el = Math.sin(a), r = g.render
      const dir = new Vector3(Math.cos(a), Math.max(0.08, el), 0.45).normalize()
      r.sun.position.copy(dir); r.sun.color.set(el > 0.3 ? '#fff1dc' : '#ffb070'); r.sunPower = 3.4 * Math.min(1, Math.max(0.15, el * 2)); r.ambient = 0.9
      const mat = new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: { z: { value: new Color('#3f83d8') }, h: { value: new Color('#bcd9ee') }, gr: { value: new Color('#7d7a66') }, s: { value: dir }, sc: { value: r.sun.color } }, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position * 100.0, 1.0 ); gl_Position = p.xyww; }', fragmentShader: 'varying vec3 d; uniform vec3 z,h,gr,s,sc; void main(){ vec3 n = normalize(d); vec3 c = mix(h, z, pow(max(n.y,0.0),0.55)); c = mix(c, gr, smoothstep(0.0,-0.25,n.y)); float k = max(dot(n,s),0.0); c += sc * (pow(k,900.0)*18.0 + pow(k,12.0)*0.35); gl_FragColor = vec4(c,1.0); }' })
      const dome = new Mesh(new SphereGeometry(1, 32, 16), mat); dome.frustumCulled = false; dome.renderOrder = -100; g.scene.add(dome)
      const env = new Scene(); const d2 = dome.clone(); env.add(d2); r.setEnvironment(env, 1)
      setColor(GLOBALS.gFogColor, new Color('#bcd4e6')); setColor(GLOBALS.gFogSun, new Color('#ffe2b8')); GLOBALS.gFog.value.set(0.004, 0.02, 0, 15); GLOBALS.gFogMix.value.set(0.9, 8, 0, 0)
    }
  },
  sceneStart() { GLOBALS.gFog.value.set(0, 0.02, 0, 15) },
}
