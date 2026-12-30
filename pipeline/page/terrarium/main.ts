import { game, THREE, type Game } from 'geco'

/** Five worlds under glass, and the one who made them on top. The picture on geco56's page. */
const W = 2.7, D = 2.2, H = 2.35, STEP = 3.06, arc = (k: number) => k * k * 0.17
type V = [number, number, number]

game({
  title: 'Terrarium', look: 'diorama', menu: false, assets: ['toy_*castle_blue'],
  post: { dof: 0.1, vignette: 0.3, bloom: 0.38, saturation: 1.04, sharpen: 0.35 },
  play(g) {
    g.physics.gravity = 0; g.sky({ indoor: '#5f9a83' }); g.light({ pos: [-4, 7.5, 5.5], color: '#fff1dc', power: 30, range: 26 }); g.light({ pos: [7, 6, 7], color: '#bfe4ff', power: 14, range: 26 }); g.light({ pos: [0, 5.6, -1.6], color: '#e9ffd8', power: 5, range: 9 })
    // The shelf and the wall behind it.
    g.model((m) => { m.paint('#7a4a2b', 'wood'); m.box(26, 0.42, 4.6, 0.08).at(0, -0.21, 0.35); m.paint('#5d3720', 'wood'); m.box(26, 0.12, 0.2, 0.04).at(0, -0.5, 2.5) }).put({ pos: [0, 0, 0], body: 'none' })
    g.box({ pos: [0, 4, -3.4], size: [40, 18, 0.2], mat: { base: 'plaster_clay', color: '#1d5545' }, body: 'none' })
    const boxes = [station, kingdom, race, sumo, ember]
    boxes.forEach((build, i) => { const k = i - 2, x = k * STEP, z = arc(k), yaw = -k * 0.115; terrarium(g, x, z, yaw); build(g, place(x, z, yaw), yaw) })
    gecko(g)
    g.camera.look([0, 2.5, 14.6], [0, 1.78, 0], 27.5)
    ;(g.state as any).spots = () => boxes.map((_, i) => { const k = i - 2, x = k * STEP, z = arc(k), c = g.render.rigs[0].three, q = [[-W / 2, 0, D / 2], [W / 2, H, D / 2]].map(([a, b, d]) => { const v = new THREE.Vector3(...place(x, z, -k * 0.115)(a, b, d)).project(c); return [+(v.x * 50 + 50).toFixed(2), +(50 - v.y * 50).toFixed(2)] }); return q.flat() })
  },
})

const place = (x: number, z: number, yaw: number) => (a: number, b: number, c: number): V => [x + a * Math.cos(yaw) + c * Math.sin(yaw), b, z - a * Math.sin(yaw) + c * Math.cos(yaw)]

function terrarium(g: Game, x: number, z: number, yaw: number) {
  g.model((m) => {
    m.paint('#26312d', 'metal'); m.box(W + 0.14, 0.12, D + 0.14, 0.03).at(0, 0.06, 0); m.box(W + 0.14, 0.09, D + 0.14, 0.03).at(0, H + 0.02, 0)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.07, H, 0.07, 0.015).at(sx * (W / 2 + 0.02), H / 2, sz * (D / 2 + 0.02))
  }).put({ pos: [x, 0, z], rot: yaw, body: 'none' })
  const glass = new THREE.MeshPhysicalMaterial({ color: '#dff7ec', transparent: true, opacity: 0.09, roughness: 0.04, metalness: 0, depthWrite: false, envMapIntensity: 1.4 })
  const front = new THREE.Mesh(new THREE.PlaneGeometry(W, H - 0.1), glass); front.position.set(...place(x, z, yaw)(0, H / 2 + 0.05, D / 2 + 0.03)); front.rotation.y = yaw; g.scene.add(front)
  // Two streaks of light on the pane.
  const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d')!; for (const [a, w, o] of [[70, 46, 0.2], [128, 14, 0.13]] as const) { const l = q.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, `rgba(255,255,255,${o})`); l.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = l; q.beginPath(); q.moveTo(a + 40, 0); q.lineTo(a + 40 + w, 0); q.lineTo(a - 60 + w, 256); q.lineTo(a - 60, 256); q.fill() }
  const shine = new THREE.Mesh(new THREE.PlaneGeometry(W, H - 0.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); shine.position.set(...place(x, z, yaw)(0, H / 2 + 0.05, D / 2 + 0.05)); shine.rotation.y = yaw; g.scene.add(shine)
}

