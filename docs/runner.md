# Endless runners, descents, rafts, corridors
> `g.runner(hero, { style: 'forest' })` is a whole game: he runs by himself along a way that builds itself ahead; one steps aside, jumps and slides. The same on skis, a raft, through the air.

## What happens by itself, and its switch

| | |
|---|---|
| Pieces follow each other, ever faster and denser | `speed: [9, 20]` m/s; `pieces`, `patterns`; `without: ['gap']`; `seed: 7` the same way each time |
| Always fair: a search gets through each piece from every lane. What nobody could pass goes, and you are told | |
| A place: ground, things, sky, sounds, music | `style`; `{ like: 'forest', road: 'planks', beside: false, sky: { time: 'night' }, things: { low: 'pumpkin', finish: gate }, palette: { main: '#3f7fcf' } }`; `road: model` is laid one behind the other: rails, ropes |
| Three lanes; on `snow` and `river` he steers to any place; in `space` he flies over three rows | `lanes: 5`, `free: 9` metres, `flies: true` |
| For ever; then metres and the best | `long: 800` a level with a finish; `end(run) { … }` your own end |
| Swipes, keys, stick, buttons; a little early counts | |
| A stumble brings the chaser near, a second soon after ends it | `chaser: 'bear'`, `{ model, tall, gap }`; `hearts: 3` instead |
| Coins show the way; gifts: `magnet shield boots double wings` | `coins: model`, `coins: false`; `gifts: { feather: { seconds: 6, take(who) { … } } }` |
| Three goals at a time raise the multiplier | `goals: false`, or your own |
| Goes on once, for 100 coins | `again: false` |
| Seen from behind, first his face | `camera: 'side'`, `'top'`, `{ distance: 7, fov: 65 }`; `opening: false` |
| Skis on snow, a raft on the river | `ride: 'board'`, `'tray'`, `'skates'`, a model, `false` |
| Several people share one picture | `split: true` |
| The best run: a ghost where `seed` is fixed, else a golden line | `ghost: false` |

**Styles**: `city rooftops temple river space snow`, and all landscapes of `g.world`: `meadow canyon jungle beach volcano alien` …. `corners: true` adds quarter turns (city, rooftops, temple).

## Pieces of your own
```ts
import { game } from 'geco'

game({
  title: 'Windfall', look: 'storybook', controls: ['jump', 'slide'], assets: ['folk'],
  play(g) {
    const hero = g.creature('fox', { control: true, tall: 1.5 }), apple = g.model((m) => { m.paint('#d8432f', 'gloss'); m.ball(0.26); m.paint('wood'); m.cylinder(0.02, 0.16).at(0, 0.3) })
    const run = g.runner(hero, {
      style: 'autumn', coins: apple, chaser: 'pig', patterns: 0.5,   // half is ours, half the kit's own
      pieces: {
        market(p) {
          p.low(20, 'left'); p.high(34, 'middle'); p.wall(48, ['left', 'right']); p.coins(12, 'right', { over: 20 })
          p.beside('market_stall', { every: 9 })
        },
        geese: { long: 60, from: 300, build(p) { for (const at of [15, 30, 45]) p.low(at, p.but(p.lane()), { model: { kind: 'duck' } }) } },
      },
    })
    hero.on('stumble', () => g.hud.toast(`${Math.round(run.metres)} m, and an apple less`))
  },
})
```

A function or `{ long, from, to, weight, once, build(p) }`. Metres from its beginning **at the first speed**; later things lie further apart, the rhythm stays. Lanes: `'left'` `'middle'` `'right'` `'all'`, a number (0 is the middle), a list; without lanes metres to the right.

| | |
|---|---|
| `p.low(20, 'left')` jump · `p.high(34)` slide under · `p.wall(48, ['left', 'right'])` go round | `{ model, h, long }` |
| `p.gap(20, 4)` · `p.gap(20, 26, p.but('left'))` planks lie on the left | 4 m is a jump |
| `p.deck(10, 0, { long: 14, ramp: true })` runs on top · `p.ramp(8)` throws him up | |
| `p.rail(18, 0, { long: 26 })` grinds over a long gap · `p.side(18, 'left', { long: 24 })` a wall to run along | |
| `p.mover(40, 'left')` comes towards him · `p.roller(30)` crosses, to be jumped | `speed: 0.6` |
| `p.coins(12)` along the way through · `p.coins(12, 'right', { over: 20 })` · `p.gift(30, 0, 'magnet')` | |
| `p.target(20, 'left')` wants to be hit by what `g.shoot` throws | `points` |
| `p.put('statue', 12, 5)` · `p.put((at) => g.character('monk', at), 12, -6)` only to be seen | |
| `p.when(20, (who) => g.hud.toast('Geese!'))` as he gets there | |
| `p.beside(model, { every: 7, away: 2 })` · `p.corner('left')` | |

Dice: `p.pick(list)` `p.chance(0.5)` `p.range(2, 5)` `p.lane()` `p.but('left')` `p.harder(1, 3)`.

## While it runs
`run.metres coins score time over`, `run.of(hero).stumbles`; `run.stop()` takes it all away. Events of the hero: `coin` (`n, { lane, metres }`) `gift` `jump` `duck` `lane` `grind` `wallrun` `praise` (`'close'`) `stumble` `saved` `out` (`'front' 'fell' 'caught'`) `goal` `finish` `over`.

- **Anybody runs**: people, creatures, a kart, a model that you move yourself (`g.actor`).
- **A whole game**, whose tune is played by running: `examples/fourforty`.
- **The computer**: `g.bot(p, 'runner', { skill: 0.7 })`; also on the title and in `play --auto`.
- **Several**: `g.runner(g.players.map((p) => g.creature('fox', { control: p })))`, also online.
- **Challenges**: `{ id: 'far', verb: 'survive', kind: 'most', seconds: 60, goal: 'Run as far as you can', score: (g) => g.state.run.metres }`.

## Pitfalls
- The way brings its ground: no `g.world`, no `g.plane`.
- "nobody could get through the piece": it names the thing and its metre. Give that more room.
