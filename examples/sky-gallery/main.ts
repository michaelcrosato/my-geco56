// Every hour and every weather over one simple landscape. Left and right go through them, each change taking three seconds.
// Other scenes: table (a board game under a lamp), room (a dark hall), space, photo (photographed skies).
import { game, fbm, ridged, Rng, THREE, type SkyOptions } from 'geco'

const SKIES: SkyOptions[] = [
  { time: 'afternoon' }, { time: 'golden', motes: 'pollen' }, { time: 'sunset', weather: 'clear' }, { time: 'dusk', planets: [{ kind: 'gas', rings: true, yaw: 0.2, pitch: 0.35, size: 0.4 }] }, { time: 'night', motes: 'fireflies' }, { time: 'midnight' }, { time: 'dawn', haze: 1.6 }, { time: 'morning', motes: 'petals' }, { time: 'noon' },
  { time: 14, weather: 'cloudy' }, { time: 14, weather: 'overcast' }, { time: 14, weather: 'rain' }, { time: 17, weather: 'storm' }, { time: 7, weather: 'fog' }, { time: 13, weather: 'snow' }, { time: 13, weather: 'blizzard' }, { time: 16, weather: 'dust' }, { time: 15, weather: 'ash', motes: 'embers' }, { time: 16.5, motes: 'leaves' },
]

const height = (x: number, z: number) => {
  const r = Math.hypot(x, z), near = fbm(x * 0.012, z * 0.012, 4, 3) * 7 * Math.min(1, r / 60), lake = -5 * Math.exp(-(((x + 34) / 26) ** 2 + ((z - 46) / 20) ** 2))
  return near + lake + Math.max(0, r - 150) * (0.02 + 0.17 * ridged(x * 0.0032, z * 0.0032, 4, 5))
}
const land = (g: any) => {
  const size = 1700, n = 220, geo = new THREE.PlaneGeometry(size, size, n, n); geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color('#6f9a48'), b = new THREE.Color('#8f8a78'), s = new THREE.Color('#b9a878'), c = new THREE.Color()
  for (let i = 0; i < p.count; i++) { // denser in the middle
    const k = (v: number) => Math.sign(v) * (Math.abs(v) / (size / 2)) ** 1.9 * (size / 2), x = k(p.getX(i)), z = k(p.getZ(i)); p.setXYZ(i, x, height(x, z), z)
  }
  geo.computeVertexNormals(); const nn = geo.attributes.normal
  for (let i = 0; i < p.count; i++) { c.copy(a).lerp(b, THREE.MathUtils.smoothstep(1 - nn.getY(i), 0.12, 0.35)); if (p.getY(i) < -1.6) c.lerp(s, 0.85); c.multiplyScalar(0.92 + 0.16 * fbm(p.getX(i) * 0.09, p.getZ(i) * 0.09, 3, 9)); c.toArray(col, i * 3) }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); m.receiveShadow = true; m.castShadow = true; g.scene.add(m); g.terrainHeight = height
  const water = new THREE.Mesh(new THREE.PlaneGeometry(130, 110), new THREE.MeshStandardMaterial({ color: '#0d2b33', roughness: 0.06, metalness: 0 })); water.rotation.x = -Math.PI / 2; water.position.set(-34, -2, 46); water.receiveShadow = true; g.scene.add(water)
}

