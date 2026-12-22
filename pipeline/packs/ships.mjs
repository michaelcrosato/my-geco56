// Quaternius Spaceships: five small fighters. The originals are plain white; here they get panels, stripes and engines in four liveries.
import { hex } from '../lib/flat.mjs'
import { bounds, faceNormal } from '../lib/mesh.mjs'
import { flatUv } from '../lib/flat.mjs'
const LIVERY = { red: ['#d8dde2', '#c22b20', '#3a3f47', '#ff7a2a'], blue: ['#dfe5ea', '#1d63c9', '#363c48', '#3fc4ff'], green: ['#8b9a86', '#4a5f43', '#2c332c', '#9dff6a'], black: ['#2a2e36', '#d99a1c', '#17191e', '#c86bff'] }, LONG = { Spaceship: 12, Spaceship2: 8.5, Spaceship3: 14, Spaceship4: 7.5, Spaceship5: 12.5 }
export default {
  family: 'low', credit: 'spaceships-2018', fbx: 'quaternius/spaceships-2018/FBX/*.fbx', files: '../models/fbx/ships/*.glb', tags: 'space scifi fighter flying',
  async build(pack) {
    for (const [i, file] of pack.files(this.files).entries()) {
      const src = file.split('/').pop().replace('.glb', ''), { geos } = await pack.load(file), b = bounds(geos)
      for (const [name, [body, stripe, dark, fire]] of Object.entries(LIVERY)) {
        const out = geos.map((g) => { // one colour per face, chosen by where it is and where it looks
          const n = g.idx.length, h = { ...g, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), idx: Uint32Array.from({ length: n }, (_, k) => k), mat: 'flat' }
          for (let t = 0; t < n; t += 3) {
            const v = [g.idx[t], g.idx[t + 1], g.idx[t + 2]], f = faceNormal(g.pos, ...v), l = Math.hypot(...f) || 1, c = [0, 1, 2].map((k) => (g.pos[v[0] * 3 + k] + g.pos[v[1] * 3 + k] + g.pos[v[2] * 3 + k]) / 3), x = Math.abs(c[0]) / (b.size[0] / 2), z = (c[2] - b.lo[2]) / b.size[2]
            let col = body, fin = 'satin'; if (!/White/.test(g.src.getName())) { col = '#0e1a2a'; fin = 'satin' } else if (f[2] / l < -0.92 && z < 0.2 && x < 0.55) { col = fire; fin = 'glow' } else if (f[1] / l < -0.35) col = dark; else if (x > 0.72 || (x < 0.06 && z < 0.55 && f[1] / l > 0.3)) col = stripe; else if (z < 0.16) { col = dark; fin = 'metal' } else if (z > 0.9) col = stripe
            const uv = flatUv(hex(col), fin); v.forEach((q, k) => { h.pos.set(g.pos.subarray(q * 3, q * 3 + 3), (t + k) * 3); h.nor.set(g.nor.subarray(q * 3, q * 3 + 3), (t + k) * 3); h.uv.set(uv, (t + k) * 2) })
          }
          return h
        })
        await pack.add(`spaceship_${i + 1}_${name}`, out, { long: LONG[src], type: 'vehicle', col: 'hull', origin: 'drop' })
      }
    }
  },
}
