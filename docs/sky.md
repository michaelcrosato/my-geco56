# Sky, light, air and weather
> `g.sky({ time: 'golden', weather: 'fair' })` sets sky, clouds, sun, shadows, ambient light, reflections, haze and weather in one call.

```ts
g.sky()                                        // a sunny afternoon with big clouds
g.sky({ time: 'sunset', weather: 'clear' })
```
Without a call you get `g.sky()`. `g.world()` calls it for you: give `time` and `weather` there. What you ask of `g.sky({ … })` before or after it holds, with the ground colour and motes of the land; `motes: false` clears them.

## Times
`dawn` 5.9 · `morning` 8.5 · `noon` · `afternoon` 15 · `golden` 17.6 · `sunset` 18.5 · `dusk` 19.4 · `night` 22 · `midnight` 0, or any hour with decimals.
The sun suits a camera looking along +Z: it rises ahead on the right, passes behind you at noon and sets ahead on the left. `sunYaw` moves it. For drama look towards a low sun (`golden`, `sunset`, `dawn`); for clear colours keep it behind you (`morning` to `afternoon`).

## Weathers
| | |
|---|---|
| `clear` `fair` `cloudy` | sun with few, some, many clouds and their moving shadows |
| `overcast` `fog` | soft light, no hard shadows. Fog in one place: `g.mist` (page `looks`) |
| `rain` `storm` | drops that burst on whatever they hit, dry places under roofs, wet ground and puddles that mirror signs, people and sky; storms add wind and lightning |
| `snow` `blizzard` | flakes, and snow that settles on everything facing up: ground, roofs, tree crowns, grass |
| `dust` `ash` | sand storm; grey fall with glowing specks |

Roofs work by themselves: under them it stays dry and gets darker. `amount: 0.4` weakens a weather, `snowed: 0.8` lays snow whatever falls. `clouds`, `wind` and `haze` override single parts.

## Changing it while playing
```ts
g.sky.set({ weather: 'storm' }, 15)     // over 15 seconds; clouds gather, then the rain starts
g.sky.set({ time: 'night' }, 30)        // the sun sets, the moon rises
g.sky({ time: 7, cycle: 12 })           // a whole day takes 12 minutes
g.sky.set({ time: myClock })            // a clock of your own may set the hour with every step
g.sky.strike([4, 0, 9])                 // lightning, there
```
Rules may read `g.sky.now`: `hour`, `dark` (0 day … 1 night), `weather`, `rain`, `snow`, `wind`, `windYaw`, `wet`, `white` (snow cover). Events: `g.on('lightning', (pos) => …)`, `g.on('weather', (name, seconds) => …)`.

## Other places
```ts
g.sky({ indoor: true })                 // a bright studio lamp: board games, puzzles, product views
g.sky({ indoor: '#1c1822' })            // a dark room of that colour: your g.light() lamps do the work
g.sky({ space: 'orchid', planets: [{ kind: 'gas', rings: true, yaw: -0.5, pitch: 0.2, size: 0.5 }] })
g.sky({ picture: 'my_sky' })            // your own panorama, 2:1, from the game's assets folder: sky, light and haze
g.sky({ time: 'dusk', tint: '#b060ff', planets: [{ kind: 'ice', yaw: -0.4, size: 0.3 }] })   // an alien world
g.sky({ hdri: 'env_forest' })           // a photographed place: ./geco find --kind hdri
```
Planets: `gas rock ice lava earth moon`.

**Space** is `true` (the seed picks), a name (`ember lagoon orchid abyss aurora forge frost dusk`) or your own:
```ts
g.sky({ space: { gas: ['#0a5c78', '#1fd1b0', '#fff0c2'], density: 0.6, dust: 0.7, star: { size: 0.2, yaw: 0.6 }, hole: { yaw: -0.4, size: 0.2 }, belt: true } })
```
`gas` keeps the hues you give: wide clouds, their other half, hot folds. `star` is a near sun and lights everything; turn it to the side of your ships. `hole` bends the sky around it. Specks rush past to show speed. `name` and any of these mix. For a painted sky without air: `{ picture: 'my_sky', space: true }`. Rocks to fly between: `g.asteroids`.

## Motes
`motes: 'fireflies' | 'pollen' | 'leaves' | 'petals' | 'embers' | 'dust' | 'snowflakes' | 'spores' | 'ash'` (or a list), with `moteAmount` and `moteColor`. Leaves and petals lie where they fell and whirl up behind whoever runs or drives by. They cost almost nothing and make a scene feel alive: pollen in a sunny meadow, fireflies at night, embers near lava, dust in an old hall.

## A night that matters
```ts
game({ title: 'Night Watch', play(g) {
  g.sky({ time: 'golden', cycle: 8, motes: 'fireflies', moteAmount: 0.7 })
  const lamp = g.light({ pos: [2, 3, 5], color: '#ffb066', power: 1.6, glow: true })
  g.update(() => { lamp.enabled = g.sky.now.dark > 0.4 })
  g.every(20, () => { if (g.sky.now.dark > 0.8) spawnGhost() })
} })
```

## Good to know
- Your own shaders know the sky: `#include air, open` gives `through(color, at)` (haze, beams and fog before it) and `openAt(at)` (0 under a roof); `g.sunDir`, `g.sunColor`, `g.wind` (`./geco docs shaders`).
- `hook(material, { name: 'dry', flags: { NO_COVER: 1 } })` keeps snow and rain off a material; `object.userData.noRoof = true` makes an object no roof.
- `look` grades the picture on top of the sky (`./geco docs looks`). Change the time for the mood first, then the look.
- Lamps hardly show in daylight. Use `time: 'dusk'` or later, or `indoor`.