/** The back pane of a world, painted from top to bottom. */
function backdrop(g: Game, P: (a: number, b: number, c: number) => V, yaw: number, paint: (q: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 440; paint(c.getContext('2d')!, 512, 440); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  const side = t.clone(); side.wrapS = THREE.RepeatWrapping; side.repeat.x = -0.8; side.offset.x = 1; const other = t.clone(); other.wrapS = THREE.RepeatWrapping; other.repeat.x = -0.8; other.offset.x = 0.8 + 1
  for (const [map, a, b, turn, w] of [[t, 0, -D / 2, 0, W], [side, -W / 2 + 0.01, 0, Math.PI / 2, D], [other, W / 2 - 0.01, 0, -Math.PI / 2, D]] as const) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), new THREE.MeshBasicMaterial({ map })); m.position.set(...P(a, H / 2, b)); m.rotation.y = yaw + turn; g.scene.add(m) }
}
const fade = (q: CanvasRenderingContext2D, h: number, w: number, ...stops: string[]) => { const l = q.createLinearGradient(0, 0, 0, h); stops.forEach((s, i) => l.addColorStop(i / (stops.length - 1), s)); q.fillStyle = l; q.fillRect(0, 0, w, h) }
const soil = (m: any, top: string, below: string, h = 0.34) => { m.paint(below, 'clay'); m.box(W - 0.06, h * 0.62, D - 0.06, 0.02).at(0, 0.12 + h * 0.31, 0); m.paint(top, 'matte'); m.box(W - 0.06, h * 0.42, D - 0.06, 0.05).at(0, 0.12 + h * 0.8, 0) }

function station(g: Game, P: any, yaw: number) {
  backdrop(g, P, yaw, (q, w, h) => { fade(q, h, w, '#050a14', '#0b1a2c', '#17324a'); for (let i = 0; i < 90; i++) { q.fillStyle = `rgba(255,255,255,${0.2 + (i % 7) * 0.1})`; q.fillRect((i * 97) % w, (i * 53) % (h * 0.6), 2, 2) } for (let i = 0; i < 46; i++) { const x = 60 + i * 9, y = 90 + Math.sin(i * 0.22) * 40, l = q.createLinearGradient(0, y - 60, 0, y + 90); l.addColorStop(0, 'rgba(60,255,190,0)'); l.addColorStop(0.5, 'rgba(70,255,190,.34)'); l.addColorStop(1, 'rgba(120,90,255,0)'); q.fillStyle = l; q.fillRect(x, y - 60, 9, 150) } })
  g.model((m) => {
    soil(m, '#e9f1f8', '#6f7f92'); m.paint('#f4f8fc', 'matte'); for (const [x, z, r] of [[-1, -0.7, 0.55], [0.95, -0.75, 0.6], [1.05, 0.65, 0.3], [-1.05, 0.55, 0.28]]) m.ball(r).scale(1, 0.4, 0.8).at(x, 0.44, z)
    // The hut, with one lit window.
    m.paint('#4b6067', 'metal'); m.box(1.05, 0.62, 0.62, 0.02).at(-0.55, 0.76, -0.55); for (let i = 0; i < 9; i++) m.box(0.03, 0.58, 0.02, 0).at(-1.02 + i * 0.118, 0.76, -0.225); m.paint('#eef4f8', 'matte'); m.box(1.13, 0.09, 0.7, 0.04).at(-0.55, 1.1, -0.55); m.paint('#ffcf7a', 'neon'); m.box(0.2, 0.16, 0.02, 0).at(-0.28, 0.84, -0.225); m.paint('#8a2f22', 'paint'); m.box(0.2, 0.4, 0.03, 0.01).at(-0.74, 0.66, -0.222)
    m.paint('#8d989c', 'metal'); m.cylinder(0.018, 1.1).at(-0.98, 1.6, -0.6); m.cylinder(0.012, 0.44).turn(0, 0, 1.57).at(-0.98, 1.86, -0.6); m.cylinder(0.012, 0.3).turn(0, 0, 1.57).at(-0.98, 2.02, -0.6); m.paint('#ff3b2a', 'neon'); m.ball(0.035).at(-0.98, 2.17, -0.6)
    // The snowcat.
    const x = 0.45, z = 0.32; m.paint('#17191b', 'rubber'); m.both(() => m.box(0.24, 0.2, 0.95, 0.09).at(0.31, 0.53, 0)).at(x, 0, z); m.paint('#c2331f', 'paint'); m.box(0.62, 0.18, 0.86, 0.04).at(x, 0.7, z); m.box(0.56, 0.36, 0.44, 0.06).at(x, 0.94, z + 0.06); m.paint('#ffd98a', 'neon'); m.box(0.42, 0.18, 0.02, 0.01).at(x, 0.98, z + 0.285); m.both(() => m.ball(0.045).at(0.2, 0, 0)).at(x, 0.76, z + 0.44); m.paint('#e9b23a', 'paint'); m.box(0.92, 0.24, 0.05, 0.02).turn(-0.25, 0, 0).at(x, 0.52, z + 0.66)
  }).put({ pos: P(0, 0, 0), rot: yaw, body: 'none' })
  g.light({ pos: P(0.45, 1.0, 1.0), color: '#ffe9c8', power: 0.22, range: 1.6 }); g.light({ pos: P(0, 2.1, 0.2), color: '#a9d2ff', power: 1.7, range: 3 })
}

