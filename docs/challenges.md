# Challenges: little games of ten seconds to ten minutes
> One entry in a table each: what to do, how long, what counts. By itself come *Challenges* on the title, a large word before the start, a fuse that burns down, how far one got, and records. 52in1 plays them in its rounds.

```ts
import { game } from 'geco'

game({
  title: 'Windmill Hill', look: 'storybook', controls: ['jump', 'sprint', 'interact'],
  challenges: [
    { id: 'three-coins', verb: 'collect', seconds: 10, goal: 'Take three coins', of: 'coin', target: 3, label: 'coins' },
    { id: 'to-the-mill', verb: 'reach', seconds: 8, goal: 'Run to the mill before the bell', to: 'mill', at: [0, -14], tip: '[sprint] all the way' },
    { id: 'dodge-the-logs', verb: 'dodge', kind: 'hold', seconds: 12, goal: 'Let no log touch you', at: [20, 0], params: { logs: true }, lost: (g) => g.player.entity!.hp < 100 },
    { id: 'harvest', verb: 'collect', kind: 'most', seconds: 60, target: 6, goal: 'As many coins as you can', of: 'coin', label: 'coins' },
  ],
  async play(g, { logs }) {
    g.sky({ time: 'morning' }); g.plane({ size: [90, 0, 90], mat: 'grass_lawn' }); g.cylinder({ pos: [0, 0, 16], r: 2, h: 7, mat: 'plaster_white', tag: 'mill' })
    const hero = g.character('ranger_f', { pos: [0, -4], control: true, hp: 100 }); hero.on('death', () => g.lose())
    for (let i = 0; i < 12; i++) g.pickup({ shape: 'coin', pos: [g.range(-9, 9), 1, g.range(-2, 12)], tag: 'coin', get: () => g.sfx('coin') })
    if (logs) g.every(0.7, () => { const z = hero.pos.z + g.range(-2, 2), log = g.ball({ pos: [32, 1, z], r: 0.7, mat: 'bark_oak', body: 'dynamic', life: 4 }); log.vel.x = -14; log.on('touch', (e) => { if (e === hero) hero.hurt(20) }) })
    if (!g.challenge) await g.say('Old Tom', 'The mill has not turned in years.')
  },
})
```

## One entry
| | |
|---|---|
| `id` | small letters, digits, hyphens, 24 at most |
| `verb` | aim balance block build catch climb collect defeat defend destroy dodge drift escape find fly hide hit jump land park race reach score shoot sneak solve steer stop survive throw |
| `goal` `tip` | what clears it, in 60 letters; how, with buttons: `'Hold [drift] into the bend'` |
| `seconds` | 3 to 15: a *moment*. Up to 150, 300, 600: short, medium, long; `size: 'medium'` alone takes the most |
| `kind` | `'reach'` (default) ends when it is done. `'hold'`: still going when time is up. `'most'`: no finish line, `target` is what a good first try makes |
| `score` `target` `label` | what counts, from 0: `(g) => g.state.corners`, 3, `'corners'`; shown as `2 / 3` |
| `of` | instead of score: things with this tag that are taken, broken or beaten; those left get a sign |
| `to` | instead of score: a tag or a place to get to; counts the way in percent |
| `lost` | `(g) => gate.hp <= 0` |
| `at` `yaw` `scene` `params` | where the player begins; the scene and what it gets: a level or mode of the menu, options, your own values |
| `start` | `(g) => { … }` puts things in place, once the scene stands |
| `players` `bots` | people who may play it together, for one score; computer players beside them. Default: one person alone |
| `save` `icon` `image` | what `g.save` holds in it; its card |

Without `score`, `of` or `to`, `g.win()` in the scene reaches it and `g.lose()` misses it, also those of races, matches, sieges and battles. Where something counts, both only end it.

## By itself
- **It starts at once.** A film, a talk or a countdown at the beginning has passed before anybody sees it, and the world stands while one reads. Goals and hints stay away. Better: `if (!g.challenge) await intro()`.
- **The same for everybody**: luck comes from the id, options have their first value, `g.save` is as for somebody new. Only the record is kept.
- **Death** ends it when nobody is back within 2½ seconds, in a `hold` without `lost` at once.
- `g.restart()` and `g.go('title')` in your rules count as lost. `g.go('cave')` goes on there, on the same clock.

`g.challenge` is the one being played: `id time left score target`, `state` (`'ready'`, `'run'`, `'over'`), then `cleared`. `g.on('challenge', (r) => …)` hears the end. From your code: `g.challenges.open()`, `.start('three-coins')`, `.best('three-coins')?.cleared`.

## Good ones
- A moment is **one** thing, seen at a glance, and begins where it happens: `at` two steps before the bridge, the kart already rolling.
- Most make it on the first try, not nearly all.
- To hold out needs a threat from the first second.

## Trying them
```
./geco check my-game                          who has made each in time, which is met by doing nothing
./geco play my-game --auto --each challenges  how far the computer gets
```
```ts
import { test } from 'geco/test'
test('the mill can be reached in time', async (t, g) => {
  await t.start('challenge', 'to-the-mill'); await t.goTo('mill', { near: 3 }); await t.until(() => g.over, 9); t.expect(g.challenge!.cleared)
})
```

## Mind
- Set what counts to 0 when the scene begins: `g.state.corners = 0`. The furthest counts.
- `of` without `target`: all that are there at the start.
- Other words: `menu: { words: { do_drift: 'Driften!', cleared: 'Geschafft!' } }`.
