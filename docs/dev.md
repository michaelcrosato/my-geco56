# Numbers to turn, and tools to try a game with
> Write the numbers of your game into `tune({ … })` from the start: each is a slider beside the running game, and `./geco play --tune` can set it. F2 opens the same page in every game, with tools to cheat, to jump ahead and to look behind the picture.

```ts
import { game, tune } from 'geco'
export const T = tune({
  run: 5.2, jump: [9, 4, 16],                  // a slider; with its least and most
  gravity: [27, 10, 50, 1, 'World'],           // and its step, and the heading it stands under
  fog: true, weather: ['Clear', 'Rain'],       // a switch; one of several words, the first counts
  crates: { many: 6, size: [1.2, 0.5, 2] },    // a group: T.crates.size
})
game({ title: 'Crate Runner', controls: ['jump'], dev: { 'Drop a crate': (g) => { g.box({ pos: [0, 9, 4], body: 'dynamic', mat: 'tan' }) } }, play(g) {
  g.sky({ weather: T.weather === 'Rain' ? 'rain' : 'clear' }); g.plane({ size: 60, mat: 'olive' })
  for (let i = 0; i < T.crates.many; i++) g.box({ pos: [i * 3 - 8, 1, 8], size: T.crates.size, mat: 'tan' })
  const hero = g.box({ pos: [0, 1], size: [0.8, 1.8, 0.8], mat: 'red' }); g.player.entity = hero; g.camera.follow(hero, 'third'); let up = 0
  g.update((dt) => {
    if (g.input.pressed('jump') && hero.pos.y <= 1) up = T.jump
    up -= T.gravity * dt; hero.pos.y = Math.max(1, hero.pos.y + up * dt); hero.pos.addScaledVector(g.input.dir, T.run * dt)
  })
} })
```

## tune()
- **Read `T.run` where it is used, every time.** Then a slider works at once. What only `play` reads is seen after *Begin this scene again*; the page says so under the number. `const { run } = T` at the top of a file hears of nothing, and `check` tells.
- Left out, least, most and step are guessed: a quarter to three times the value, shares below 1 end at 1, counts go in whole steps.
- Any file may have its own table. A name stands once in the game; `T.run = 7` is refused, sliders and `g.dev.set` do that.
- What was turned stays on this machine until *Put all of them back*, or until the source has another number. *Copy what was changed* gives lines for the source: `run: 6.4,  // was 5.2`.

## In the tools
```
./geco play my-game --tune run=7,crates.many=2 't.move(0, 1); await t.wait(3); await t.shot("fast")'
./geco play my-game --auto --each tune.crates.many=4,8,12 --seeds 1-3     which one is right?
./geco shot my-game --each tune.jump                                      least, as it is, most
```
`--tune` works with `check`, `tour`, `shot` and `test` too; a test of its own says `test('…', fn, { tune: { run: 7 } })`. `./geco brief` lists all numbers.

## The page
Escape shows a button for it where there is a `tune` or `dev`; F2 opens it in every game, and `?dev` in the address brings the button too. `dev: false` leaves no way in.

| | |
|---|---|
| your own | `dev: { 'Skip this fight': (g) => … }`, or rows as in `menus`: `{ Rain: { toggle: false, set: (on, g) => … } }` |
| Let the game go on | play beside the page: W A S D or sticks play, arrows or the direction pad turn numbers |
| Speed, One step | a tenth to four times as fast; one sixtieth of a second at a time |
| No damage, One hit wins | for everybody who plays at this machine; `g.lose()` does nothing either |
| The computer plays | walks, fights and uses things as in `play --auto` |
| Go to, Win now, Lose now | every mode, level and scene, also locked ones |
| Same dice every time | each new round plays out with the seed of this one |
| Fly with the camera | W A S D and the mouse, two sticks, or two thumbs |
| Hide the display, Shapes of physics | still things blue, moving ones orange, sensors green |
| What a picture costs | a strip at the top: pictures a second, the slowest, script and card time, draw calls, triangles, memory, the way from a button to the picture |

By code, for scripts and tests: `g.dev.god`, `onehit`, `auto`, `speed`, `seed`, `camera`, `bare`, `shapes` and `meter` can be set; `g.dev.set('run', 7)`, `g.dev.reset()`, `g.dev.numbers`, `g.dev.text`, `await g.dev.step(10)`, `g.dev.end(true)`, `g.dev.open()`. `g.on('tune', (name, value) => …)` hears of every change: build again there what was made from a number.

## What counts
A round with a turned number, or a tool that makes it easier, keeps no star, no time and no win; the end panel says so. For lists of your own: `if (!g.dev.touched) g.save.best = …`.

Challenges and sessions always use the numbers of the source, and the page is not there. Online, the numbers of the host count for everybody; only the host turns them, and tools that reach into the rules are locked.
