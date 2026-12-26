// What one sees of a valley: the tray with everything on it, the sun, the light. Reads the rules, changes none of them.
import { THREE, type Game } from 'geco'
import { T } from './numbers'
import { FINE, SUN_R, type Cat, type Cell, type News, type Tray } from './tray'

const HOUSES = [['#c8563f', '#7d2f2a'], ['#e0b04a', '#8a5a2b'], ['#4f8f8b', '#2c5559'], ['#d98c8c', '#8c4a5c'], ['#8aa05a', '#4f6236'], ['#7d86c4', '#454a86'], ['#e6dcc4', '#a4503a']]
const FLOWERS = ['#ffd23f', '#ff8fa8', '#ffffff', '#ff7a45', '#b48cff']
const RIM = 0.55, GRASS = '#8ec152'

interface Lump { x: number; y: number; z: number; size: number; patch: number; left: number; shown: number }
interface Home { cell: Cell; o: THREE.Object3D; lit: THREE.Object3D; dark: THREE.Object3D; folk: THREE.Object3D; lamp: any; hop: number }

export class View {
  /** Tips with the tray. What lies on it is in `land`, which is turned on upright phones. */
  readonly root = new THREE.Group()
  readonly land = new THREE.Group()
  /** A quarter turn on upright screens, so that the long side stands upright too. */
  turn = 0
  /** Where the camera leaves room for a menu: 0 nowhere, 1 on the left, or above on upright screens. */
  aside = 0
  private aided = 0
  private lumps: Lump[] = []
  private snow: THREE.InstancedMesh
  private flowers: THREE.InstancedMesh
  private homes: Home[] = []
  private ice = new Map<Cell, THREE.Object3D>()
  private cats: { cat: Cat; o: THREE.Object3D; legs: THREE.Object3D[]; tail: THREE.Object3D; head: THREE.Object3D }[] = []
  private ball = new THREE.Group()
  private spin = new THREE.Group()
  private light: any
  private lid?: THREE.Object3D
  private cock?: THREE.Object3D
  private wave = -1
  private rise = 0
  private at = new THREE.Vector3()
  private m = new THREE.Matrix4()

