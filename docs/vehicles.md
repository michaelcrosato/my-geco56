# Vehicles
> `g.vehicle('kart', { control: true })` with `controls: vehicleControls('kart')` is ready to drive: model, driver, handling, camera, skids, sparks and engine sound. Races: `./geco docs racing`, `gates`, roads: `tracks`. Rules of your own: `actors`. Guns, dogfights, space battles: `./geco docs flying`.

| kind | drives like | shapes (`style`) |
|---|---|---|
| kart | hop, drift, three charges | classic bolt bubble hotrod retro dune |
| car | road car with a boost tank | coupe mini muscle police taxi |
| racer | 64 m/s, glued to the road | formula gt |
| truck | heavy, shoves everyone | pickup monster hauler |
| buggy | loose, loves dirt and bumps | dune beach |
| bike | leans into bends | sport chopper scooter |
| board | tap drift to jump, again for a trick; hills matter | skate snow jet |
| hover | floats over land and water, slides | blade pod |
| boat | needs water (`g.world` or `g.water`): ashore it only crawls | speed fan |
| tank | turns on the spot, turret follows the view | heavy toy |
| plane | banks, levels itself, lands and takes off | prop jet |
| heli | stick leans it, `up` and `down` climb and sink | scout |
| ship | flies where you look; `steerBy: 'stick'` for arcade | fighter arrow saucer |

**Looks**: `{ color, accent, style, number, seed, driver: 'cat' }`. Drivers: racer ace cat bear panda bunny fox frog robot alien skull astro duck, `false` for an empty seat. `g.vehicleModel({ kind: 'kart', color: '#e5262b' })` builds only the model, for menus and garages. Library models work too: `g.vehicle('toy_truck_red')`, `g.vehicle('low_car_police', { kind: 'car' })`; anything named wheel turns.

**Handling** is one line of readable numbers, given as options or changed later in `v.tune`: `speed` (m/s), `accel` (seconds to top speed), `brake`, `turn` (rad/s), `circle` (m), `grip` (12 on rails, 6 slides, 2 floats), `weight` (kg), `drift`, `charge`, `boost` (0.3 is 30 % faster), `nitro` (seconds in the tank), `hop`, `offroad` (1 does not mind grass), `slope`, `travel`, `lean`. `VEHICLES.kart` holds the defaults. A graze along a wall costs little, being led round a bend by one a good deal.

## Realistic vehicles
`g.prop` parks them, `g.vehicle` drives them. They bear a look from half a metre, inside too.
```ts
const car = g.prop('real_pickup', { pos: [4, 0], rot: 0.4, color: '#35586a', wear: 0.5, lights: true })
g.use(car, { label: 'Open the bonnet', once: true, run: () => car.open('bonnet') })   // car.doors names what opens; car.close(name)
car.lights({ hazard: true }); g.prop('real_sedan', { pos: [9, 2], wreck: true })
const van = g.vehicle('car', { body: 'real_van', control: true, camera: 'first', driver: 'real_casual_m', lights: true })
```
`real_sedan real_police_car real_pickup real_van real_ambulance real_truck real_jeep real_bus real_tractor real_forklift real_snowcat real_motorbike real_helicopter real_boat`
- **color, accent**: any paint; without them each place picks its own. **wear** 0 new, 0.5 in daily use, 1 a hulk. **wreck** burnt, flat tyres, no glass, a door gone.
- **lights**: `true` is head and tail, or `{ head, tail, brake, left, right, hazard, back, alarm, work }`. Brake and reversing lamps come by themselves. The four nearest beams light the ground.
- **Parts**: `car.part('wheel_fl')`, `'steering'`, `'forks'`, `'blade'`, `'rotor'`; `heli.spin()` turns the rotor.
- **Driving**: speed, springs, engine and kind fit the body. `v.view('first')` and `v.view('chase')` switch the view; `v.lights()`, `v.open('door_r')`.

**Drive by code**: `v.drive({ gas: 1, steer: -0.4, drift: true })` stays until changed. Then `v.boost(1.5)`, `v.jump(8)`, `v.spinOut()`, `v.shrink(4)`, `v.reset()`, `v.held = true` (engine runs, nothing moves).
**Read**: `speed` (m/s), `kmh`, `grounded`, `airTime`, `drifting` (-1, 0, 1), `level` (0 to 3), `boosting`, `nitro`, `slip`, `surface`, `near` (place on the track).
**Hear**: `v.on('boost' | 'miniturbo' | 'drift' | 'charge' | 'trick' | 'land' | 'crash' | 'bump' | 'spinout' | 'pad' | 'slipstream' | 'splash' | 'reset', (info) => …)`; `crash` has `speed`, `square` (0 graze, 1 head on) and `normal`, `bump` has `other` and `speed`.

**Getting in and out**
```ts
g.use(car, { label: 'Drive', when: () => !car.rider, run: (who) => car.enter(who) })   // interact gets out again
```
`car.enter(hero)` seats any character (moves: drive, ride) and hands the wheel to the player who steers them; `car.leave()`, or the end of the car, puts them beside it, back in control.

**A city with traffic**
```ts
import { game, vehicleControls } from 'geco'
game({
  title: 'Getaway', controls: vehicleControls('car'),
  play(g) {
    const road = g.track({ style: 'city', seed: 9, width: 16, pads: 0, boxes: 0 }), me = g.vehicle('car', { control: true, style: 'muscle', pos: road.at(0).pos })
    for (let i = 1; i < 12; i++) {
      const s = road.at(i / 12, 4), v = g.vehicle('car', { pos: s.pos, seed: i, speed: 14 }); v.yaw = Math.atan2(s.dir.x, s.dir.z)
      v.update = () => { const to = road.along(v.near.t * road.length + 12, 4).pos, d = to.sub(v.pos); v.drive({ gas: 1, steer: Math.sin(v.yaw - Math.atan2(d.x, d.z)) * 2 }) }
    }
    me.on('crash', ({ speed }) => { if (speed > 12) me.hurt(speed) })
  },
})
```
**A tank that shoots**
```ts
const tank = g.vehicle('tank', { control: true, hp: 100 })   // controls: vehicleControls('tank')
g.update(() => { if (g.input.pressed('fire')) { const { pos, dir } = tank.recoil(); g.shoot({ from: pos, dir, speed: 70, blast: 3, damage: 40 }) } })
```

**Good to know**
- On a touch screen it accelerates by itself (`auto: false` to stop that); pulling the stick back brakes.
- A vehicle finds the scene's `g.track` by itself: pads boost it, grass slows it, `reset` puts it back. Outside, the landscape decides the surface.
- `effects: false` for parked cars and crowds. Without a driver input a standing vehicle costs nothing.
- Change `v.tune`, not `v.vel`: speed is worked out each step. For a kick use `boost` or `jump`.
