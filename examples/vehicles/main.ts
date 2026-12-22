// Every kind of vehicle on one test ground. N (Y on a pad) changes to the next one, R puts it back on the road.
import { game, vec, vehicleStyles, VEHICLES, waterOf, type Vehicle, type VehicleKind } from 'geco'

const KINDS = Object.keys(VEHICLES) as VehicleKind[], AIR: VehicleKind[] = ['plane', 'heli', 'ship']

game({
  title: 'Motor Park',
  tagline: 'Thirteen ways to get about',
  look: 'storybook',
  controls: {
    gas: true, brake: true, lookback: true, fire: true, drift: { key: 'Space', pad: 'a' }, boost: { key: 'ShiftLeft', pad: 'x' },
    up: { key: 'Space', pad: 'a', label: 'Climb' }, down: { key: 'KeyC', pad: 'b', label: 'Sink' }, next: { key: 'KeyN', pad: 'y', label: 'Next vehicle' }, reset: { key: 'KeyR', pad: 'select', label: 'Back on the road' },
  },
  play(g, params) {
    const track = g.track({ style: 'beach', seed: 4, width: 16, ramps: 2, boxes: 0, pads: 4 }), water = waterOf(g)
    // Things to knock over on the first straight.
    for (let i = 0; i < 6; i++) for (let k = 0; k <= i % 3; k++) g.box({ size: 1.1, pos: track.along(46 + i * 3, 5).pos.setY(track.along(46 + i * 3, 5).pos.y + 0.56 + k * 1.12), mat: 'wood_oak', body: 'dynamic', mass: 14 })
    /** The nearest open water. */
    const sea = () => { for (let r = 10; r < 400; r += 8) for (let a = 0; a < 6.28; a += 12 / r) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (water && water(x, z) > g.groundAt(x, z) + 2.5 && track.nearest({ x, y: 0, z }).dist > 25) return { x, y: water(x, z), z, yaw: a } } }
    let v: Vehicle | undefined, at = Math.max(0, KINDS.indexOf(params.kind))
    const ride = (n: number, style?: string) => {
      const kind = KINDS[at = (n + KINDS.length) % KINDS.length], start = track.grid(0), wet = kind === 'boat' ? sea() : undefined, p = wet ? vec(wet.x, wet.y, wet.z) : start.pos
      v?.remove(); if (AIR.includes(kind)) p.y += kind === 'plane' ? 26 : 5
      v = g.vehicle(kind, { control: true, pos: p, rot: wet ? wet.yaw : start.yaw, style: style ?? g.pick(vehicleStyles(kind)), driver: true, number: at + 1, seed: at })
    }
    ride(at, params.style)
    g.update(() => { if (g.input.pressed('next')) ride(at + 1); if (g.input.pressed('reset')) v?.reset(); if (v?.kind === 'tank' && g.input.pressed('fire')) { const m = v.recoil(); g.ball({ r: 0.16, pos: m.pos, mat: { color: '#3a3f47', metal: 1, rough: 0.4 }, body: 'dynamic', mass: 30, life: 4 }).vel.copy(m.dir).multiplyScalar(70) } })
  },
})