const table = (g: any) => { // a board game: small things under a soft lamp
  g.sky({ indoor: true }); g.box({ pos: [0, -0.06, 0], size: [2.6, 0.12, 1.8], mat: { color: '#8a5a38', rough: 0.5 }, round: 0.05 }); g.plane({ size: [14, 0, 14], pos: [0, -0.8, 0], mat: '#5f6470' })
  for (let i = 0; i < 64; i++) g.box({ pos: [-0.49 + (i % 8) * 0.14, 0.015, -0.49 + (i >> 3) * 0.14], size: [0.138, 0.03, 0.138], round: 0.008, mat: { color: (i + (i >> 3)) % 2 ? '#ead9b8' : '#4d6b57', rough: 0.45 }, body: 'none' })
  const r = new Rng(3); for (let i = 0; i < 18; i++) { const x = -0.49 + r.int(0, 7) * 0.14, z = -0.49 + r.int(0, 7) * 0.14, mat = { color: i % 2 ? '#d8523a' : '#3b6fc4', rough: 0.3, coat: 1 }; g.cylinder({ pos: [x, 0.055, z], r: 0.042, h: 0.05, mat, body: 'none' }); g.ball({ pos: [x, 0.115, z], r: 0.036, mat, body: 'none' }) }
  g.box({ pos: [0.85, 0.07, 0.1], size: 0.13, rot: 0.5, mat: '#fafafa', body: 'none' }); g.ball({ pos: [0.95, 0.09, -0.35], r: 0.09, mat: { color: '#fff', metal: 1, rough: 0.05 }, body: 'none' }); g.cylinder({ pos: [-0.95, 0.1, 0.2], r: 0.1, h: 0.2, mat: { glass: true, color: '#cfe8ff' }, body: 'none' })
  g.camera.look([0.9, 1.15, -1.75], [0.05, 0, -0.05], 42)
}
const room = (g: any, p: { color?: string }) => { // a hall lit by its lamps
  g.sky({ indoor: p.color ?? '#1c1822' }); g.plane({ size: [30, 0, 30], mat: '#5a5560' }); for (const [x, z, w, d] of [[0, 9, 18, 0.5], [-9, 0, 0.5, 18], [9, 0, 0.5, 18]]) g.box({ pos: [x, 2.5, z], size: [w, 5, d], mat: '#7a7280' })
  for (const x of [-5, 0, 5]) for (const z of [-2, 4]) { g.cylinder({ pos: [x, 2.5, z], r: 0.45, h: 5, mat: '#8b8390' }); g.box({ pos: [x, 0.25, z], size: [1.3, 0.5, 1.3], mat: '#6f6776' }) }
  g.light({ pos: [-7.5, 2.6, 5], color: '#ff9b4a', power: 1.6, flicker: 0.5 }); g.light({ pos: [7.5, 2.6, 5], color: '#ff9b4a', power: 1.6, flicker: 0.5 }); g.light({ pos: [0, 2.2, 8], color: '#58a6ff', power: 1.4 }); g.capsule({ pos: [1.5, 0.9, 0], mat: '#d9694a', r: 0.3, h: 1.8 }); g.ball({ pos: [-1.8, 0.6, 0.5], r: 0.6, mat: { color: '#fff', metal: 1, rough: 0.1 } })
  g.camera.look([0, 2.4, -9], [0, 1.6, 2], 58)
}
const space = (g: any) => {
  g.sky({ space: true, planets: [{ kind: 'earth', yaw: 0.42, pitch: 0.12, size: 0.62 }, { kind: 'gas', rings: true, yaw: -0.62, pitch: 0.3, size: 0.2 }] })
  const r = new Rng(8); for (let i = 0; i < 40; i++) { const a = r.range(-1.1, 1.1), d = r.range(14, 90); g.mesh(new THREE.IcosahedronGeometry(1, 1), { pos: [Math.sin(a) * d, r.range(-14, 14), Math.cos(a) * d], scale: r.range(0.5, 3), rot: [r.range(0, 6), r.range(0, 6), 0], mat: { color: '#7d7168', facets: true, rough: 0.95 }, body: 'none' }) }
  const hull = { color: '#d9dde2', metal: 0.6, rough: 0.35 }; g.cylinder({ pos: [0, 0, 6], r: 0.9, h: 6, rot: [Math.PI / 2, 0.5, 0], mat: hull, body: 'none' }); g.ring({ pos: [0, 0, 6], r: 3, h: 0.35, rot: 0.5, mat: hull, body: 'none' }); g.box({ pos: [0, 0, 6], size: [6, 0.25, 0.5], rot: 0.5, mat: hull, body: 'none' })
  g.camera.look([-3, 1.6, -5], [0.5, 0.6, 6], 60)
}
// Photographed skies from the library: ./geco find --kind hdri
const PHOTOS = ['sky_golden', 'sky_clouds', 'env_forest', 'env_street_night', 'studio_soft', 'sky_milkyway']
const photo = (g: any, p: { name?: string }) => {
  g.sky({ hdri: p.name ?? PHOTOS[0] }); g.cylinder({ pos: [0, -0.1, 0], r: 9, h: 0.2, mat: { color: '#8d8a84', rough: 0.7 } })
  ;['#f2f2f2', { color: '#ffffff', metal: 1, rough: 0.03 }, { color: '#e8b34a', metal: 1, rough: 0.28 }, { color: '#c62f2f', rough: 0.25, coat: 1 }, '#2a2a2a'].forEach((mat, i) => g.ball({ pos: [-3.8 + i * 1.9, 0.72, 1.5], r: 0.72, mat, body: 'none' }))
  g.capsule({ pos: [2.6, 0.88, 0], r: 0.28, h: 1.76, mat: '#d9694a', body: 'none' }); g.camera.look([0, 1.8, -7], [0, 1.5, 3], 58)
}
game({
  title: 'Sky gallery', look: 'natural', controls: { next: { key: 'ArrowRight', label: 'Later' }, prev: { key: 'ArrowLeft', label: 'Earlier' } }, scenes: { table, room, space, photo },
  play(g, params: { sky?: SkyOptions }) {
    land(g); g.sky(params.sky ?? {})
    const r = new Rng(4), on = (x: number, z: number, up = 0): [number, number, number] => [x, height(x, z) + up, z]
    for (let i = 0; i < 150; i++) { // trees of cones and balls
      const an = r.range(0, 6.28), d = 14 + r.next() ** 0.7 * 190, x = Math.sin(an) * d, z = Math.cos(an) * d, y = height(x, z), k = r.range(0.8, 1.5); if (y < -1.4 || (Math.abs(x) < 9 && z < 24 && z > -30)) continue
      g.cylinder({ pos: on(x, z, 0.9 * k), r: 0.16 * k, h: 2 * k, mat: '#6b4a34', body: 'none' })
      if (r.chance(0.55)) for (let j = 0; j < 3; j++) g.cone({ pos: on(x, z, (2.1 + j * 1.15) * k), r: (1.55 - j * 0.38) * k, h: 1.9 * k, mat: ['#2f6a45', '#38784b', '#43874f'][j], body: 'none' })
      else for (const [ox, oy, oz, s] of [[0, 3, 0, 1.35], [0.8, 2.6, 0.3, 0.95], [-0.7, 2.7, -0.4, 1]]) g.ball({ pos: on(x, z).map((v, q) => v + [ox, oy, oz][q] * k) as any, r: s * k, mat: ['#5d9440', '#6aa348', '#7d9f3c'][r.int(0, 2)], body: 'none' })
    }
    const mats = ['#f2f2f2', { color: '#ffffff', metal: 1, rough: 0.03 }, { color: '#e8b34a', metal: 1, rough: 0.28 }, { color: '#c62f2f', rough: 0.25, coat: 1 }, '#2a2a2a']
    mats.forEach((mat, i) => g.ball({ pos: on(-5.2 + i * 1.9, 3.5, 0.72), r: 0.72, mat, body: 'none' }))
    g.capsule({ pos: on(4.8, 2.2, 0.88), r: 0.28, h: 1.76, mat: '#d9694a', body: 'none', tag: 'person' })
    g.box({ pos: on(8.2, 5.5, 0.6), size: 1.2, mat: '#c9a06a', body: 'none' }); g.box({ pos: on(9.3, 4.6, 0.4), size: 0.8, rot: 0.5, mat: '#c9a06a', body: 'none' })
    // a small house, to see walls in shade and rain on a roof
    const hx = 13, hz = 17, hy = height(hx, hz); for (const [x, y, z, w, h, d] of [[0, 1.4, 3, 7, 3.4, 0.25], [-3.4, 1.4, 0, 0.25, 3.4, 6], [3.4, 1.4, 0, 0.25, 3.4, 6], [-2.4, 1.4, -3, 2.3, 3.4, 0.25], [2.4, 1.4, -3, 2.3, 3.4, 0.25], [0, 2.8, -3, 2.6, 0.7, 0.25]]) g.box({ pos: [hx + x, hy + y, hz + z], size: [w, h, d], mat: '#e9dcc3', body: 'none' })
    for (const s of [-1, 1]) g.box({ pos: [hx + s * 2.05, hy + 4.1, hz], size: [4.9, 0.22, 7.4], rot: [0, 0, -s * 0.62], mat: '#a5503f', body: 'none' }); g.box({ pos: [hx, hy + 0.02, hz], size: [7, 0.2, 6.4], mat: '#8a6f55', body: 'none' })
    g.camera.look([0, height(0, -9) + 2.1, -9.5], [0.6, height(0, 6) + 2.2, 6], 58)
    let at = 0; g.update(() => { const step = (g.input.pressed('next') ? 1 : 0) - (g.input.pressed('prev') ? 1 : 0); if (step) { at = (at + step + SKIES.length) % SKIES.length; g.sky.set({ motes: [], planets: [], haze: 1, ...SKIES[at] }, 3) } })
    ;(window as any).view = { low: () => g.camera.look([0, height(0, -9) + 1.7, -9.5], [0.6, height(0, 6) + 4.4, 6], 58), up: () => g.camera.look([0, height(0, -9) + 1.7, -9.5], [0.6, height(0, 6) + 14, 6], 75), at: (yaw: number, pitch = 0.1, fov = 58) => g.camera.look([0, height(0, -9) + 2.1, -9.5], [Math.sin(yaw) * 20, height(0, -9) + 2.1 + Math.tan(pitch) * 20, -9.5 + Math.cos(yaw) * 20], fov), lum: () => { const P = g.render.pipeline as any, b = new Uint16Array(4); g.render.gl.readRenderTargetPixels(P.lum[P.lumIndex], 0, 0, 1, 1, b); return +THREE.DataUtils.fromHalfFloat(b[0]).toFixed(3) } }
  },
})
