# Open worlds: lands of kilometres, maps, places to find
> `g.world({ size: 4000 })` is a land to fly over at 100 m/s and to walk through on foot, up to 8000 m. `controls: { map: true }` gives it a map to open, `g.map.place` places to find.

```ts
import { game, vehicleControls } from 'geco'
const TOR: [number, number] = [700, -500], tor = (x: number, z: number) => Math.max(0, 1 - Math.hypot(x - TOR[0], z - TOR[1]) / 800) ** 2 * 380
game({
  title: 'Far Shore', look: 'natural', controls: vehicleControls('plane', { move: true, look: true, jump: true, interact: true, map: true }),
  play(g) {
    g.world({ biome: 'island', size: 4000, height: (x, z, natural) => natural + tor(x, z), runways: [[[0, 60], [0, 340]]] })
    g.map.place('The Old Light', [-900, 700], { r: 60, icon: 'lighthouse', text: 'Dark since the great storm' })
    g.map.place('High Tor', TOR, { r: 120 })
    g.character('ranger_f', { control: true, pos: [6, 66], skills: ['glide'] })
    const plane = g.vehicle('plane', { style: 'prop', driver: false, speed: 80, pos: [0, 74] })   // it looks down the strip
    g.use(plane, { label: 'Fly', r: 5, when: () => !plane.rider, run: (who) => plane.enter(who) })
    g.hud.minimap({ range: 250 }); g.on('found', () => { if (g.map.places.every((p) => p.found)) g.win() })
  },
})
```
A whole game of it, with a volcano, a canyon and a hermit: `examples/surveyor`.

## What comes by itself over 1200 m
- **Ranges, valleys, lakes, deep woods and open country** in the manner of the biome; round `[0, 0]` it is gentle. `volcano` has its burning mountain.
- **Rivers** run in the valleys, from a spring to a lake or the sea; one that finds no way out ends in a pool. They keep away from `[0, 0]`, `flat` and `runways`. `rivers: 6`, `false`, or your own from spring to mouth: `rivers: [[[300, -200], [80, 60], [-400, 500]]]`. In `snow` the lakes are ice that carries.
- **Sights**, one for some 400 metres of its side, each where it belongs: a tower on a hill, a wreck on the shore, a waterfall where the land falls. No kind comes twice before all that suit the land were there. `landmarks: ['temple', 'arch']` puts up just these, `false` none, `paths: false` only the trails.
- **Your own land**: `height: (x, z, natural) => …` gets all of that too. Return the same number for the same place, always: the land is worked out while people walk through it. Rain cuts gullies into steep slopes and raises nothing; `rain: 0` keeps your heights exactly.
- **Roads**: points far apart are joined round what is steep and wet, with bridges over rivers: `paths: [[[0, 60], [-900, 640]]]`, `width: 6` and up for cars. `world.path` and `world.road` later do the same.
- **A border for feet and wheels only.** Whoever flies, sails, glides or swims goes on, to islands and hills that are real. About a kilometre out, at the dashed line on the map, a wind turns them round and says so.

## Placing things
All of docs world holds: `[x, z]`, `world.spots`, `flat`, `g.level(…, { at: [x, z] })`, `g.track`. `g.land` is the world again, in scripts of `./geco play` too.

**Airstrips**: `runways: [[from, to]]`, or later `world.runway(from, to)`: level, no tree before its ends, white boards, on the map. A plane needs 250 m. It tells players itself to hold the throttle, `[gas]`, and that the stick upwards climbs.

What you build is drawn until it is a pixel small. Small things that nobody misses: `far: 200`.

Whoever is more than 400 m from every player, through a portal too, and from every camera of `g.view` **rests**: people, creatures and parked cars, large ones farther off. They take no steps, are not drawn, and are up again before anybody could see it. What has to go on says `{ sleeps: false }`; `e.asleep` tells.

## Maps
```ts
g.map()                                            // opens it; the action map (M) and a tap on the minimap do so too
g.map.place('Camp', [40, 10], { known: true, icon: 'campfire' })   // there from the start
g.map.places                                       // { name, at, found }; g.on('found', (place, player) => …); its name comes up in large letters by itself
g.map.mark([300, -80]); g.map.marked()             // a player's own mark, as a click on the map sets it
```
Drag it, pinch it, or move it with stick or keys; wheel, shoulder buttons or Q and E zoom, X goes from place to place, a click or a press sets a mark: a column of light, a sign at the edge of the screen and arrows along roads lead there. In split screen each has a map and a minimap of their own and the game goes on; for one alone it waits.

It shows the land, the streets of `g.city`, or else **a picture from above of whatever stands there**: an arena or a dungeon of your own boxes, cut open where it has a ceiling. In a `g.level` one is in, it is the plan of the rooms one has seen. Signs in `g.hud.minimap({ icons })` are on it too.

**A picture of your own**, drawn, painted or on a canvas you go on drawing on:
```ts
g.worldMap = { image: 'island', area: [-200, -200, 200, 200] }   // assets/island.png; [minX, minZ, maxX, maxZ] in metres
g.hud.minimap({ image: canvas, area: [0, 0, 64, 64] })           // only for the minimap; image: false for a plain grid
g.hud.minimap({ area: [-30, -30, 30, 30] })                      // a picture from above of just that part
```
North is up: smaller z at the top, larger x on the right.

## What it costs
A land of 4000 m can be played about half a second later than one of 400 m, one of 8000 m about a second; both take a twentieth more of the graphics card's memory. The loading screen shows how far it is. In flight pieces of it are worked out beside the game. On weak devices trees and fine ground end nearer.

## Pitfalls
- `g.groundAt` far from everybody works out a piece of land first, some milliseconds: ask for a hundred places at the start, not on every step.
- `g.worldMap` and marks are only for looks; online every device has its own.
