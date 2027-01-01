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
A whole game: `./geco new x --from surveyor`.

## What comes by itself over 1200 m
- **Ranges, valleys, lakes, deep woods and open country** in the manner of the biome; round `[0, 0]` it is gentle. `volcano` has its burning mountain.
- **Rivers** run in the valleys, from a spring to a lake, the sea or a pool, and keep away from `[0, 0]`, `flat` and `runways`. `rivers: 6`, `false`, or your own from spring to mouth: `rivers: [[[300, -200], [80, 60], [-400, 500]]]`. In `snow` the lakes are ice that carries.
- **Sights**, one for some 400 metres of its side, each where it belongs: a tower on a hill, a wreck on the shore. No kind comes twice before all have been there. `landmarks: ['temple', 'arch']` puts up just these.
- **Your own land**: `height: (x, z, natural) => …` gets all of that too. Rain cuts gullies into its steep slopes; `rain: 0` keeps your heights exactly.
- **Roads**: points far apart are joined round what is steep and wet, with bridges: `paths: [[[0, 60], [-900, 640]]]`, `width: 6` and up for cars. Later: `world.path`, `world.road`.
- **A border for feet and wheels only.** Whoever flies, sails, glides or swims goes on, to islands and hills that are real. About a kilometre out a wind turns them round.

## Placing things
All of docs world holds: `[x, z]`, `world.spots`, `flat`, `g.level(…, { at: [x, z] })`, `g.track`. `g.land` is the world again, in scripts of `./geco play` too.

**Airstrips**: `runways: [[from, to]]`, later `world.runway(from, to)`: level, bare, on the map. A plane needs 250 m; it tells players itself how to take off and climb.

What you build is drawn until it is a pixel small. For small things: `far: 200`.

Whoever is more than 400 m from every player, through a portal too, and from every camera of `g.view` **rests**: people, creatures and parked cars, large ones farther off. They take no steps, are not drawn, and are up again before anybody could see it. What has to go on says `{ sleeps: false }`; `e.asleep` tells. Whoever your code sends somewhere, `await e.goTo(place)`, gets up and arrives.

## Maps
```ts
g.map()                                            // opens it; the action map (M) and a tap on the minimap do so too
g.map.place('Camp', [40, 10], { known: true, icon: 'campfire' })   // there from the start
g.map.places                                       // { name, at, found }; g.on('found', (place, player) => …); its name comes up in large letters by itself
g.map.mark([300, -80]); g.map.marked()             // a player's own mark, as a click on the map sets it
```
Mouse, fingers, stick or keys move it; wheel, shoulder buttons or Q and E zoom, X goes from place to place, a click or a press sets a mark, to which a column of light and arrows along roads lead. In split screen each has a map and a minimap of their own and the game goes on; for one alone it waits.

It shows the land, the streets of `g.city`, or else **a picture from above of whatever stands there**, a dungeon of your own boxes too, cut open where it has a ceiling. In a `g.level` it is the plan of the rooms one has seen. Signs in `g.hud.minimap({ icons })` are on it too.

**A picture of your own**, also a canvas you go on drawing on:
```ts
g.worldMap = { image: 'island', area: [-200, -200, 200, 200] }   // assets/island.png; [minX, minZ, maxX, maxZ] in metres
g.hud.minimap({ image: canvas, area: [0, 0, 64, 64] })           // only for the minimap; image: false for a plain grid
g.hud.minimap({ area: [-30, -30, 30, 30] })                      // a picture from above of just that part
```
North is up: smaller z at the top, larger x on the right.

## Pitfalls
- A land of 4000 m can be played about half a second later than one of 400 m, one of 8000 m about a second. On weak devices trees and fine ground end nearer.
- `g.groundAt` far from everybody works out a piece of land first, some milliseconds: ask at the start, not on every step.