function kingdom(g: Game, P: any, yaw: number) {
  backdrop(g, P, yaw, (q, w, h) => { fade(q, h, w, '#6fc0f2', '#bfe6f7', '#e9f6df'); q.fillStyle = '#8fcf6c'; q.beginPath(); q.ellipse(150, 420, 240, 130, 0, 0, 7); q.fill(); q.fillStyle = '#79be5c'; q.beginPath(); q.ellipse(400, 430, 220, 110, 0, 0, 7); q.fill() })
  g.model((m) => {
    soil(m, '#7cc653', '#8a5a34'); m.paint('#e2c083', 'matte'); m.tube([[-1.25, 0.46, 0.75], [-0.6, 0.46, 0.72], [-0.3, 0.46, 0.25], [0.35, 0.46, 0.2], [0.55, 0.46, -0.3]], 0.15, 10).scale(1, 0.16, 1).at(0, 0.4, 0)
    m.paint('#8c8f96', 'stone'); for (const [x, z] of [[-0.75, 0.28], [0.72, 0.62]]) { m.cylinder(0.15, 0.6, { top: 0.12, sides: 10 }).at(x, 0.76, z); m.cylinder(0.18, 0.1, { sides: 10 }).at(x, 1.1, z) } m.paint('#8a4fc4', 'paint'); m.cone(0.2, 0.36, 10).at(-0.75, 1.33, 0.28); m.paint('#e8603c', 'paint'); m.cone(0.2, 0.36, 10).at(0.72, 1.33, 0.62); m.paint('#ffd34d', 'gold'); m.ball(0.035).at(-0.75, 1.53, 0.28); m.ball(0.035).at(0.72, 1.53, 0.62)
  }).put({ pos: P(0, 0, 0), rot: yaw, body: 'none' })
  g.prop('toy_castle_blue', { pos: P(0.5, 0.45, -0.55), rot: yaw - 0.35, tall: 1.35, body: 'none' }); for (const [n, x, z, t] of [['toy_tree_1', -1.0, -0.6, 0.75], ['toy_tree_2', -0.55, -0.75, 0.6], ['toy_tree_3', 1.12, 0.1, 0.55], ['toy_tree_1', -1.12, 0.2, 0.5]] as const) g.prop(n, { pos: P(x, 0.45, z), tall: t, body: 'none' })
  for (const [x, z, r] of [[-0.95, 0.75, 1.5], [-0.5, 0.66, 1.9], [-0.22, 0.3, 2.3]]) g.creature('mouse', { pos: P(x, 0.47, z), rot: r, tall: 0.34, color: '#b48ed0' })
  g.light({ pos: P(0, 2.1, 0.5), color: '#fff0c8', power: 0.9, range: 2.8 })
}

