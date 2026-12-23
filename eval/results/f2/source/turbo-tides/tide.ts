// The tide: low water opens the shortcut, high water floods it and sends surf over the road that carries whoever rides it.
import { THREE, GLOBAL_PARS, globalUniforms, type Game } from 'geco'
import { TIDE, type Course } from './data'

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x: number) => x * x * (3 - 2 * x)

export class Tide {
  /** 0 low water, 1 high water. */ k: number
  /** Where it is going, and seconds until it turns again. */ to: 'low' | 'high'; left = TIDE.hold
  readonly water: any; private lanes: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; pads: any[] }[] = []; private riding = false; private gates: { open: any[]; shut: any[] } = { open: [], shut: [] }; private wasOpen?: boolean; private warned = false
  running = false
  constructor(readonly g: Game, readonly track: any, readonly c: Course, water: any) {
    this.water = water; this.base = water?.level ?? 0; this.to = c.first; this.k = c.first === 'low' ? 0 : 1; this.left = c.start; this.apply()
    for (const s of c.surf) this.lane(s.t, s.side)
    this.gate()
  }
  get level() { return this.c.low + (this.c.high - this.c.low) * ease(this.k) }
  /** Can the shortcut be driven? */ get open() { return this.k < 0.42 }
  get moving() { return this.k !== (this.to === 'low' ? 0 : 1) }
  /** Turns the tide now. */
  turn() { this.to = this.to === 'low' ? 'high' : 'low'; this.left = TIDE.hold + TIDE.move; this.warned = false; this.g.emit('tide', this.to) }
  private base = 0; private apply() { const w = this.water; if (!w) return; w.level = this.level; if (this.c.id !== 'cinder') return
    // The sea follows its level by itself; a pool is built at one height, so its surface is moved.
    const by = this.level - this.base; if (Math.abs(by) < 1e-4) return; this.base = this.level; const p = w.mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + by); p.needsUpdate = true }
  tick(dt: number, race: any) {
    const g = this.g, goal = this.to === 'low' ? 0 : 1
    if (this.running) { this.left -= dt; if (this.left < TIDE.warn && !this.warned) { this.warned = true; g.emit('tidewarn', this.to === 'low' ? 'high' : 'low') } if (this.left <= 0) this.turn() }
    if (this.k !== goal) { const d = dt / TIDE.move; this.k = goal > this.k ? Math.min(goal, this.k + d) : Math.max(goal, this.k - d) } this.apply()
    const ride = this.k > 0.6; if (ride !== this.riding) { this.riding = ride; for (const l of this.lanes) for (const p of l.pads) { const i = this.track.pads.indexOf(p); if (ride && i < 0) this.track.pads.push(p); else if (!ride && i >= 0) this.track.pads.splice(i, 1) } }
    if (this.open !== this.wasOpen) { this.wasOpen = this.open; for (const e of this.gates.open) e._ob.visible = this.open; for (const e of this.gates.shut) e._ob.visible = !this.open }
    if (race) for (const r of race.racers) {
      if (r.driver && !r.driver.tidal) this.pilot(r)
      // Caught by the tide: slow going, but never stuck. The water shoves everybody on to the far side.
      const v = r.vehicle; if (v.near.cut >= 0 && v.surface === 'water' && v.speed < 13 && !v.spinning && !v.held) { const a = this.track.cutAt(0, clamp(((v.near.t - this.track.cuts[0].from + 1) % 1) / ((this.track.cuts[0].to - this.track.cuts[0].from + 1) % 1))); v.vel.addScaledVector(a.dir, 34 * dt); v.sunk = Math.min(v.sunk, 0.5) }
    }
  }
  /** Teaches a computer driver the shortcut: it reads the lamps, makes up its mind once a lap, and steers in at the fork. */
  private pilot(r: any) {
    const d = r.driver, T = this.track, b = T.cuts[0], v = r.vehicle, think = d.think.bind(d); d.tidal = true; if (!b) return; let lap = -1, go = false
    d.think = (dt: number, scene: any) => {
      const len = T.length, past = ((v.near.t - b.from + 1.5) % 1 - 0.5) * len, on = v.near.cut >= 0; d.seen = 0; if (!on) d.cut = -1
      if (past > -30 && past < 0 && lap !== r.lap) { lap = r.lap; go = this.open && this.to === 'low' && this.left > 5 && !r.done && this.g.chance((r.vehicle.rider?.name === 'Bubbles' ? 0.95 : 0.2 + 0.45 * d.traits.skill) * (r.player ? 0 : 1)); if (d.always) go = this.open }
      const idle = think(dt, scene); if (!go || on || past < -12 || past > 46) { if (past > 46 && past < 90) go = false; return idle }
      const near = T.cutAt(0, Math.max(0.02, (past + 13) / b.line.length)), dx = near.pos.x - v.pos.x, dz = near.pos.z - v.pos.z, want = Math.atan2(dx, dz), have = v.speed > 4 ? Math.atan2(v.vel.x, v.vel.z) : v.yaw, err = Math.atan2(Math.sin(want - have), Math.cos(want - have))
      v.drive({ steer: clamp(-err * 2.4, -1, 1), drift: false, gas: Math.abs(err) > 0.7 ? 0.5 : 1, brake: 0 }); return idle
    }
  }
  frame() { for (const l of this.lanes) { l.mat.uniforms.on.value = clamp((this.k - 0.35) / 0.4); l.mesh.visible = this.k > 0.35 } }
  /** A stretch of running water on the road, with boost underneath while it runs. */
  private lane(t: number, side: number) {
    const T = this.track, long = 26, w = 2.3, s0 = t * T.length, n = 26, pos: number[] = [], uv: number[] = [], idx: number[] = []
    for (let i = 0; i <= n; i++) for (let c = 0; c <= 6; c++) { const a = T.along(s0 + (i / n) * long, side + (c / 6 * 2 - 1) * w), y = 0.075 + 0.05 * Math.sin(c / 6 * Math.PI); pos.push(a.pos.x + a.up.x * y, a.pos.y + a.up.y * y, a.pos.z + a.up.z * y); uv.push(c / 6, i / n) }
    for (let i = 0; i < n; i++) for (let c = 0; c < 6; c++) { const a = i * 7 + c, b = a + 7; idx.push(a, a + 1, b, a + 1, b + 1, b) }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals()
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...globalUniforms(), on: { value: 0 }, a: { value: new THREE.Color(this.c.surfLook[0]) }, b: { value: new THREE.Color(this.c.surfLook[1]) }, hot: { value: this.c.id === 'coral' ? 1 : 2.2 } },
      vertexShader: 'varying vec2 q; varying vec3 wp; void main(){ q = uv; vec4 w = modelMatrix * vec4(position,1.); wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${GLOBAL_PARS}
        varying vec2 q; varying vec3 wp; uniform float on; uniform float hot; uniform vec3 a; uniform vec3 b;
        void main(){
          float x = q.x * 2. - 1., v = q.y * 26. - gTime * 9.;
          float wob = sin(v * .9 + q.x * 5.) * .06 + sin(v * 1.7 - q.x * 9.) * .04;
          float edge = smoothstep(1., .82 + wob, abs(x));
          float foam = smoothstep(.62 + wob, .86, abs(x)) * edge;
          float ch = fract((v + abs(x) * 2.6) / 4.2), arrow = smoothstep(.0, .06, ch) * smoothstep(.34, .26, ch) * smoothstep(.8, .7, abs(x));
          float streak = smoothstep(.55, 1., sin(q.x * 34. + sin(v * .6) * 2.) * .5 + .5) * .35;
          float ends = smoothstep(0., .08, q.y) * smoothstep(1., .86, q.y);
          vec3 c = mix(a * hot, b * hot, clamp(foam * .9 + arrow * .95 + streak * .4, 0., 1.));
          float al = edge * ends * on * (.62 + foam * .35 + arrow * .33);
          vec4 air = gecoAir(wp, cameraPosition); c = mix(c, air.rgb, air.a);
          gl_FragColor = vec4(c, al);
        }` })
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 3; mesh.userData.noCollide = true; mesh.name = 'surf'; this.g.scene.add(mesh); this.g.onEnd(() => { geo.dispose(); mat.dispose() })
    this.lanes.push({ mesh, mat, pads: [4, 13, 22].map((d) => { const s = (s0 + d) % T.length; return { s, side, w: w, l: 8, pos: T.along(s, side).pos } }) })
  }
  /** Lamps at both sides of the way into the shortcut: green arrows, or a red bar. */
  private gate() {
    const g = this.g, T = this.track; if (!T.cuts?.length) return
    const post = (open: boolean) => g.model((m) => {
      m.paint('#5a4630', 'wood'); m.cylinder(0.16, 3.4, { top: 0.13, sides: 8 }).at(0, 1.7); m.paint('#f2ead8', 'paint'); m.cylinder(0.19, 0.4, { sides: 10 }).at(0, 1.1); m.cylinder(0.18, 0.4, { sides: 10 }).at(0, 2.1)
      m.paint('#20242e', 'plastic'); m.box(1.5, 1.5, 0.22, 0.12).at(0, 3.5, 0)
      if (open) { m.paint('#4dff7a', 'neon'); for (const y of [-0.3, 0.12]) m.plate([[-0.5, y], [0, y + 0.42], [0.5, y], [0.5, y - 0.2], [0, y + 0.2], [-0.5, y - 0.2]], 0.08).at(0, 3.5, -0.14) }
      else { m.paint('#ff4430', 'neon'); m.box(1, 0.2, 0.08).turn(0, 0, 0.78).at(0, 3.5, -0.14); m.box(1, 0.2, 0.08).turn(0, 0, -0.78).at(0, 3.5, -0.14) }
    })
    const A = post(true), B = post(false), w = T.cuts[0].line.half[0], L = T.line
    // Each lamp stands where the shortcut has left the road, never on it.
    const clear = (p: any) => { let d = 1e9, h = 7; for (let i = 0; i < L.n; i++) { const q = Math.hypot(L.x[i] - p.x, L.z[i] - p.z); if (q < d) { d = q; h = L.half[i] } } return d > h + 1.6 }
    for (const s of [-1, 1]) { let u = 0.06; while (u < 0.45 && !clear(T.cutAt(0, u, s * (w + 1)).pos)) u += 0.02; const at = T.cutAt(0, u, s * (w + 1)), yaw = Math.atan2(at.dir.x, at.dir.z), pos: [number, number, number] = [at.pos.x, at.pos.y - 0.5, at.pos.z]; this.gates.open.push(A.put({ pos, rot: yaw, body: 'none' } as any)); this.gates.shut.push(B.put({ pos, rot: yaw, body: 'none' } as any)) }
  }
}

/** The gauge every player sees: water in a glass, what is open, and how long. */
export function gauge(g: Game, hud: any, tide: Tide) {
  const c = tide.c, el: HTMLElement = hud.html('tide', `<div class="tt"><div class="tt-glass"><i></i><b></b></div><div class="tt-say"><strong></strong><span></span></div></div>`, { at: 'top-left', plate: false }), q = (s: string) => el.querySelector(s) as HTMLElement
  const root = q('.tt'), water = q('.tt-glass i'), num = q('.tt-glass b'), head = q('strong'), sub = q('span'); let was = ''
  root.style.setProperty('--w', c.surfLook[0])
  g.frame(() => {
    water.style.transform = `translateY(${(1 - (0.16 + 0.68 * tide.k)) * 100}%)`; const left = String(Math.max(0, Math.ceil(tide.left))), warn = tide.left < TIDE.warn && tide.running, key = `${tide.to}${tide.open}${left}${warn}`; if (key === was) return; was = key
    num.textContent = left; root.classList.toggle('warn', warn); root.classList.toggle('high', tide.to === 'high'); head.textContent = tide.to === 'low' ? 'Low tide' : 'High tide'; sub.textContent = tide.to === 'low' ? tide.open ? `${c.cutName} open` : `${c.cutName} opening` : tide.open ? `${c.cutName} closing!` : `${c.surfName} boosts!`
  })
}
export const TIDE_CSS = `
.tt{display:flex;align-items:center;gap:8u;margin-top:4u;color:#fff;font-family:var(--g-title);text-shadow:0 1px 0 #000a,0 0 6px #0009}
.tt-glass{position:relative;width:56u;height:56u;border-radius:50%;overflow:hidden;border:3u solid #fff;background:#0d1626cc;box-shadow:0 2u 10u #0007;flex:none;isolation:isolate}
.tt-glass i{position:absolute;left:-30%;right:-30%;top:0;height:120%;background:var(--w);border-top:4u solid #fff;border-radius:46% 54% 0 0/7u 9u 0 0;animation:tt-slosh 2.6s ease-in-out infinite alternate}
.tt-glass b{position:absolute;inset:0;display:grid;place-items:center;font-size:21t;font-weight:800}
.tt-say{display:grid;gap:1u;line-height:1.05}.tt-say strong{font-size:20t;font-weight:800}.tt-say span{font-size:16t;color:#8dffa9;font-weight:700}
.tt.high .tt-say span{color:#ffe38a}.tt.warn .tt-glass{animation:tt-pulse .5s infinite alternate}
@keyframes tt-slosh{from{margin-left:-7%}to{margin-left:7%}}@keyframes tt-pulse{from{box-shadow:0 0 0 0 #fff}to{box-shadow:0 0 0 7u #fff6}}`