  constructor(private readonly g: Game, private readonly tray: Tray) {
    const { cols, rows, cells } = tray
    g.add(this.root, { shadow: true }); this.root.add(this.land)
    this.land.add(this.base(cols, rows).copy())
    for (const cell of cells) {
      if (cell.kind === '=' || cell.kind === 'I') { const o = (cell.kind === '=' ? this.thin() : this.wall()).copy(); o.position.set(cell.x, 0, cell.z); this.land.add(o); this.ice.set(cell, o) }
    }
    for (const h of tray.houses) this.homes.push(this.home(h.cell, h.n))
    if (tray.bowl) this.dish(tray.bowl)
    for (const cat of tray.cats) this.cats.push(this.cat(cat))
    if (tray.valley.wind) { const o = this.weathercock().copy(); o.position.set(-cols / 2 - 0.2, 0, -rows / 2 - 0.2); this.land.add(o); this.cock = o.getObjectByName('cock')! }

    // snow in patches: every one melts by itself
    for (const cell of cells) {
      if (cell.kind === '.') tray.patches(cell, (i, x, z) => this.lumps.push({ x: x + g.range(-0.05, 0.05), y: 0.02, z: z + g.range(-0.05, 0.05), size: g.range(0.22, 0.29), patch: i, left: 1, shown: 1 }))
      else if (cell.kind === '#') for (let k = 0; k < 5; k++) this.lumps.push({ x: cell.x + g.range(-0.34, 0.34), y: 0.56, z: cell.z + g.range(-0.34, 0.34), size: g.range(0.12, 0.24), patch: -1, left: 1, shown: 1 })
    }
    const lump = new THREE.SphereGeometry(1, 10, 6); lump.scale(1, 0.55, 1)
    this.snow = new THREE.InstancedMesh(lump, g.mat({ color: '#eaf1ff', rough: 0.95 }) as THREE.Material, this.lumps.length)
    this.snow.receiveShadow = true; this.land.add(this.snow)
    const bud = new THREE.IcosahedronGeometry(0.075, 0)
    this.flowers = new THREE.InstancedMesh(bud, g.mat({ color: '#ffffff', rough: 0.6 }) as THREE.Material, this.lumps.length)
    const tint = new THREE.Color()
    for (let i = 0; i < this.lumps.length; i++) { this.flowers.setColorAt(i, tint.set(g.pick(FLOWERS))); this.place(i) }
    this.land.add(this.flowers)

    // the sun: a small round person, asleep until it rolls
    const skin = new THREE.Mesh(new THREE.SphereGeometry(SUN_R, 32, 20), g.mat({ color: '#ffb52e', glow: '#ff9a24', power: 1.7 }) as THREE.Material)
    const ink = g.mat({ color: '#5a2408', rough: 0.4 }) as THREE.Material
    for (const x of [-0.12, 0.12]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), ink); eye.position.set(x, 0.25, 0.22); this.spin.add(eye) }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 6, 12, Math.PI), ink); smile.position.set(0, 0.17, 0.295); smile.rotation.set(-0.5, 0, Math.PI); this.spin.add(smile)
    this.spin.add(skin); this.ball.add(this.spin); this.land.add(this.ball)
    this.light = g.light({ pos: [0, 1, 0], color: '#ffb25a', power: 1.5, range: 6.5, glow: true })
    this.frame(0)
  }

  // ---- the models -------------------------------------------------------------------------------------------------------

  private base(cols: number, rows: number) {
    const { cells } = this.tray, rng = this.g
    return this.g.model((m) => {
      m.paint('#24465f', 'gloss'); m.box(cols, 0.1, rows, 0).at(0, -0.3)                                  // still water under everything
      for (const c of cells) {
        if (c.kind === 'o' || c.kind === '=') continue
        m.paint(rng.pick([GRASS, '#84b84c', '#97c95b']), 'matte'); m.box(0.985, 0.3, 0.985, 0.05).at(c.x, -0.15, c.z)
        if (c.kind === '#') { m.paint('#2f5a41', 'matte'); m.box(0.98, 0.56, 0.98, 0.16).at(c.x, 0.28, c.z).noise(0.05, 4).to('#4b8055') }
        if (c.kind === 'T') { m.paint('#6b4a2f', 'wood'); m.cylinder(0.1, 0.3).at(c.x, 0.15, c.z); for (let k = 0; k < 3; k++) { m.paint('#2f6650', 'matte'); m.cone(0.44 - k * 0.1, 0.5, 9).at(c.x, 0.45 + k * 0.28, c.z).to('#dfeaf4') } }
      }
      const w = cols + RIM * 2, d = rows + RIM * 2
      m.paint('#9a6238', 'wood'); m.box(w, 0.24, d, 0.08).at(0, -0.46)
      for (const s of [-1, 1]) {
        m.paint('#b87a45', 'wood')
        m.box(w, 0.52, RIM - 0.06, 0.1).at(0, -0.12, s * (rows / 2 + RIM / 2)); m.box(RIM - 0.06, 0.52, d, 0.1).at(s * (cols / 2 + RIM / 2), -0.12, 0)
      }
      // two pairs of handles: red on the short sides, blue on the long ones, one pair for each of two people
      for (const s of [-1, 1]) {
        m.paint('#d9583b', 'gloss'); m.tube([[s * (w / 2 - 0.05), 0, -1.1], [s * (w / 2 + 0.55), 0.12, -0.9], [s * (w / 2 + 0.55), 0.12, 0.9], [s * (w / 2 - 0.05), 0, 1.1]], 0.12)
        m.paint('#3f8fc4', 'gloss'); m.tube([[-1.3, 0, s * (d / 2 - 0.05)], [-1.1, 0.12, s * (d / 2 + 0.5)], [1.1, 0.12, s * (d / 2 + 0.5)], [1.3, 0, s * (d / 2 - 0.05)]], 0.12)
      }
    }, { seed: 3 })
  }

  private home(cell: Cell, n: number): Home {
    const [wall, roof] = HOUSES[n % HOUSES.length], tall = n % 3 === 1 ? 0.16 : 0
    const o = this.g.model((m) => {
      const h = 0.46 + tall
      m.paint(wall, 'paint'); m.box(0.74, h, 0.6, 0.03).at(0, h / 2); m.plate([[-0.37, 0], [0.37, 0], [0, 0.34]], 0.58).at(0, h)
      m.paint(roof, 'paint'); for (const s of [-1, 1]) m.box(0.58, 0.07, 0.78, 0.02).turn(0, 0, -s * 0.74).at(s * 0.22, h + 0.19)
      m.paint('#8a5a48', 'stone'); m.box(0.13, 0.34, 0.13, 0.02).at(0.2, h + 0.36, -0.12)
      m.paint('#5a3a26', 'wood'); m.box(0.17, 0.3, 0.05, 0.02).at(0, 0.15, 0.3)
      m.part('snow', [0, 0, 0], () => { m.paint('#eef4ff', 'matte'); for (const s of [-1, 1]) m.box(0.5, 0.08, 0.72, 0.04).turn(0, 0, -s * 0.74).at(s * 0.21, h + 0.25); m.ball(0.09).at(0.2, h + 0.55, -0.12) })
      m.part('dark', [0, 0, 0], () => { m.paint('#2a3040', 'gloss'); for (const s of [-1, 1]) m.box(0.15, 0.16, 0.03, 0.01).at(s * 0.23, 0.28, 0.3); m.box(0.13, 0.13, 0.03, 0.01).at(0, h + 0.1, 0.295) })
      m.part('lit', [0, 0, 0], () => { m.paint('#ffd98a', 'lamp'); for (const s of [-1, 1]) m.box(0.16, 0.17, 0.04, 0.01).at(s * 0.23, 0.28, 0.3); m.box(0.14, 0.14, 0.04, 0.01).at(0, h + 0.1, 0.295) })
      m.part('folk', [0, 0, 0.42], () => { m.paint(roof, 'cloth'); m.cone(0.1, 0.24, 10).at(0.2, 0.12, 0.42); m.paint('#f0c8a0', 'matte'); m.ball(0.075).at(0.2, 0.28, 0.42); m.paint(wall, 'cloth'); m.cone(0.08, 0.12, 8).at(0.2, 0.37, 0.42) })
    }).copy()
    o.position.set(cell.x, 0, cell.z); this.land.add(o)
    const part = (name: string) => o.getObjectByName(name)!
    const home: Home = { cell, o, lit: part('lit'), dark: part('dark'), folk: part('folk'), lamp: this.g.light({ pos: [0, 0, 0], color: '#ffc070', power: 0.5, range: 2.6 }), hop: -1 }
    home.lit.visible = home.folk.visible = false; home.lamp.enabled = false
    return home
  }

  private thin() {
    return this.g.model((m) => {
      m.paint('#a9dcf2', 'gloss'); m.box(0.99, 0.08, 0.99, 0.02).at(0, -0.05).to('#d7f3ff')
      const crack = (name: string, seed: number) => m.part(name, [0, 0, 0], () => { m.paint('#2f6f94', 'matte'); for (let k = 0; k < 5; k++) { const a = seed + k * 1.3; m.box(0.42, 0.02, 0.035, 0).at(0.22).turn(0, a, 0).at(0.05 * Math.cos(seed), 0.0, 0.05) } })
      crack('one', 0.4); crack('two', 1.1)
    })
  }
  private wall() {
    return this.g.model((m) => {
      m.paint('#8fd0ee', 'gloss')
      for (const [x, z, h, a] of [[-0.24, -0.2, 0.7, 0.2], [0.22, -0.22, 0.86, 0.5], [0.02, 0.05, 0.95, 0.1], [-0.25, 0.24, 0.62, 0.6], [0.25, 0.22, 0.74, 0.3]]) m.cylinder(0.24, h, { top: 0.15, sides: 5 }).turn(0.06 * x, a, -0.2 * x).at(x, h / 2, z).to('#e8fbff').facets()
    }, { seed: 5 })
  }
  private dish(cell: Cell) {
    const o = this.g.model((m) => {
      m.paint('#c9963a', 'gold'); m.lathe([[0.1, 0.02], [0.34, 0.05], [0.45, 0.2], [0.47, 0.26], [0.42, 0.24], [0.3, 0.1], [0.05, 0.07]])
      m.around(12, 0.52, () => m.cone(0.05, 0.16, 6).turn(0, 0, -1.2).at(0, 0.18))
      m.part('lid', [0, 0.24, 0], () => { m.paint('#7a5a34', 'wood'); m.cylinder(0.44, 0.08, { sides: 20 }).at(0, 0.28); m.paint('#c9963a', 'gold'); m.ball(0.08).at(0, 0.38) })
    }).copy()
    o.position.set(cell.x, 0, cell.z); this.land.add(o); this.lid = o.getObjectByName('lid')!
  }
  private weathercock() {
    return this.g.model((m) => {
      m.paint('#4a4f5c', 'iron'); m.cylinder(0.06, 1.7).at(0, 0.8)
      m.part('cock', [0, 1.7, 0], () => { m.paint('#e8b23c', 'gold'); m.box(0.06, 0.06, 1.3).at(0, 1.7); m.cone(0.16, 0.34, 4).turn(Math.PI / 2, 0, 0).at(0, 1.7, 0.78); m.plate([[-0.4, 0], [0.18, 0], [0.42, 0.3], [0.26, 0.36], [0.2, 0.58], [0.05, 0.3], [-0.2, 0.26], [-0.46, 0.52], [-0.56, 0.3]], 0.06).turn(0, -Math.PI / 2, 0).at(0, 1.76) })
    })
  }
  private cat(cat: Cat) {
    const fur = this.cats.length % 2 ? '#3a3a46' : '#d8843c', o = this.g.model((m) => {
      m.paint(fur, 'matte'); m.ball(0.2).scale(0.85, 0.8, 1.35).at(0, 0.26, -0.04).to('#f0b070')
      m.part('head', [0, 0.36, 0.2], () => { m.paint(fur, 'matte'); m.ball(0.17).at(0, 0.42, 0.24); m.both(() => m.cone(0.07, 0.14, 4).at(0.09, 0.58, 0.22)); m.paint('#fff4e0'); m.ball(0.07).scale(1.2, 0.8, 0.8).at(0, 0.38, 0.38); m.paint('#20202a', 'gloss'); m.both(() => m.ball(0.026).at(0.07, 0.46, 0.385)) })
      m.part('tail', [0, 0.3, -0.26], () => { m.paint(fur, 'matte'); m.tube([[0, 0.3, -0.26], [0, 0.42, -0.42], [0, 0.6, -0.44], [0, 0.7, -0.38]], 0.05) })
      for (const [i, [x, z]] of [[-0.1, 0.12], [0.1, 0.12], [-0.1, -0.2], [0.1, -0.2]].entries()) m.part('leg' + i, [x, 0.2, z], () => { m.paint(fur, 'matte'); m.cylinder(0.05, 0.2).at(x, 0.1, z) })
    }).copy()
    this.land.add(o)
    return { cat, o, legs: [0, 1, 2, 3].map((i) => o.getObjectByName('leg' + i)!), tail: o.getObjectByName('tail')!, head: o.getObjectByName('head')! }
  }

  // ---- every picture ----------------------------------------------------------------------------------------------------

  private place(i: number): void {
    const l = this.lumps[i], s = l.shown
    this.m.makeScale(l.size * Math.sqrt(s), l.size * s, l.size * Math.sqrt(s)).setPosition(l.x, l.y - (1 - s) * 0.06, l.z); this.snow.setMatrixAt(i, this.m)
    const f = l.patch >= 0 && i % 3 === 0 ? 1 - s : 0, k = f * (1 + 0.5 * Math.sin(f * Math.PI)) * (0.7 + (i % 7) / 9)
    this.m.makeScale(k, k * 0.8, k).setPosition(l.x, 0.05 + k * 0.04, l.z); this.flowers.setMatrixAt(i, this.m)
  }

  /** What happened in the rules, seen and heard. */
  news(what: News, at: { x: number; z: number }, n: number): void {
    const { g } = this, p = this.land.localToWorld(this.at.set(at.x, 0.4, at.z)).clone()
    if (what === 'wake') {
      const home = this.homes.find((h) => h.cell === at)!; home.lit.visible = home.folk.visible = home.lamp.enabled = true; home.dark.visible = false; home.hop = 0
      g.sfx('bell', { at: p, pitch: [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245][Math.min(6, n - 1)] }); g.sfx('door_open', { at: p })
      g.fx('sparkle', p, { color: '#ffd98a' }); g.fx('smoke', [0.2, 1.05, -0.12], { on: home.o, scale: 0.16 })
    }
    if (what === 'thud') g.sfx('impact_wood', { at: p, volume: Math.min(1, n / 5), pitch: 1.3 })
    if (what === 'crack') { g.sfx('ice_crack', { at: p, pitch: 1.2 }); g.fx('hit_wall', p, { scale: 0.3, color: '#d9f4ff', sfx: false }) }
    if (what === 'break') { g.sfx('break_glass', { at: p }); g.fx('splash', p, { scale: 0.35 }) }
    if (what === 'melt') { g.sfx('drip', { at: p }); g.fx('steam', p, { scale: 0.4, seconds: 1 }) }
    if (what === 'freeze') g.sfx('ice_freeze', { at: p, volume: 0.4 })
    if (what === 'dip') { g.sfx('splash_small', { at: p }); g.fx('steam', p, { scale: 0.7, seconds: 1.4 }); g.fx('splash', p, { scale: 0.45 }); g.shake(0.12) }
    if (what === 'back') g.sfx('powerup', { at: p, volume: 0.5 })
    if (what === 'open') { g.sfx('chest', { at: p }); g.fx('sparkle', p, { color: '#ffcf5a', scale: 1.4 }) }
    if (what === 'meow') { g.sfx('cat_meow', { at: p }); g.fx('puff', p, { scale: 0.4 }) }
    if (what === 'warn') g.sfx('gate_creak_rusty', { volume: 0.5 })
    if (what === 'gust') { g.sfx('whoosh_slow', {}); const { x, z } = this.tray.wind, d = this.at.set(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.turn); g.fx('gust', [-d.x * 5, 1, -d.z * 4], { dir: [d.x, 0, d.z], scale: 4 }) }
    if (what === 'home') { this.wave = 0; g.sfx('gong', { at: p, volume: 0.6 }) }
  }

  /** How far the sun has risen from its bowl, 0 to 1. */
  get risen(): number { return this.rise }

  frame(dt: number): void {
    const { g, tray, land, root } = this, { sun, tilt } = tray, tall = innerHeight > innerWidth
    this.turn = tall ? Math.PI / 2 : 0; land.rotation.y = this.turn
    // the rules know the tray's own axes; the picture tips it as the world sees it
    const c = Math.cos(this.turn), s = Math.sin(this.turn), wx = tilt.x * c + tilt.z * s, wz = -tilt.x * s + tilt.z * c
    root.rotation.set(wz * T.lean, 0, -wx * T.lean); root.updateMatrixWorld(true)

    if (this.wave >= 0) { this.wave += dt * 7; this.rise = Math.min(1, this.rise + dt / 2.6) }
    const from = tray.bowl
    let dirty = false
    for (let i = 0; i < this.lumps.length; i++) {
      const l = this.lumps[i]
      if (l.patch >= 0) l.left = tray.snow[l.patch]; else if (l.left > 0 && Math.hypot(l.x - sun.x, l.z - sun.z) < 1.15 && !sun.under) l.left -= dt * 1.2
      if (this.wave >= 0 && from && Math.hypot(l.x - from.x, l.z - from.z) < this.wave) l.left = 0
      const next = l.shown + (Math.max(0, l.left) - l.shown) * Math.min(1, dt * 9)
      if (Math.abs(next - l.shown) > 0.002) { l.shown = next; this.place(i); dirty = true }
    }
    if (dirty || !dt) { this.snow.instanceMatrix.needsUpdate = true; this.flowers.instanceMatrix.needsUpdate = true }

    for (const h of this.homes) {
      h.o.rotation.y = -this.turn                              // every door looks at us
      if (h.hop >= 0) { h.hop += dt; h.folk.position.y = Math.abs(Math.sin(h.hop * 7)) * 0.16 * Math.max(0.12, 1 - h.hop / 2.5); h.o.scale.y = 1 + Math.sin(Math.min(1, h.hop * 3) * Math.PI) * 0.16 }
      if (this.wave > 3) h.o.getObjectByName('snow')!.visible = false
      if (h.lamp.enabled) h.lamp.pos.copy(land.localToWorld(this.at.set(h.cell.x, 0.4, h.cell.z).add(new THREE.Vector3(s * -0.5, 0, c * 0.5))))
    }
    for (const [cell, o] of this.ice) {
      if (cell.kind === '=') { o.visible = cell.ice > 0; o.getObjectByName('one')!.visible = cell.ice < 0.99; o.getObjectByName('two')!.visible = cell.ice < 0.5 }
      else { o.visible = cell.ice > 0; o.scale.set(0.8 + cell.ice * 0.2, 0.25 + cell.ice * 0.75, 0.8 + cell.ice * 0.2) }
    }
    for (const { cat, o, legs, tail, head } of this.cats) {
      o.position.set(cat.x, 0, cat.z); o.rotation.y += Math.atan2(Math.sin(cat.yaw - o.rotation.y), Math.cos(cat.yaw - o.rotation.y)) * Math.min(1, dt * 9)
      const down = cat.does === 'sleep' ? 1 : 0; o.scale.y += ((down ? 0.72 : 1) - o.scale.y) * Math.min(1, dt * 6)
      legs.forEach((l, i) => { l.rotation.x = cat.speed ? Math.sin(g.time * 13 + (i % 3 ? Math.PI : 0)) * 0.6 : cat.does === 'swat' && i === 0 ? -1.6 : 0 })
      tail.rotation.z = Math.sin(g.time * (cat.does === 'purr' ? 5 : 1.6)) * 0.4; head.rotation.x = down * 0.5
    }
    if (this.cock) { const { wind } = tray, want = Math.atan2(wind.x, wind.z); this.cock.rotation.y += Math.atan2(Math.sin(want - this.cock.rotation.y), Math.cos(want - this.cock.rotation.y)) * Math.min(1, dt * 5) }
    if (this.lid) { const up = tray.open ? 1 : 0; this.lid.position.y += (up * 0.5 - this.lid.position.y) * Math.min(1, dt * 4); this.lid.rotation.z += (up * 1.9 - this.lid.rotation.z) * Math.min(1, dt * 4); if (up) this.lid.position.x = this.lid.position.y * 1.3 }

    // the sun rolls, goes under, comes back, rises
    const deep = sun.under > 0 ? Math.min(1, (T.dark - sun.under) * 4) : 0, up = this.rise ** 2 * 5
    this.ball.position.set(sun.x, SUN_R + 0.02 - deep * 0.9 + up, sun.z); this.ball.scale.setScalar((1 - deep * 0.6) * (1 + this.rise * 0.9))
    if (!sun.home) { this.at.set(sun.vz, 0, -sun.vx); const w = this.at.length() * dt / SUN_R; if (w > 1e-4) this.spin.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.at.normalize(), w)) }
    else this.spin.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, -this.turn, 0)), Math.min(1, dt * 4))
    this.light.pos.copy(land.localToWorld(this.at.set(sun.x, SUN_R + 0.75 + up, sun.z)))
    this.light.power = (sun.under > 0 ? 0.15 : 1.5) + this.rise * 3; this.light.range = 6.5 + this.rise * 14

    // the camera: the whole tray, as near as it fits, beside or below a menu
    this.aided += (this.aside - this.aided) * Math.min(1, dt ? dt * 4 : 1)
    const w = (tall ? tray.rows : tray.cols) + 2.6, d = (tall ? tray.cols : tray.rows) + 2.2, fov = 30, tan = Math.tan(fov / 2 * Math.PI / 180), aspect = innerWidth / innerHeight, pitch = 1.02
    const wide = w * (1 + (tall ? 0 : 0.62) * this.aided), long = d * (1 + (tall ? 0.95 : 0) * this.aided)
    const far = Math.max(wide / 2 / tan / aspect, (long / 2 * Math.sin(pitch) + 0.7) / tan) + d / 2 * Math.cos(pitch)
    const x = tall ? 0 : -w * 0.31 * this.aided, z = (tall ? -d * 0.46 * this.aided : 0) - 0.25
    g.camera.look([x, Math.sin(pitch) * far, z + Math.cos(pitch) * far], [x, 0, z], fov)
  }
}
