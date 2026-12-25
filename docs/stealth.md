# Stealth: light, guards, alarms
> `g.guard(e, { patrol })` makes a guard one can creep past, `g.lit(hero)` tells how much light falls on somebody, `g.hud.eye()` shows it.

```ts
const hero = g.character('assassin_f', { pos: [0, -12], control: true, hp: 60 })   // controls: ['interact', 'crouch', 'sprint', 'throw']
g.guard(g.character('guard_m_1', { pos: [-6, 4], hp: 60, tag: 'enemy' }), {
  patrol: [[-6, 4], { at: [6, 4], wait: 4, look: [6, 20] }], cone: true,             // for cameras from above: how far it sees in the dark, and in the light
})
const lamp = g.light({ pos: [0, 4, 4], power: 1.4, range: 12 }), box = g.box({ pos: [3, 1, 8], size: [0.4, 2, 0.4] })
g.use(box, { label: 'Lights', run: () => { lamp.enabled = !lamp.enabled } })
g.hide({ at: [-4, 9] })                                                               // a locker to wait in
g.hud.eye()
```
A whole game: `./geco new x --from garden`.

## Light is a number
`g.lit(place or entity)`, 0 dark to 1 bright, the same on every machine and at every quality, without flicker:

sun 1 · shade by day, clouds 0.4 to 0.6 · dusk 0.26 · moonlight 0.15 · shade at night 0.05 · under a lamp 0.6, four metres beside it 0.4 · a dark room under 0.05 · power cut with red lamps 0.1 to 0.4 · in the beam of a torch 0.8 at 4 m, 0.3 at 20 m

It counts sun, moon, hour, weather, lamps and windows of a level (`night: true`), `g.light`, fires, flares, torches, headlamps. Nothing shines through walls. Your own rules: `if (g.lit(vampire) > 0.5) vampire.hurt(1)`.

## What guards notice
Metres at which a guard with `sight: 16` sees somebody who …

| | walks | runs | crouches | crouches still |
|---|---|---|---|---|
| in the sun | 20 | 22 | 12 | 9.5 |
| under a lamp | 17 | 19 | 10 | 8 |
| at dusk | 11 | 12 | 6.5 | 5 |
| in moonlight | 8 | 9 | 5 | 4 |
| in a dark room | 4.5 | 5 | 3 | 2 |

- Less from the corner of its eye, in fog, and when only a head shows; whoever holds a burning torch is seen as under a lamp. Fog and smoke hide by themselves: `g.mist` (page `looks`). Bushes: `who.cover = 0.7` hides that share.
- **To be sure** it needs about a second (`notice: 1.3`), longer from afar: a ? grows over its head, then comes a !. Back into the dark in time, and it only goes to look.
- **It hears** running at 8 m, walking at 3, crouching at 1: a third more on metal, a quarter less on grass, half on carpet, less in rain. A door 6, a stone (`g.toss(hero, { look: 'stone' })`) 10, `g.noise(place, 15, hero)`; half of it through walls. It goes there and looks about.
- **It finds** doors left open (`auto: false`), lamps that went out, and who lies on the ground.
- **It saw you step into a locker?** It opens that one.

**Takedown**: from behind, `[interact]` puts it to sleep for 45 seconds. It fails before its eyes and once it has seen you: then it turns round. A guard who has seen you needs a second to call: silenced before that, nobody comes. From code: `e.brain.takedown(hero)`, `.sleep(40)`, `.wake()`.

## The alarm
`g.alarm.level` goes from `calm` to `alert` when one calls: the nearest three come. Unseen for 6 seconds they `search` for 22, then `caution` for 30: faster, with better eyes. `g.alarm.raise(camera.pos, hero)` for cameras and wires, `.warn(place)`, `.calm()`, `.clock.search = 40`, `.most = 5`, `.times`. `alarm: 'cellar'` makes one of its own.

`g.on('alarm', (level, was) => …)` · `e.on('notice', ({ what, at, by }) => …)`: sight step noise door lamp body light call touch blow · `sleep` `wake` `taken` `fix`.

## What happens by itself

| | Switch |
|---|---|
| sees by light, hears floors and rain | `shadows: false`; on other minds `shadows: true` |
| ? and ! with a sound | `signs: false` |
| calls the others | `alarm: false` |
| shuts doors, lights lamps, wakes sleepers | `minds: false` |
| takedown on `[interact]` | `takedown: false`, or `'kill'`; `sleeps: 20` |
| stops on its round | `wait: 0` at a place |
| fear at the edges, tense music | `game({ dread: false })`, `g.dread.auto = false`; `true` for games without guards. Your own `g.music.mood` wins |
| eye on the display | only with `g.hud.eye()` |

**The eye** opens as far as one can be seen; its ring fills while somebody grows sure, then shows how long the alarm lasts; arcs point to whoever it is. For your own: `hero.exposure`, `hero.seen`, 0 to 1.

## Creatures and light
`light: 'seek'` hunts whoever carries a torch and runs to flares and lamps · `'flee'` keeps to the dark and backs away from a beam · `'freeze'` cannot move while light is on it. On any kind: `brain: { kind: 'melee', light: 'freeze' }`.

## Tests
`await t.goTo('pear', { sneak: true })` creeps past guards, waits and hides from their eyes.

## Pitfalls
- Cover is 1.8 m high for somebody who stands, 1 m for somebody who crouches. Walls, roofs, hills and trunks give shade, leaves do not.
- At night a few lamps with dark ways beside them make the game; by day only walls help.
