# Heroes: your own model, platform moves, ladders, runs against the clock
> Whatever has `control: true` is played with the game's controls and followed by the camera. `skills: true` gives it every move of a platformer.

```ts
const hero = g.model((m) => {
  m.paint('#e0483e', 'cloth'); m.ball(0.35).at(0, 0.6, 0)
  for (const [n, s] of [['l', 1], ['r', -1]] as const) m.part('leg_' + n, [s * 0.14, 0.3, 0], () => m.box(0.16, 0.3, 0.2).at(s * 0.14, 0.15, 0))
}).put({ pos: [0, 0], control: true, camera: 'side', jump: 2.2, jumps: 2, skills: ['wall', 'ledge', 'glide'] })
```
`g.model().put`, `g.prop`, `g.box` … and `g.add` take `control` and the numbers of a character (`speed walk sprint jump jumps turn radius step hp`); then `pos` is where it stands. `control: false` gives legs that your code steers: `e.move(dir)`, `e.jump()`.
It squashes, stretches, leans, bobs and flips by itself (`hero.lively = 0` stops that, `hero.bump(-4)` squashes). Parts whose names contain `leg arm wing wheel head eye tail scarf ear antenna` move by themselves; what you set in `g.frame` wins. Go by `hero.doing`: stand walk run crouch jump fall swim dash wall hang pull climb rope rail zip hook swing glide pound slide dead.

## Moves of platform games
The same for characters, creatures and own models. Always there: a jump pressed a little early or late still counts, holding it goes higher, toes find an edge just missed, a beam keeps whoever steers roughly along it. List `dash` and `crouch` in `controls` for those moves.

| `skills` | |
|---|---|
| `wall` | slides down walls, jumps off them |
| `ledge` | hangs on edges, goes along them, pulls itself up |
| `glide` | jump again in the air and hold |
| `pound` | crouch in the air; what it lands on hears `pounded` |
| `slide` | crouch while running: under low things, or jump for a long leap |
| `stomp` | treads on enemies, not on those tagged `spiky` |
| `vault` | jump or sprint at low things: over them with a hand on top; a hop down from high edges |
| `wallrun` | along a wall he jumps beside, two steps up one he jumps at |
| `climb` | up poles, and up whatever has `climb: true`: ivy, nets, rock |
| `swing` | hand over hand under bars, round a high bar |

At a sprint one thing leads to another: a slide just as a dash ends, a leap out of the slide, a roll as he lands. In time and never the same twice it keeps his speed.
People (`g.character`) in third person do more: round corners, over the edge backwards with crouch, off a ladder by sliding. Hands and feet hold on, also to what moves.

`skills: true` is all. Learn one later: `hero.skills.glide = true`; numbers limit or arm it: `glide: 1.4` seconds, `pound: 30` damage. `dashes: 2` in the air. Events carry the names: `on('wall')`, `on('glide')`, `on('dash')`, `on('stomp', (foe) => …)`, `on('jump', (how) => …)` with ground air wall ladder rope rail slide stomp hook.
**Side-scrollers**: `camera: 'side'` keeps the hero on a line along x (`plane: false` gives depth). `camera: { mode: 'side', tall: 9 }` shows 9 m from top to bottom; the default suits the hero's size, and phones get closer by themselves. Dashes go eight ways, down and jump drops through thin platforms.
**Jumps reach**: with `speed` 7, `jump` 2.2 a gap of 5 m, a ledge 3.2 m up with `ledge`; two walls 3 m apart can be climbed for ever.

**Whoever is played in third person is heard and seen to enjoy it**: short sounds of effort that climb with a chain, wind in deep falls and under the cloth, a ring on the ground where a long flight ends. A man's or a woman's voice comes with the model, deeper for giants; `voice: 'woman'`, `voice: { pitch: 1.2 }` change it, `voice: { efforts: false }` leaves only his speech, `voice: false` nothing. A leap just as he lands sparks and rings, and so does one thing that leads to another: `on('perfect', (n) => …)` hears how many in a row.

**What characters do by themselves** near the camera; no rule knows of it. Off with one word: `habits: false`, or `habits: ['trail', 'look']`, `habits: { idle: false }`, while playing `hero.habits.idle = false`: `trail` a hand along walls, fences and crates, heard on them · `palms` on a wall they run into · `reach` for an edge · `beam` arms out · `teeter` at a brink · `flail` in a long fall · `ready` for the ground · `look` where they will land, at people, things and noises · `nod` under low beams · `shoulder` past people · `hill` leaning · `breath` · `mood` see below · `traces` on whoever is played: wet clothes that dry, dirty boots, footprints · `idle` something to do when left alone, by mood, health and weather, until they sit down and nod off.

**A mood shows**: `hero.feel('sad', 0)` hangs a hero's head and shoulders, `'joy'` puts a spring in the step, until `hero.feel('calm', 0)`.

**To use them on** (more in docs: levels): `g.ladder({ at, h })` · `g.rope({ at: [x, y, z], h })` swings · `g.pole({ at, h })` · `g.bars([x, y, z], [x, y, z])` · `g.bar({ at: [x, y, z] })` · `climb: true` on a body · `g.rail(points)` to grind, `{ hang: true }` a zip line · `g.updraft({ at, h })` lifts gliders · `g.platform({ through: true })`, `{ belt: 3 }`, `{ move }`, `{ falls: true }` · `g.spring` · `g.hook(hero)` flies to posts and swings on rings (docs: rest) · `g.carry(crate, { damage: 20 })` lifts and throws loose things with interact, crouch sets them down. Loose crates (`body: 'dynamic'`, 9 to 900 kg) need no word: lean on one to push it, hold interact to pull it. What `g.use` offers people do with their hands, as its label says: 'Pull the lever', 'Sit', 'Chop' …; `how: 'lever'` names it and moves its part `arm`. `await hero.do('sit', bench)`, `'wave'`, `'chop'` …: any move by its name.

## Against the clock
```ts
const run = g.run(hero, { name: 'meadow' })      // clock on the screen; starts with the first step; shows the best run as a ghost
run.split('Bridge')                              // at a checkpoint: how far ahead or behind
const { time, record, before } = run.finish()    // the best is kept in the save, with its ghost
```

## Pitfalls
- A small hero needs smaller steps: gaps and ledges count in metres, not in hero sizes.
- `pos` of a hero is its feet, also for `g.box`.
- Ladders stand a little behind the line of a side-scroller: z -0.5, and end level with the floor above.
