# Places: names, squares, decks
> `g.zone({ pos, r, name: 'The old mill' })` names a part of the world: read at the first visit, then on the map, with music, weather and a view of its own. `g.pave('square', { r: 12 })` lays the ground of one in a word.

```ts
import { game } from 'geco'

game({ title: 'Market day', look: 'storybook', controls: { jump: true, map: true }, play(g) {
  g.world({ biome: 'meadow', size: 180, time: 'golden' }); const hero = g.character('ranger_f', { pos: [0, -18], control: true, hp: 80 })
  g.zone({ pos: [0, 50], r: 24, name: 'The old mill', text: 'Nobody has ground here for years', icon: 'windmill', sky: { weather: 'fog' }, music: { style: 'dungeon' }, camera: { distance: 9 } })
  g.on('place', (who, name) => { if (name === 'The old mill') g.sfx('bell_ding', { at: who }) })
  g.every(1, () => { if (g.place(hero) === 'Market square') hero.heal(1) })

  const square = g.pave('square', { at: [0, 0], r: 11 }), y = square.pos.y; g.zone({ pos: [0, 0], r: 12, name: 'Market square' })
  g.pave('square', { at: [0, 0], r: 2.8, high: 0.5, color: '#c9bfa8' }); g.fx('fountain', [0, y + 0.6, 0])            // a fountain
  g.water({ area: { at: [0, 0], r: 2 }, level: y + 0.55, depth: 0.2, dig: false })
} })
```

## Zones
`g.zone({ pos, r })` or `size: [w, h, d]`, with `enter(who)`, `leave(who)`, `stay(who, dt)`, `once`, `by: 'enemy'` (default `'player'`), `tag`. It gives back an entity: `remove()` ends it.

| With | |
|---|---|
| `name`, `text`, `icon` | a title at the first visit, in split screen for whoever is there, a sign on the map from then on (`known: true`: from the start). `g.on('found', (place) => …)`, `g.map.places` |
| `music` | fades over; what played before comes back, or what was asked for meanwhile. Every device plays that of its own player; `null` is silence |
| `sky` | weather and air, not the hour; the weather of `g.days` goes on outside. With several players the place where most of them are has its way, for all alike, so rules may count on it |
| `camera` | `distance height pitch yaw fov look`, as `g.camera.hint` |
| `seconds` | how long music and sky take, 4 |

Of places that lie in each other the smallest counts: a cellar within a farm within a valley. Two zones with one name are one place. `g.place(anybody)` gives the name, or nothing.

## Laid ground
| Word | |
|---|---|
| `square` | setts in rings when round, in rows when not, with a border of slabs; also `plaza`, `patio`, `courtyard` |
| `deck` | boards on a frame |
| `carpark` | asphalt; bays along the sides from `size: [12, 10]` on |
| `dancefloor` | tiles that change with the beat of the music and shine at night |
| `court` | lines for ball games |
| `earth` | bare trodden ground of the land, with a soft edge |
| `cobblestone_fan` … | any surface of the library: `./geco find --kind material stone` |

`{ at, r }` is round, `{ at, size: [w, d], rot }` a rectangle; `color`, `high` above the ground, `height` of the ground itself. In a landscape the land is made level first and nothing grows there, but what was laid before stays as it is; without one it lies on what is there. Right in the landscape: `g.world({ flat: [{ at: [0, 0], r: 9, ground: 'square' }] })`. Snow, rain, regions and prints treat it like any ground, but fire stops at stone and asphalt; the map shows it; cars hold on it as on a road.
