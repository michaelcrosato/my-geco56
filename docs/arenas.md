# Arenas: floors that fall, dangers, ice and glue
> `g.floor({ r: 9, crumble: true })` is a floor of pieces that warn, shake, fall and come back; `g.hazard('sweeper')` turns an arm over it. Computer players know both.

```ts
import { game } from 'geco'
game({
  title: 'Shaky Ground', look: 'candy', controls: ['dash', 'jump'], players: { max: 4, bots: true, online: true },
  play(g) {
    g.sky({ time: 'afternoon' }); g.water({ level: -9 })
    g.floor({ r: 9, layers: 2, crumble: { after: 0.9 } })
    g.hazard('sweeper', { arms: 2, starts: 6 })
    g.match({ to: 3, seconds: 45, round(n, m) {
      m.place([[-4, -4], [4, 4], [4, -4], [-4, 4]], (p, at) => {
        if (p.bot) g.bot(p, 'brawler', { skill: 0.5 })
        return g.creature('pig', { pos: at, scale: 1.7, physics: 'ball', mass: 60, control: p, camera: false })
      })
      g.camera.follow(g.players.map((p) => p.entity!), 'group')
    } })
  },
})
```
Three arenas in one game: `examples/arena`. Rounds and points: docs match.

## Floors
```ts
const f = g.floor({ shape: 'slices', r: 8, style: 'ice', lean: 0.12, spin: 0.2, crumble: { every: 3, back: 8 } })
g.floor({ map: [' ### ', '#iii#', ' #g# '], cells: { i: { grip: 0.1 }, g: { grip: 2 } }, pieces: 2 })   // a letter for each square
f.drop((p) => p.ring > 3, { warn: 2 }); f.stamp(hero, 1.5); f.restore()                                  // by your own rules
if (!f.holds(chest, 1)) chest.pos.copy(f.refuge(chest))                                                  // will it be there in a second?
```
- **shape** `hexagons` `squares` `slices` `disc`, `r` or `size`, `pieces` metres across, `hole` for a ring. **style** `toy cake wood stone metal scifi grass ice glue`, `colors`, or `model: (m, p) => …`.
- **crumble** `true`: under every foot. `{ after }` seconds after the first step, `{ wear }` seconds of standing, `{ every }` by itself, from the edge inwards. `back` seconds until it returns.
- **layers** are storeys, `gap` metres apart; each lower one reaches further out. **lean** tips it towards the weight, **spin** turns it; both may change in play: `f.spin = 0.4`.
- Feet stand on one flat surface without seams. `f.pieces`, `f.count`, `f.at(place)`, `f.random()`; events `crumble`, `fall`, `back` with the piece.

## Dangers
| `g.hazard(…)` | What it does | Way out |
|---|---|---|
| `'sweeper'` | arms round a post; `high: 2.8` adds one for those who jump too early, `flips: 10` turns back | jump |
| `'laser'` | a beam wanders across from one side | jump |
| `'hammer'` | lands on somebody, cracks the floor, sends a ring along the ground | step aside, then jump |
| `'spinner'` | a top that whirls along a line | step aside |
| `'cannon'` | a ball straight across | step aside |
| `'fan'` | wind that carries people off | lean against it, leave the stream |

Options for all: `starts` seconds of play before the first, `every`, `warn`, `power` 0..1, `faster`, `rot` (which side), `by`, `hit: (who) => …`. `h.armed = false` stops it.
`g.shockwave(at, { r: 8, power: 0.6 })` is the hammer's ring by itself; without `power` it is only for the eye. Traps of courses (`spikes`, `saw`, … docs levels) need `at` and take health.

## Ice, mud and glue
`grip` works on every shape, platform, island and floor: 1 firm, 0.15 ice, 0.05 oil, 1.5 mud, 2 glue. `g.puddle('ice', { at: [2, 3], r: 2, seconds: 10 })` lies on top of anything: `ice oil water mud glue`. People, heroes and creatures slide or stick alike. `friction` is for things that lie about, `grip` for feet.
Floors that move, turn or run (`g.platform({ move, spin, belt })`) carry everybody.

## What happens by itself
| | Switch |
|---|---|
| Pieces shake, crack, glow and are heard for 1.6 seconds before they fall | `crumble: { warn: 1 }` |
| In a match everything waits for "Go!", rests after the last blow and begins each round whole | `f.crumbling = false`, `h.armed = false` |
| Dangers belong to the floor made last, and are 60 % quicker after a minute | `at`, `faster: 0` |
| A storey that everybody has left clears away, so that it hides nobody | `clears: false` |
| Dangers throw people and take no health | `damage: 10` |
| The hammer cracks the floor and sends its ring | `breaks: false`, `wave: false` |

## Computer players
`g.bot(p, 'brawler', { skill: 0.5 })` keeps off what goes and what is about to be struck, jumps over what sweeps, picks things up, comes from the inside, pushes outwards and takes turns with the others. With little skill it notices late, misjudges and forgets the edge. For rules of your own:
```ts
g.bot(g.players[1], 'brawler', { safe: (x, z, soon) => z < tide - soon, avoid: (x, z) => lava(x, z), sweep: (x, z) => secondsUntil(x, z), collect: (thing) => thing.is('star') ? 3 : 1 })
```
`strike: 'belly'` names a blow of your own, `charge` how long it winds up. A danger of your own for all of them: `footingOf(g).perils.push({ alive: true, hot: (x, y, z, r, soon) => … })`.

## Pitfalls
- Build floor and dangers once, outside `round`: they begin anew by themselves. For another arena `remove()` the old ones first.
- A piece should hold one or two people: `pieces` about three times as wide as they are.
