# Endless runners, descents, rafts, corridors
> `g.runner(hero, { style: 'forest' })` is a whole game: he runs by himself along a way that builds itself ahead; swipes, keys or stick make him step aside, jump and slide. The same on skis, a raft, through the air.

## What happens by itself, and its switch

| | |
|---|---|
| Pieces, ever faster and denser | `speed: [9, 20]` m/s; `pieces`, `patterns`; `without: ['gap']`; `seed: 7` the same way each time |
| Always fair: a search gets through each piece from every lane. What nobody could pass goes, and you are told | |
| A place: ground, things, sky, sounds, music | `style: { like: 'forest', road: 'planks', beside: ['land', teapot], sky: { time: 'night' }, things: { low: 'pumpkin', finish: gate }, palette: { main: '#3f7fcf' } }`: a model for any name, `false` for nothing |
| Three lanes; on `snow` and `river` he steers anywhere; in `space` he flies over three rows | `lanes: 5`, `free: 9` metres, `flies: true` |
| For ever; goes on once, for 100 coins | `long: 800` a level with a finish; `again: false`; `end(run) { … }` |
| A stumble brings the chaser near, a second soon after ends it | `chaser: 'bear'`, `{ model, tall, gap }`; `hearts: 3` instead |
| Coins show the way; gifts: `magnet shield boots double wings` | `coins: model`, `false`; `gifts: { hat: { seconds: 6, take: (who) => who.wear('crown') } }` |
| Metres, coins and close calls are points; three goals multiply them | `goals: false`, or your own |
| Seen from behind, first his face | `camera: 'side'`, `'top'`, `{ distance: 7, fov: 65 }`; `opening: false` |
| Skis on snow, a raft on the river | `ride: 'board'` `'tray'` `'skates'`, a model, `false` |
| Several share one picture, each with his own coins | `split: true` |
| The best run: a ghost where `seed` is fixed, else a golden line | `ghost: false` |

**Styles**: `city rooftops temple river space snow`, and all landscapes of `g.world`: `meadow canyon beach graveyard moon` … `corners: true` adds quarter turns (city, rooftops, temple). The way brings its ground: no `g.world`, no `g.plane`.

## Pieces of your own
```ts
import { game } from 'geco'

game({
  title: 'Windfall', look: 'storybook', controls: ['jump', 'slide'], assets: ['folk'],
  play(g) {
    const hero = g.creature('fox', { control: true, tall: 1.5 }), apple = g.model((m) => { m.paint('#d8432f', 'gloss'); m.ball(0.26) })
    g.runner(hero, {
      style: 'autumn', coins: apple, chaser: 'pig', patterns: 0.5,   // half is ours, half the kit's own
      pieces: {
        market(p) { p.low(20, 'left'); p.high(34, 'middle'); p.wall(48, ['left', 'right']); p.coins(12, 'right', { over: 20 }); p.beside('market_stall', { every: 9 }) },
        geese: { at: 300, build(p) { for (const at of [15, 30, 45]) p.low(at, p.but(p.lane()), { model: { kind: 'duck' } }) } },
      },
    })
    hero.on('stumble', () => g.hud.toast('An apple less'))
  },
})
```

A function or `{ long, from, to, weight, once, build(p) }`; `at: 300` begins exactly there, once, 26 at the earliest. Metres count from its beginning **at the first speed**; later they stretch, the rhythm stays. Lanes: `'left'` `'middle'` `'right'` `'all'`, a number (0 is the middle), a list; without lanes metres to the right.

```ts
const all = (p: RunnerPiece) => {
  p.low(20, 'left'); p.high(34); p.wall(48, ['left', 'right'])        // jump, slide under, go round
  p.gap(20, 4); p.gap(20, 26, p.but('left'))                          // a jump; planks on the left
  p.deck(10, 0, { long: 14, ramp: true }); p.ramp(8)                  // runs on top; is thrown up
  p.rail(18, 0, { long: 26 }); p.side(18, 'left', { long: 24 })       // grinds; runs along a wall
  p.mover(40, 'left', { speed: 0.6 }); p.roller(30)                   // comes; crosses, to be jumped
  p.coins(12); p.gift(30, 0, 'magnet'); p.target(20, 'left')          // along the way through; for g.shoot
  p.put('low_statue_horse', 12, 5); p.put((at) => g.character('monk', at), 12, -6)     // only seen
  p.when(20, (who) => g.hud.toast('Geese!')); p.corner('left')
}
```
The river has only `wall` and `mover`, the air also `low` and `high`. Dice: `p.pick(list)` `p.chance(0.5)` `p.lane()` `p.harder(1, 3)`.

**Your own models**, `{ model }` or `things`, keep their size; only what is too wide shrinks. A lane is 2.1 m: draw 2 m wide. The front (+Z) looks at whoever comes.
- `low` `roller`: up to 0.9 m high. What is round rolls.
- `high`: a gate, open up to 1 m; or a strip, which is hung there.
- `wall` `mover`: 2 to 2.6 m high; below 1.5 m one can jump it.
- `deck` `rail` `side`: any length, laid in a row; a side 2.4 to 6 m high.

## While it runs
`run.metres coins score time over`; `run.stop()` takes all away. Your own rules, `run.of(hero)`: `.give('wings')`, `.chase(4)` calls the chaser near, `.safe = 8` seconds through everything, `.coins`, `.hearts`. Events of the hero: `coin` (`n, { lane, metres }`) `gift jump duck lane row grind wallrun praise` (`'close'`) `stumble saved out` (`'front' 'fell' 'caught'`) `goal finish over`.

- **Anybody** runs, flies or swims: people, creatures, a kart, what you move yourself (`g.actor`, as in `examples/fourforty`).
- **The computer**: `g.bot(p, 'runner', { skill: 0.7 })`.
- **Several**, also online: `g.runner(g.players.map((p) => g.creature('fox', { control: p })))`.
- **Challenges**: `{ id: 'far', verb: 'survive', kind: 'most', seconds: 60, target: 400, label: 'm', goal: 'Run far', score: (g) => g.state.run.metres }`, after `g.state.run = g.runner(…)`.
