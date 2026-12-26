# Things your own code moves, and recordings
> A sledge, a glider, a marble, a ship with rules of its own: `g.actor(model, { control: true, step })`. You write how it moves; camera, walls, computer players, races, tracks in the snow, ghosts, replays and online play know it by themselves.

```ts
import { game } from 'geco'
game({ title: 'Sledge', controls: { move: true, gas: { label: 'Push' }, brake: true }, play(g) {
  g.world({ biome: 'snow', size: 240, trees: 0.4 })
  const model = g.model((m) => {
    m.paint('#c8452e', 'gloss'); m.box(0.9, 0.1, 1.8, 0.04).at(0, 0.36); m.both(() => m.box(0.07, 0.32, 2.2, 0.03).at(0.4, 0.16))
    m.part('bar', [0, 0.4, 0.8], () => { m.paint('steel'); m.box(0.06, 0.5, 0.06).at(0, 0.6, 0.8); m.box(0.8, 0.06, 0.06).at(0, 0.85, 0.8) })
  })
  const sled = g.actor(model, {
    control: true, rider: 'fox', speed: 22, numbers: { steer: 0 },
    step(dt, input, me) {                                                  // the rules, 60 times a second
      const f = me.settle(dt); me.yaw -= input.move.x * 1.6 * dt           // lies on the snow, takes off over a crest
      const v = me.speed + ((input.down('gas') ? me.top : 0) - me.speed - 40 * Math.sin(f.pitch)) * 0.8 * dt
      me.go(v, 5); me.n.steer = input.move.x                               // ahead at v, sliding a little through the bends
    },
    frame(dt, me) { me.part('bar').rotation.y = -me.n.steer * 0.5 },        // the looks, once a picture
  })
  const run = g.record(sled)
  sled.on('bump', (e) => { if (e.speed > 9) g.win({ title: 'Tree!' }); void g.replay({ of: run }) })   // the whole ride as a film behind the panel
} })
```

## In step
- **Moving**: `me.go(v)` is straight ahead at `v` metres a second, `me.go(v, 5)` with a slide (2 ice, 12 rails); `me.speed` reads it. Or write `me.vel` yourself, and walls stop it, or put `me.pos` where you want it: each of x, y and z for itself. `me.yaw`, `me.pitch` (nose up), `me.roll` (to the right) turn it.
- **`me.settle(dt)`** keeps it on ground or water: height and lean follow what is below, gravity brings it back. Gives `{ y, gap, pitch, roll, kind, deep }`, as `me.under()` does, which changes nothing: `gap` metres below it, `kind` `'snow'`, `'water'` …
- **`me.top`**: `speed` with what a boost or a race makes of it. Use it in place of your own number.
- **`input`** is whoever steers: a person, a computer player, somebody online. Buttons rest while it is held at a start or spins.
- **`me.n`** holds its own numbers. Ghosts and replays run `frame` too: read only `me.n`, `me.vel`, `me.speed` and its turn there.

Calls: `boost(1, 0.4)`, `spinOut()`, `reset([0, 5], 0)`, `drive({ move: [0.4, 1] })` for one that nobody steers, `control(player)`, `enter(hero)` and `leave()`. Events: `bump` (`speed`, `other`, `normal`), `land` (`speed`), `boost`, `spinout`, `reset`.

| option | |
|---|---|
| `control` `camera` | who steers; `'chase'` by itself, or `'third'`, `'top'`, `{ distance: 9 }` |
| `speed` `turn` | what camera, sound and drivers go by; without them they learn while it moves |
| `wheel` | `true`: left and right turn it. `false`: it goes where the stick points, as seen from above |
| `rider` `seat` `pose` | somebody on it, on the part called `seat` or at `[x, y, z]` |
| `solid` `r` `weight` | `false` goes through everything; a ball of that radius in place of a box; kilograms in a shove |
| `floats` `flies` | shores stop it (by itself where it begins on water); height counts in races |
| `ahead` | `true` promises that `step` remembers nothing outside `me.n` and `me.data`, and changes nobody else. Then it answers its player at once in one world over the internet (page `52in1`) |
| `sound` `tracks` | hums like a `'boat'`, `'kart'` …; `false` leaves no tracks or wake |

`g.actor('crab', …)` moves a creature that way: it walks as fast as it is moved. People who walk by themselves are `g.character`, ready cars and planes `g.vehicle`.

## Recordings
```ts
const run = g.record(hero, { numbers: (e) => ({ hp: e.hp }) })   // where anybody goes, 20 times a second, until run.stop()
g.save.best = run.text()                                         // a short text
const ghost = g.ghost(g.save.best, { like: hero, time: () => clock })  // goes the same way again, touches nothing
await g.replay({ of: run, seconds: 20 })                         // as a film; behind the panel of g.win it goes on for ever
run.at(3.5)                                                      // { pos, quat, vel, yaw, n, visible } at any moment
```
`g.ghost`: `color: false` shows it solid, `loop: true` over and over; `ghost.now` is where it is, `remove()` ends it. `g.replay`: `camera: 'film'` changes every few seconds, `'low'`, `'high'`, `'front'` or a place stay; `like` for a text. Without `of` a recording it shows the last seconds of everybody (docs: matches).

Races keep their ghosts by themselves (`ghost: 'name'`), and so does the timed run of a hero, `g.run`.

**Somebody far away**, over a line of your own: send `run.more(0.3)` a few times a second, `far.take(text)` there (`far = g.record.read(first)`), and `g.ghost(far, { like: 'fox', color: false, late: 0.25 })` shows them, smoothly though messages come unevenly or get lost.
