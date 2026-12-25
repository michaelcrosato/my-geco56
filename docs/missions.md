# Missions, the way there, lessons
> `await g.mission('Night delivery', async (m) => { … })` is plain code that waits. `g.guide(van)` shows where to go, `g.lessons([…])` teaches how.

```ts
import { game } from 'geco'
game({
  title: 'The Hens', look: 'storybook', controls: ['jump', 'sprint', 'interact'],
  play(g) {
    g.world({ biome: 'meadow' }); g.character('ranger_f', { control: true, hp: 100 }); const ann = g.character('villager_f_1', { pos: [3, 9], name: 'Ann' })
    g.lessons([{ say: 'Hold [sprint] to run', seconds: 1 }], { once: 'first steps' })
    g.hud.goal('See what *Ann* wants', { at: ann })                                  // stands whenever no mission is on
    g.use(ann, { label: 'Talk', when: () => !g.missions.now, run: async () => {
      await g.say(ann, 'The hens are out!')
      const done = await g.mission('The hens', async (m) => {
        const hens = m.own([[18, 20], [-20, 16], [4, -25]].map(([x, z]) => g.creature('chick', { pos: [x, z] }))); let n = 0
        m.limit(60, 'The fox was faster.')
        for (const hen of hens) { m.goal('Catch the *hens*', { at: hen, value: () => `${n} / 3` }); await m.near(hen, 1.8); hen.remove(); n++ }
        m.goal('Back to *Ann*', { at: ann }); await m.near(ann); m.pay(50)
      })
      if (done) await g.say(ann, 'All of them! Thank you.')
    } })
  },
})
```
Three errands in one place, one at the wheel: `examples/errands`.

## What a script can do
| | |
|---|---|
| `m.goal('Get into the *van*', { at: van })` | says what to do and leads there. `{ of: 'crate' }` marks and counts what is left. `{ at: null }`: to find it is the game |
| `await m.near(pier, 6)` | somebody who plays is so near, on foot or at the wheel. Gives back who |
| `await m.use(bell, 'Ring')` | offers the button until somebody has used it |
| `await m.until(() => van.rider, 20)` | something is true. After 20 seconds it goes on with `false` |
| `await m.wait(2)` `await m.wait(g.say(ann, 'Here!'))` | seconds, or whatever else can be awaited |
| `void m.say(ann, 'Hurry!')` | a line in passing |
| `m.limit(90, 'Too late.')` `m.left` | a clock |
| `m.fail(() => van.hp <= 0, 'The van is wrecked.')` | from now on. At once: `m.fail('Seen!')` |
| `m.own(g.prop('crate'))` | gone when it ends. `m.own(() => gate.open())` runs then |
| `m.pay(200)` | adds to `g.save.money` or `g.state.money` |

**The end of the script is success.** `return false` or `m.quit()` leaves it; `m.tries` counts. Whatever listens, repeats, waits or is shown since it began ends with it. What it has built stays, unless `m.own` has it. What is to go on for good begins after it: `if (await g.mission(…)) millTurns()`.

**Whoever fails is asked once.** Then all that the try has made is gone, everybody stands at its start with what they had, cars and loose things as well, and the script begins from the top, in the same world. So make in the script what can get lost. A long job is several missions in a row, each a start of its own.

**Side by side**: `const run = g.mission(…)` goes on beside others. One is shown; `run.follow()` or the pause menu changes that. `g.missions.won('The hens')` counts, also on other days.

## The way there
`g.guide(target, { route: true })` is what a goal does by itself. The target is a thing, a place, a tag for the nearest one, a list, or a function that says so at any time: `g.guide(() => crates.find((c) => !c.data.home))`. It follows what moves and goes with whoever dies. A new one takes the place of the old, `g.guide(null)` ends it, `{ player }` leads one alone. `G.there()`, `G.far()`, `G.way()` tell more.

Roads are known: paths of `g.world`, streets of `g.city`, a `g.track`. Your own: `g.roads.add([[0, 0], [60, 0], [60, 40]], 8)`. `g.roads.route(car, shop, { wide: 3 })` is the way as a list of places.

## Lessons
```ts
await g.lessons([
  { say: 'Press [jump] twice', times: 2 }, { say: 'Hold [sprint] to run', seconds: 1 },
  { say: 'Come up here', at: tower }, { say: 'Jump the gap', until: () => hero.pos.z > 12 },
], { once: 'first steps' })
```
Each stays until it is done and comes back when somebody is slow; in a divided picture everybody learns alone. One line at its moment: `g.hud.hint('Hold [block]', { done: 'block', when: () => boss.alive, once: 'block' })`.

## What happens by itself
| | Switch |
|---|---|
| Its name at the start, "Done" at the end | `title: false` |
| It asks whether to try again | `retry: false` |
| It fails when everybody who plays is dead | `death: false` |
| A column of light, a sign that waits at the edge, the map | `beam: false`; `g.hud.marker` is a sign alone |
| Arrows along the road for whoever drives | `route: false`; `true` also on foot |
| In clips and challenges nothing is named or asked | |

## The computer plays it
`await t.mission('The hens')` in a test goes where the goals lead, drives, fights, takes and uses, with the player's own buttons: true if it was done at the first try. What it cannot know a goal says: `{ at: bell, play: async (g, bot) => { await bot.press('ring') } }`.
`check` tells when a goal has shown nobody where to go, and when its sign lay behind the player.

## Pitfalls
- `await` every wait, or the script runs to its end at once.
- Wait with `m`, not with `g.wait` or `g.until`: those go on when the mission is over.
- Leave `g.lose()` out while one is on: `if (!g.missions.now) g.lose()`.
