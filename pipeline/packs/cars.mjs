// Quaternius Cars, life size, with four separate wheels; the family cars and sports cars in several colours.
import { hex } from '../lib/flat.mjs'
import { bounds, subset } from '../lib/mesh.mjs'
const PAINT = { red: '#c8261c', blue: '#1f5fc4', white: '#e9ecef', black: '#1b1d21', yellow: '#f0b21a', green: '#1f8a4c', silver: '#9aa4ad' }
const CARS = { Cop: ['car_police', 4.7, null], Taxi: ['car_taxi', 4.8, null], NormalCar1: ['car_sedan', 4.7, 'LightBlue|Blue'], NormalCar2: ['car_hatchback', 4.1, 'LightBlue|Blue|White'], SUV: ['car_suv', 4.8, 'White'], SportsCar: ['car_sports', 4.5, 'Orange|DarkOrange'], SportsCar2: ['car_coupe', 4.5, 'White'] }
export default {
  family: 'low', credit: 'cars', fbx: 'quaternius/cars/**/*.fbx', files: '../models/fbx/cars/*.glb', tags: 'traffic driving city street', max: 3400,
  finish: (n) => /black$/i.test(n) ? 'matte' : 'satin',
  async build(pack) {
    for (const file of pack.files(this.files)) {
      const src = file.split('/').pop().replace('.glb', ''), [name, long, body] = CARS[src]; let { geos } = await pack.load(file); const pivots = {}
      geos = geos.flatMap((g) => { // the back wheels are one mesh: cut them apart
        const w = /_(Front|Back)(Right|Left)?Wheels?$/.exec(g.path.at(-1)); if (!w) return [g]
        const f = w[1] === 'Front' ? 'f' : 'b'; if (w[2]) { g.part = `wheel_${f}${w[2] === 'Left' ? 'l' : 'r'}`; return [g] }
        return ['l', 'r'].map((s) => ({ ...subset(g, (t) => (g.pos[g.idx[t * 3] * 3] > 0) === (s === 'l')), part: `wheel_${f}${s}` }))
      })
      for (const p of ['wheel_fl', 'wheel_fr', 'wheel_bl', 'wheel_br']) pivots[p] = { at: bounds(geos.filter((g) => g.part === p)).mid }
      const paint = body && geos.filter((g) => !g.part && new RegExp(`^(${body})$`).test(g.src.getName()))
      if (body && !paint.length) pack.note(`${src}: its paint was not found among ${geos.filter((g) => !g.part).map((g) => g.src.getName())}`)
      const o = { long, type: 'vehicle', col: 'box', pivots, origin: 'drop', lod: true }
      if (!body) { await pack.add(name, geos, o); continue }
      for (const [c, v] of Object.entries(PAINT)) { for (const g of paint) pack.paint(g, hex(v).map((x) => /Dark/.test(g.src.getName()) ? x * 0.7 : x), 'satin'); await pack.add(`${name}_${c}`, geos, o) }
    }
  },
}
