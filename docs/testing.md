# Seeing, playing and testing
> `./geco check` after every change. `./geco play` tries anything, `tests/*.ts` prove that it can be won, `./geco build --out` proves the file you ship.

A minute of play takes a second or two, the same way every time. All pictures of a command are on ONE labelled sheet: send the command and the Read of its picture in one message.

| | |
|---|---|
| `./geco check game` | types (while some are wrong it stops there, after seconds), crashes, shaders, random play on every device on one sheet, every level begun once, your tests, and a critic |
| `./geco tour game --device desktop,phone` | every menu, level and mode at its start and after 5 s, along a long level, two players, pause, lose, win, cutscenes; texts that are cut, covered or faint. `--clips`: page `attract` |
| `./geco play game a.js b.js --device desktop,phone,portrait` | every script on every device at the same time |
| `./geco play game '<script>' --each '[{"level":1},{"level":2}]' --seeds 1-3` | once for each entry and seed. The scene gets the entry as params, the script as `t.arg`. `--each levels`: the whole menu; `--each challenges`; `--each tune.run=4,5,6`: a number (page `dev`) |
| `./geco play game --auto --each levels --seeds 1-3` | the computer plays: who won, when, killed by what, stuck where, what each enemy costs; builders, drivers. `--seconds 180` for each run |
| `./geco play game.html a.js --size 1024x600 --query '?noui' --real` | a finished file too, any window, any address (`?webgl`: the older renderer); `--real`: the page runs by itself and tells how evenly |
| `./geco shot game --at 1,8,20 --view 0,20,18:0,0,0` | an untouched run, the camera put somewhere, `--eval "g.state"` |
| `./geco build game --out game.html` | writes the file and proves it offline, in real time, with mouse, keys, finger and controller, and presses every button of its menus. `./geco build game.html` proves a changed one |

`check play shot` also take `--scene cave` `--params '{"level":3}'` `--seed 7` `--quality low` `--out file.jpg` `--large` (pictures as large as the window); `play shot test`: `--limit 90`, seconds of real time. Devices: desktop phone portrait tablet.

**The critic** names words over words in every state, a tiny or hidden hero, feet in the air, sounds that are silent, late or out of earshot, things first drawn in the middle of play, what each round leaves in memory, actions, options, numbers and listeners that nothing uses, goals without a way, star times that ask for nothing, what befalls whoever does nothing, challenges nobody has made, what `g.save` cannot keep.

## Scripts
The inside of an async function with `t` (the pilot) and `g` (the game). They start in the scene `play`, not on the title.
```ts
t.move(0, 1); t.hold('sprint'); await t.wait(2); await t.shot('running')
t.release(); await t.goTo('chest'); await t.use('chest'); t.log(g.state)
await t.fight('enemy'); t.view([0, 12, 10], t.hero.pos); await t.shot('after the fight'); t.view()
```
- **Time** passes in `await t.wait(s)`, `await t.until(() => cond, timeout)`, and while you await the game: `await g.camera.portrait(boss)`.
- **Buttons**: `press('jump', …)` one step, `await press('hook', 1.2)` for so many seconds, `hold` / `release`, `move(x, y)` the stick, `look(yaw, pitch)`, down above 0, or `look(entity)`.
- **Errands**: `await goTo(tag | name | entity | place)`, `await fight(tag)` (false: the hero died), `await cast('slam', tag)` an ability, `await hook('post')`, `await use('Maud')`, `await solve()` a safe, `await read()` a conversation or paper to its end or to a question, `await read(0, 'Later')` answers two; `t.hero` is the player's character, at the wheel the car.
- **Screen**: `await click('Settings')` any button by its text, `await tap(tag | place | x, y)`, `await drag(x0, y0, x1, y1)`, 0..1 across the screen.
- **Real hands** test menus and controls of your own with keys, controllers, fingers: `await key('KeyJ', 0.2)`, `await pad(0).press('cross')`, `pad(1).move(0, 1)`, `await touch(0.2, 0.8, 0.5)`, `await mouse(0.5, 0.5, 0.1)`, for seconds of the game; `true` holds on, `false` lets go. `await menus()` presses every button once. With `controls: false`, `menu: false` or own listeners random play has these hands too.
- **Scenes**: `await t.start('play', { level: 3, difficulty: 'Hard' })` as if chosen in the menu: winning unlocks the next level. `t.start('title')`; `t.start('challenge', 'three-coins')`; `{ players: 2 }` seats two, `t.who = 1` steers the second; `{ players: 0 }`: the game's own computer players have all seats, and `await t.until(() => g.over, 400)` sees the match end.
- **By itself**: `await t.mash(20)` at random, each of `--seeds` its own way; `await t.explore({ until: 'boss', seconds: 120 })` with sense, and gives `{ end, seconds, killedBy, stuckAt, foes }`; `await t.command({ clumsy: true })` builds; `await t.mission('Night delivery')` does a mission: true if it was done; `await t.drive({ skill: 0.4 })` takes the wheel to the finish of a race: `{ place, near, lead, swaps, hits }`, 1 is an expert.
- **Seeing**: `await shot('label')`, `view(from, at)`, `log(…)`. `await film(1.5, 'the leap')` shows how somebody moves: a picture every 3 steps, cut out round the hero (`{ of: boss }`), with move and speed. `await t.picture('card_1', { size: [512, 288] })` saves the scene into the game's assets, for `image: 'card_1'` on level cards.
- **Judging**: `expect(value, message)`, `equal(a, b)`, `near(a, b, by)`. What stops names its line and shows a picture.

## Tests
```ts
import { test } from 'geco/test'
test('the mill can be wound up', async (t, g) => { await t.use('mill'); t.equal(g.state.wound, 1) })
test('winning opens level 2', async (t, g) => { await t.start('play', { level: 1 }); g.win({ stars: 3 }); await t.start('title'); await t.click('Play'); await t.shot('cards') })
test('fits an upright phone', async (t) => { await t.wait(2); await t.shot('phone') }, { device: 'portrait', params: { level: 2 } })
```
Files in `tests`, run by `check` and `./geco test game [part of a name]`. They may import the game's files. Options: `device seed scene params quality limit`. Any error of the game fails the test.

Write one that plays from start to win. Reach late parts by setting the state: `g.state.gold = 500`, `t.hero.hp = 1e4`.

## Pitfalls
- `click`, `goTo`, `key` do nothing without `await`.
- A menu or conversation stops time: `click` or `read` closes it.
- What goes by the clock on the wall (`setTimeout`, a loop of your own) needs `await t.real(2)`, or `--real`.