function race(g: Game, P: any, yaw: number) {
  backdrop(g, P, yaw, (q, w, h) => { fade(q, h, w, '#2f9df0', '#8fd6ff', '#fff2cf'); q.fillStyle = '#fff'; for (const [x, y, r] of [[110, 90, 34], [150, 80, 44], [196, 96, 30], [380, 130, 26], [410, 122, 34]]) { q.beginPath(); q.arc(x, y, r, 0, 7); q.fill() } q.fillStyle = '#1e8fc9'; q.fillRect(0, 300, w, 140) })
  g.model((m) => {
    soil(m, '#f3d695', '#c99a56'); m.paint('#1fa7dd', 'gloss'); m.box(W - 0.08, 0.05, 0.9, 0.02).at(0, 0.45, -0.6); m.paint('#ffffff', 'matte'); m.both(() => m.box(0.62, 0.035, 0.06, 0.02).at(0.98, 0.475, -0.14))
    m.paint('#6a6f7c', 'matte'); m.box(1.24, 0.04, D - 0.08, 0.01).at(0, 0.472, 0); for (let i = 0; i < 11; i++) for (const x of [-0.66, 0.66]) { m.paint(i % 2 ? '#e8402f' : '#fff', 'paint'); m.box(0.11, 0.06, 0.19, 0.015).at(x, 0.485, -1.0 + i * 0.2) }
    m.paint('#ffb52e', 'gloss'); m.plate([[-0.2, 0], [0, 0.16], [0.2, 0], [0.2, 0.1], [0, 0.26], [-0.2, 0.1]], 0.01).turn(-1.57, 0, 0).at(0, 0.5, 0.92)
    m.paint('#f2f2f2', 'paint'); m.both(() => m.cylinder(0.05, 1.3).at(0.78, 1.1, -0.3)); for (let i = 0; i < 14; i++) for (let k = 0; k < 2; k++) { m.paint((i + k) % 2 ? '#15181c' : '#fafafa', 'paint'); m.box(0.121, 0.13, 0.07, 0).at(-0.786 + i * 0.121, 1.66 + k * 0.13, -0.3) }
  }).put({ pos: P(0, 0, 0), rot: yaw, body: 'none' })
  g.prop('low_tree_palm_1', { pos: P(1.06, 0.45, 0.25), tall: 1.25, body: 'none' }); g.prop('low_tree_palm_3', { pos: P(-1.08, 0.45, -0.1), tall: 1.4, body: 'none' })
  g.vehicle({ kind: 'kart', color: '#ff5a2c', driver: 'frog' } as any, { pos: P(0.06, 0.52, 0.34), rot: yaw + 0.28, scale: 0.5 } as any)
  g.light({ pos: P(0, 2.1, 0.6), color: '#fff4d6', power: 0.9, range: 2.8 })
}

function sumo(g: Game, P: any, yaw: number) {
  backdrop(g, P, yaw, (q, w, h) => { fade(q, h, w, '#7f9cf5', '#f7b6d8', '#ffe2b0'); q.fillStyle = 'rgba(255,255,255,.92)'; for (const [x, y, r] of [[60, 330, 60], [130, 360, 80], [230, 385, 70], [330, 370, 84], [430, 345, 74], [90, 110, 22], [120, 104, 30], [152, 114, 20]]) { q.beginPath(); q.arc(x, y, r, 0, 7); q.fill() } })
  g.model((m) => {
    m.paint('#ffffff', 'matte'); m.blob([[-0.9, 0.3, 0.4, 0.36], [-0.4, 0.26, 0.66, 0.34], [0.15, 0.28, 0.72, 0.36], [0.7, 0.3, 0.56, 0.38], [1.0, 0.3, 0.0, 0.32], [-1.0, 0.3, -0.3, 0.32], [0, 0.24, -0.4, 0.4]], 0.2)
    m.paint('#8a5f3d', 'stone'); m.cone(0.86, 0.75, 9).turn(Math.PI).noise(0.09, 3).at(0, 0.78, 0); m.paint('#6fce4a', 'matte'); m.cylinder(0.98, 0.16, { sides: 34, bevel: 0.05 }).at(0, 1.16, 0); m.paint('#f0d6a2', 'matte'); m.cylinder(0.62, 0.04, { sides: 40 }).at(0, 1.255, 0); m.paint('#d8b070', 'cloth'); m.ring(0.62, 0.035).at(0, 1.28, 0)
  }).put({ pos: P(0, 0, 0), rot: yaw, body: 'none' })
  for (const [k, x, r, c, h] of [['panda', -0.32, 1.35, '#ffffff', 'none'], ['elephant', 0.33, -1.35, '#6fb1ff', 'none']] as const) { const e = g.creature(k, { pos: P(x, 1.28, 0.05), rot: yaw + r, tall: 0.62, hat: h as any, ...(k === 'elephant' ? { color: c } : {}) }); e.expression('angry') }
  g.light({ pos: P(0, 2.15, 0.6), color: '#ffeedd', power: 0.95, range: 2.8 })
}

