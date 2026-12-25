# Seeing, playing and testing
> `./geco check` after every change · `./geco tour` to see every screen · `./geco play` to try anything, many ways at once · `tests/*.ts` to prove it can be finished · `./geco build --out` proves the file you ship.

A minute of play takes a second or two, and every run plays out the same way. All pictures of a command are on ONE labelled sheet: send the command and the Read of its picture in one message.

| | |
|---|---|
| `./geco check game` | types, crashes, broken shaders, random play on every device on one sheet, your tests; and what a critic would say, with numbers: a hero that is tiny or hard to see, feet in the air, star times that ask for nothing, what befalls a player who does nothing |
| `./geco tour game --device desktop,phone` | every menu, level and mode at its start and after 5 s, three places along a long level (do they differ?), two players, pause, lose, win, the middle of each cutscene that play or your tests reach; a display that is full; notes on texts that are cut, covered or hard to read |
| `./geco tour game --clips` | three moments of every clip that shows the game (page `attract`) |
| `./geco play game a.js b.js --device desktop,phone,portrait` | every script on every device at the same time |
| `./geco play game '<script>' --each '[{"level":1},{"level":2}]' --seeds 1-3` | once for each entry and seed. The scene gets the entry as params, the script as `t.arg`. `--each levels`: all levels and modes of the menu; `--each tune.run=4,5,6`: a number of the game (page `dev`) |
| `./geco play game --auto --each levels --seeds 1-3` | the computer plays: who won, when, killed by what, stuck where, what each kind of enemy costs. Games of building are played by a careful and a clumsy builder on every difficulty, races by a beginner, a good driver and an expert. `--seconds 180` for each run; a script given as well runs first |
| `./geco shot game --at 1,8,20 --view 0,20,18:0,0,0` | an untouched run, the camera put somewhere (from:at), `--eval "g.state"` prints something |
| `./geco test game [part of a name]` | only the tests |
| `./geco build game --out game.html` | writes the file and proves it offline, in real time, with a real mouse and keys, a finger and a controller: start time, frames per second, errors, one picture |

`check play shot` also take `--scene cave` `--params '{"level":3}'` `--seed 7` `--quality low` `--out file.jpg` `--large`; `play test`: `--limit 90`, seconds of real time. Devices: desktop phone portrait tablet.

## Scripts
The inside of an async function with `t` (the pilot) and `g` (the game). They start in the scene `play`, not on the title.
```ts
t.move(0, 1); t.hold('sprint'); await t.wait(2); await t.shot('running')
t.release(); await t.goTo('chest'); await t.use('chest'); t.log(g.state)
await t.fight('enemy'); t.view([0, 12, 10], t.hero.pos); await t.shot('after the fight'); t.view()
```
- **Time** passes in `await t.wait(s)`, `await t.until(() => cond, timeout)`, and while you await the game itself: `await g.camera.portrait(boss)`.
- **Buttons**: `press('jump', …)` one step, `hold` / `release`, `move(x, y)` the stick, `look(yaw, pitch | entity)`.
- **Errands**: `await goTo(tag | entity | place)` around obstacles, `await fight(tag)` (false: the hero died), `await use(tag)` (holds as long as it takes), `await solve()` the code a safe asks for, `await read()` a conversation to its end or to a question, `await read(0, 'Later')` answers the first two; `t.hero` is the player's character.
- **Screen**: `await click('Settings')` any button by its text, `await tap(tag | place | x, y)`, `await drag(x0, y0, x1, y1)` with 0..1 across the screen.
- **Scenes**: `await t.start('play', { level: 3, difficulty: 'Hard' })` begins as if chosen in the menu, options too: winning unlocks the next level. `await t.start('title')` shows the title.
- **Two at one machine**: `await t.start('play', { players: 2 })` (or in `--params`), then `t.who = 1` steers the second.
- **Driving**: `await t.drive({ skill: 0.4 })` takes the player's wheel to the finish of a `g.race`, or `{ seconds: 20 }`, or `{ until: () => … }`, on any track; it tells `{ place, near, lead, swaps, hits … }`. 0.4 is a beginner, 0.75 knows the game, 1 is an expert.
- **By itself**: `await t.mash(20)` presses everything at random. `await t.explore({ until: 'boss', seconds: 120 })` plays with sense and tells how it went: `{ end, seconds, killedBy, stuckAt, foes }`. `await t.mission('Night delivery')` plays a mission: true if it was done. `await t.command({ clumsy: true })` does it with `g.builder` and `g.siege`.
- **Seeing**: `await shot('label')`, `view(from, at)`, `log(…)`. `await t.picture('card_1', { size: [512, 288] })` saves the scene without its display into the game's assets, for `image: 'card_1'` on level cards.
- **Judging**: `expect(value, message)`, `equal(a, b)`, `near(a, b, by)`. `await crowd()` fills the display, `overlaps()` lists what lies on what.

A script that stops names its line and shows a picture.

## Tests
```ts
import { test } from 'geco/test'
test('the first mill can be wound up', async (t, g) => { await t.use('mill'); t.equal(g.state.wound, 1) })
test('a careless player loses', async (t, g) => { await t.until(() => g.over, 240); t.expect(!g.won) })
test('winning opens level 2', async (t, g) => { await t.start('play', { level: 1 }); g.win({ stars: 3 }); await t.start('title'); await t.click('Play'); await t.shot('cards') })
test('fits an upright phone', async (t) => { await t.wait(2); await t.shot('phone') }, { device: 'portrait', params: { level: 2 } })
```
Files in `tests`, run by `test` and by every `check`. They may import the game's own files (`import { WAVES } from '../data'`) and see the values the running game uses. Options: `device seed scene params quality limit`. Any error of the game fails the test.

Write one test that plays the whole game from start to win. Reach late parts by setting the state: `g.state.gold = 500`, `t.hero.hp = 1e4`, `t.hero.pos.set(0, 0, 40)`.

## Pitfalls
- `click`, `goTo`, `wait` and the rest are nothing without `await`.
- A menu or conversation stops time: `until` runs into its end. Close it with `click`, `read`.
- Scripts see drawn frames only in `shot`; counting frames says nothing. Speed: the last line of `check`, and `build --out`.
