// Every machine by name: how it is built and what the engine must know about it. build(name, k) gives geometry at one fineness.
import { Bench, shade } from './kit.mjs'
import { car } from './car.mjs'
import { bus, truck, van } from './box.mjs'
import { boat, forklift, helicopter, jeep, motorbike, snowcat, tractor } from './odd.mjs'

export const MACHINES = {
  police_car: { make: (b) => car(b, 'police'), tags: 'cop patrol cruiser siren emergency', kind: 'car', sound: 'sport', tune: { speed: 52, accel: 7, grip: 9, nitro: 0 } },
  pickup: { make: (b) => car(b, 'pickup'), tags: 'truck farm ranch work', kind: 'car', sound: 'sport', tune: { speed: 40, accel: 8, weight: 1900, offroad: 0.7, travel: 0.34, nitro: 0, lean: 0.09 } },
  van: { make: (b) => van(b, 'van'), tags: 'delivery transporter minibus', kind: 'truck', sound: 'car', tune: { speed: 36, accel: 9, weight: 2200, travel: 0.26, nitro: 0, circle: 6, lean: 0.09 } },
  ambulance: { make: (b) => van(b, 'ambulance'), tags: 'hospital rescue emergency siren', kind: 'truck', sound: 'car', tune: { speed: 40, accel: 8, weight: 2600, travel: 0.26, nitro: 0, circle: 6, lean: 0.1 } },
  truck: { make: truck, tags: 'lorry box freight cargo', kind: 'truck', tune: { speed: 28, accel: 13, weight: 7000, nitro: 0, travel: 0.3, turn: 0.6 } },
  bus: { make: bus, tags: 'coach city public transport', kind: 'truck', tune: { speed: 26, accel: 14, weight: 10000, nitro: 0, travel: 0.26, turn: 0.5, circle: 10 } },
  jeep: { make: jeep, tags: 'military army offroad 4x4 canvas soldier', kind: 'buggy', sound: 'car', tune: { speed: 27, accel: 7, weight: 1200, offroad: 0.9, drift: 0.6, charge: false, travel: 0.4 } },
  tractor: { make: tractor, tags: 'farm field agricultural', kind: 'truck', tune: { speed: 11, accel: 5, weight: 3800, offroad: 1, nitro: 0, circle: 4, travel: 0.3, drift: 0, lean: 0.03 } },
  forklift: { make: forklift, tags: 'warehouse pallet factory lift', kind: 'truck', sound: 'electric', tune: { speed: 6, accel: 2, weight: 3000, nitro: 0, circle: 1.6, travel: 0.1, drift: 0, lean: 0.02, turn: 1.4 } },
  snowcat: { make: snowcat, tags: 'snow groomer tracked ski piste winter arctic', kind: 'tank', sound: 'truck', tune: { speed: 9, accel: 3, weight: 7000, offroad: 1, turn: 0.8 } },
  motorbike: { make: motorbike, tags: 'motorcycle two wheels', kind: 'bike', tune: { speed: 50, accel: 5, charge: false, drift: 0.5 } },
  helicopter: { make: helicopter, tags: 'chopper rescue flying rotor', kind: 'heli' },
  boat: { make: boat, tags: 'motorboat speedboat lake river outboard', kind: 'boat', tune: { speed: 18, accel: 4, charge: false } },
  sedan: { make: (b) => car(b, 'sedan'), tags: 'car saloon automobile family street parked', kind: 'car', tune: { speed: 46, accel: 8.5, nitro: 0 } },
}
export function build(name) {
  const out = [], M = MACHINES[name]; let info, pivots, steer
  for (const [level, k] of [1, 0.45, 0.2].entries()) { const b = new Bench(k), r = M.make(b); shade(b.geos, level ? 14 : 40); for (const g of b.geos) { if (level) g.level = level; delete g.edge; delete g.r; delete g.lamp; delete g.dark; out.push(g) } if (!level) { info = r; pivots = b.pivots; steer = b.steer } }
  return { geos: out, pivots, info, steer }
}
