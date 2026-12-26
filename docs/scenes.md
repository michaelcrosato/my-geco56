# Scenes: how they begin, change, pause and end
> `play(g, params)` builds a round, `g.go('cave', { depth: 2 })` goes to another scene. Whatever a scene has made goes with it.

```ts
import { game } from 'geco'
game({
  title: 'Hollow Hill', controls: ['jump', 'interact'], save: { deepest: 0 },
  play(g) {
    g.sky({ time: 'golden' }); g.plane({ size: 60, mat: 'grass_lawn' }); g.session.lamps ??= 3
    const hero = g.character('ranger_f', { control: true, hp: 100 })
    g.use(g.box({ pos: [0, 1, 6], size: [2, 2, 0.3], mat: 'brown' }), { label: 'Go down', run: () => g.go('cave', { depth: 1, hp: hero.hp }, { card: { title: 'Under the hill' } }) })
  },
  scenes: {
    cave(g, { depth = 1, hp = 100 }) {
      const l = g.level(['#######', '#S...E#', '#######'], { style: 'cave' }), hero = g.character('ranger_f', { pos: l.find('S')[0], control: true, hp })
      g.save.deepest = Math.max(g.save.deepest, depth); const wake = () => { g.state.awake = true }
      addEventListener('focus', wake); g.onEnd(() => removeEventListener('focus', wake))      // what the engine does not know of, you end yourself
      return { update(dt) { if (hero.dist(l.find('E')[0]) < 1) depth > 2 ? g.win() : g.go('cave', { depth: depth + 1, hp: hero.hp }) } }
    },
  },
})
```

## What stays
| | until |
|---|---|
| things, timers, tweens, `g.on`, `g.update`, `g.frame`, the display, HTML in `g.ui.el` and `g.root`, `g.state`, `g.speed`, `g.over` | the scene ends |
| `await g.wait(…)`, `await g.say(…)` | the same: code behind it never runs once the scene has gone |
| `g.session` | the page is closed |
| `g.save`, and what players set (`g.settings`) | for good |
| variables outside `play` | the page is closed: a second round finds them as the first left them, so keep nothing there that a round changes |
| listeners of the page, workers, sockets of your own | you end them in `g.onEnd` |

## In order
1. `g.go(name, params, { fade: 0.35, card })`: the old scene plays on while the picture fades. Asked twice, the last one counts.
2. `g.onEnd` functions run, then everything of the old scene is taken away at once.
3. `g.sceneName`, `g.sceneParams` are set, `g.time` is 0, dice begin anew: from `params.seed`, else from `seed` in `game()`, else by chance.
4. Your function builds. Give back `{ update, frame, end }`, or a function for every step, or nothing. A scene that takes long is a generator or async: docs page.
5. The first picture is drawn behind the curtain, then steps begin.

`g.restart()` begins the same scene with the same params, as *Try again* and *Play again* do. `g.win()` and `g.lose()` set `g.over` and show the panel; the scene plays on behind it until the player goes on. To go on without a panel, call `g.go`.

## Behind the title
The scene `play` runs behind the title as a view: `g.demo` is true, computer players play, nobody steers. Its `g.save` and `g.session` are copies, `g.go` leads nowhere, only menus are heard. Leave out what only a player needs: `if (!g.demo) lesson()`. Something else there: `menu: { backdrop: (g) => { … } }`. A title all of your own: `scenes: { title(g) { … } }`, with `menu: false` the pause menu too (docs html).

## Pause
- `g.pause()` opens the pause menu, `g.paused = true` stops time without one. While paused no step runs: timers, physics, brains, `g.update` and music of the round wait. `g.frame` goes on with the picture, so move nothing there that rules read.
- `g.on('pause', (player) => …)` and `'unpause'` hear of it. Online nobody can stop the others.
- `g.slowmo(0.3, 1)`, `g.hitstop(0.08)` and `g.speed = 0.5` change how fast steps come; each is still 1/60 s.

## For tools and tests
`await t.start('cave', { depth: 3 })` begins a scene with params; `./geco play my-game '…' --scene cave --params '{"depth":3}'` and `./geco shot` do so too. `./geco check --scene cave` looks at another one than `play`.