function ember(g: Game, P: any, yaw: number) {
  backdrop(g, P, yaw, (q, w, h) => { fade(q, h, w, '#4a3a5e', '#b56a4f', '#f2b36a'); q.fillStyle = '#4b3a45'; q.beginPath(); q.moveTo(0, 330); for (let i = 0; i <= 8; i++) q.lineTo(i * 64, 290 - ((i * 53) % 70)); q.lineTo(512, 440); q.lineTo(0, 440); q.fill() })
  g.model((m) => {
    soil(m, '#b0683a', '#4d3a35'); m.paint('#8d8a86', 'matte'); m.box(1.25, 0.03, D - 0.1, 0.01).at(0.68, 0.455, 0)
    // The brazier and the sword of a giant.
    const x = -0.15, z = 0.42; m.paint('#3a3636', 'iron'); m.lathe([[0.05, 0], [0.16, 0.06], [0.27, 0.2], [0.29, 0.24], [0.25, 0.24]]).at(x, 0.84, z); m.around(3, 0.17, () => m.cylinder(0.022, 0.5).turn(0.28, 0, 0)).at(x, 0.66, z); m.paint('#ff9a2a', 'neon'); m.ball(0.17).scale(1, 0.4, 1).at(x, 1.03, z)
    m.paint('#8d949c', 'metal'); m.box(0.2, 1.35, 0.05, 0.02).turn(0.06, 0.3, 0.2).at(0.72, 1.0, -0.5); m.paint('#6d4a2b', 'gold'); m.box(0.6, 0.09, 0.1, 0.02).turn(0.06, 0.3, 0.2).at(0.56, 1.66, -0.54); m.cylinder(0.045, 0.34).turn(0.06, 0.3, 0.2).at(0.52, 1.86, -0.55)
  }).put({ pos: P(0, 0, 0), rot: yaw, body: 'none' })
  for (const [n, x, z, t] of [['tree_maple_1', -0.95, -0.5, 1.45], ['tree_maple_3', -0.4, -0.75, 1.15], ['tree_dead_2', 1.05, -0.35, 1.2], ['bush_red_1', -1.05, 0.4, 0.3], ['bush_autumn_2', -0.75, 0.75, 0.26], ['rock_1', 0.95, 0.65, 0.26]] as const) g.prop(n, { pos: P(x, 0.45, z), tall: t, body: 'none' })
  const h = g.character('ranger_f', { pos: P(0.42, 0.47, 0.5), rot: yaw - 0.9, scale: 0.42, hold: { right: 'sword_1', left: 'shield_round' } } as any); void h
  g.fx('fire', P(-0.15, 1.0, 0.42), { scale: 0.42, sfx: false, light: false }); g.light({ pos: P(-0.15, 1.35, 0.7), color: '#ff9a3c', power: 0.7, range: 2.2 }); g.light({ pos: P(0.1, 2.0, 0.8), color: '#ffe6cc', power: 1.5, range: 3 })
}

function gecko(g: Game) {
  const top = H + 0.065
  g.model((m) => {
    const skin = '#58ad33', pale = '#d3e694', spot = '#ff8f2b', L = (a: number, b: number, k: number) => a + (b - a) * k, S = (k: number) => k * k * (3 - 2 * k)
    // Tail, back and neck in one line; its thickness grows and shrinks along it.
    const spine: V[] = [[-1.42, 0.1, 0.62], [-1.66, 0.08, 0.3], [-1.45, 0.09, -0.02], [-1.0, 0.12, -0.08], [-0.55, 0.19, 0.0], [-0.1, 0.27, 0.06], [0.32, 0.3, 0.1], [0.66, 0.37, 0.2], [0.9, 0.49, 0.32], [1.04, 0.57, 0.42]]
    m.paint(skin, 'plastic'); m.tube(spine, (t) => t < 0.5 ? L(0.018, 0.17, S(t / 0.5)) : t < 0.72 ? L(0.17, 0.27, S((t - 0.5) / 0.22)) : L(0.27, 0.15, S((t - 0.72) / 0.28)), 22)
    m.paint(pale, 'plastic'); m.tube([[-0.4, 0.12, 0.06], [0, 0.15, 0.13], [0.36, 0.17, 0.18], [0.7, 0.25, 0.3]], (t) => 0.13 + 0.09 * Math.sin(t * Math.PI), 16)
    // Head: wide, flat, with a round snout, turned to whoever looks.
    m.group(() => {
      m.paint(skin, 'plastic'); m.loft([[-0.36, 0.16, 0.16, -0.06], [-0.26, 0.4, 0.34, -0.03], [-0.12, 0.6, 0.45, 0], [0.04, 0.68, 0.47, 0], [0.18, 0.62, 0.42, -0.015], [0.31, 0.47, 0.33, -0.045], [0.41, 0.31, 0.24, -0.068], [0.46, 0.17, 0.14, -0.074], [0.482, 0.03, 0.025, -0.076]])
      m.paint(pale, 'plastic'); m.loft([[-0.2, 0.3, 0.14, -0.155], [0, 0.54, 0.24, -0.135], [0.18, 0.5, 0.22, -0.13], [0.33, 0.33, 0.16, -0.13], [0.42, 0.14, 0.08, -0.125]])
      m.paint('#26420f', 'matte'); m.tube([[-0.315, 0.0, 0.14], [-0.262, -0.08, 0.28], [-0.15, -0.118, 0.405], [0, -0.128, 0.462], [0.15, -0.118, 0.405], [0.262, -0.08, 0.28], [0.315, 0.0, 0.14]], 0.0085, 8); m.both(() => m.ball(0.013).at(0.055, 0.0, 0.452))
      m.both(() => { m.paint(skin, 'plastic'); m.ball(0.17, 6).at(0.245, 0.165, 0.06); m.paint('#ffb21f', 'gloss'); m.ball(0.15, 6).at(0.268, 0.182, 0.112); m.paint('#0d0f0a', 'gloss'); m.ball(0.1, 5).scale(0.42, 1.08, 0.42).at(0.292, 0.186, 0.236); m.paint('#ffffff', 'neon'); m.ball(0.026).at(0.252, 0.25, 0.258); m.paint(skin, 'plastic'); m.ring(0.147, 0.022).turn(1.5, 0, -0.2).at(0.262, 0.178, 0.11) })
    }).turn(0.02, -0.02, 0.1).at(1.08, 0.6, 0.5)
    // Legs with sticky toes.
    const foot = (x: number, y: number, z: number, a: number) => { m.paint(skin, 'plastic'); m.ball(0.075).scale(1, 0.55, 1).at(x, y, z); for (let i = -2; i <= 2; i++) { const b = a + i * 0.52, ex = x + Math.sin(b) * 0.17, ez = z + Math.cos(b) * 0.17; m.paint(skin, 'plastic'); m.tube([[x, y, z], [ex, y, ez]], 0.024, 8); m.paint(spot, 'plastic'); m.ball(0.046).scale(1, 0.5, 1).at(ex, y - 0.004, ez) } }
    const leg = (from: V, knee: V, to: V, a: number) => { m.paint(skin, 'plastic'); m.tube([from, knee, to], (t) => 0.095 - 0.045 * t, 12); foot(to[0], to[1], to[2], a) }
    leg([0.62, 0.3, 0.32], [0.62, 0.34, 0.72], [0.78, 0.035, 0.88], 0.3); leg([0.6, 0.32, 0.02], [0.72, 0.4, -0.34], [0.92, 0.035, -0.42], 1.9); leg([-0.34, 0.2, 0.14], [-0.56, 0.3, 0.46], [-0.36, 0.035, 0.72], 0.2); leg([-0.36, 0.2, -0.08], [-0.6, 0.3, -0.36], [-0.44, 0.035, -0.5], 2.6)
    // Spots down the back.
    m.paint(spot, 'plastic'); for (const [x, y, z, r] of [[-0.62, 0.345, 0.02, 0.05], [-0.36, 0.42, -0.02, 0.06], [-0.12, 0.5, 0.1, 0.065], [0.1, 0.545, -0.02, 0.07], [0.3, 0.548, 0.16, 0.06], [0.52, 0.55, 0.06, 0.06], [-0.24, 0.41, 0.17, 0.045], [0.12, 0.49, 0.24, 0.05], [0.5, 0.5, 0.32, 0.05], [-0.88, 0.265, -0.06, 0.04], [-1.12, 0.215, -0.09, 0.034]]) m.ball(r).scale(1, 0.42, 1).at(x, y, z)
  }).put({ pos: [1.05, top, arc(0.35)], rot: 0.06, scale: 1.06, body: 'none' })
}
