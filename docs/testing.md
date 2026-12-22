# Seeing, playing and testing
> `./geco check` after every change · `./geco tour` to see every screen · `./geco play` to try anything, many ways at once · `tests/*.ts` to prove it can be finished · `./geco build --out` proves the file you ship.

Game time runs as fast as the computer can: a minute of play takes a second or two. Every run plays out the same way. Type errors are printed first. All pictures of a command are on ONE labelled sheet: send the command and the Read of its picture in one message.

| | |
|---|---|
| `./geco check game` | types, crashes, visible problems, random play, computer + phone + upright phone + TV on one sheet, your tests |
| `./geco tour game --device desktop,phone` | title, modes, level cards, how to play, settings, every level and mode at its start and after 5 s, two players, pause, lose, win; notes on texts that are cut, covered or hard to read |
| `./geco play game a.js b.js --device desktop,phone,portrait` | every script on every device at the same time: one line, its log and its pictures each |
| `./geco play game '<script>' --each '[{"level":1},{"level":2}]' --seeds 1-3` | once for each entry and seed. The scene gets the entry as params, the script as `t.arg`. `--each levels`: all levels and modes of the menu |
| `./geco play game --auto --each levels --seeds 1-3` | the computer plays: who won, when, killed by what, stuck where, and what each kind of enemy costs: the balance in one call. `--seconds 180` for each run; a script given as well runs first |
| `./geco shot game --at 1,8,20 --view 0,20,18:0,0,0` | an untouched run, the camera put somewhere (from:at), `--eval "g.state"` prints something |
| `./geco test game [part of a name]` | only the tests |
| `./geco build game --out game.html` | writes the file, opens it from disk with the network off in real time, presses Play with a real mouse and finger, reads on, walks: start time, frames per second, errors, requests, one picture |

`check play shot` also take `--scene cave` `--params '{"level":3}'` `--seed 7` `--quality low` `--out file.jpg` `--large`; `play test`: `--limit 90`, seconds of real time. Devices: desktop phone portrait tablet tv.

## Scripts
The inside of an async function with `t` (the pilot) and `g` (the game). They start in the scene `play`, not on the title.
```ts
t.move(0, 1); t.hold('sprint'); await t.wait(2); await t.shot('running')
t.release(); await t.goTo('chest'); await t.use('chest'); t.log(g.state)
await t.fight('enemy'); t.view([0, 12, 10], t.hero.pos); await t.shot('after the fight'); t.view()
```
- **Time**: `await t.wait(s)`, `await t.until(() => cond, timeout)`.
- **Buttons**: `press('jump', …)` one step, `hold` / `release`, `move(x, y)` the stick, `look(yaw, pitch | entity)`.
- **Errands**: `await goTo(tag | entity | place)` around obstacles, `await fight(tag)`, `await use(tag)`; `t.hero` is the player's character.
- **Screen**: `await click('Settings')` any button by its text, `await tap(tag | place | x, y)`, `await drag(x0, y0, x1, y1)` with 0..1 across the screen.
- **Scenes**: `await t.start('play', { level: 3, difficulty: 'Hard' })` begins as if chosen in the menu: winning unlocks the next level, and a name from `menu.options` sets that option. `await t.start('title')` shows the title.
- **Two at one machine**: `await t.start('play', { players: 2 })` (or in `--params`), then `t.who = 1` steers the second.
- **By itself**: `await t.mash(20)` presses everything at random. `await t.explore({ until: 'boss', seconds: 120 })` plays with sense and tells how it went: `{ end, seconds, killedBy, stuckAt, foes }`.
- **Seeing**: `await shot('label')`, `view(from, at)`, `log(…)`. `await t.picture('card_1', { size: [512, 288] })` saves the scene without its display into the game's assets, for `image: 'card_1'` on level cards.
- **Judging**: `expect(value, message)`, `equal(a, b)`, `near(a, b, by)`.

A script that stops names its line, and the line of the game if the error came from there. A picture shows where it was.

## Tests
```ts
import { test } from 'geco/test'
test('the first beacon can be lit', async (t, g) => { await t.use('beacon'); t.equal(g.state.lit, 1) })
test('a careless player loses', async (t, g) => { await t.until(() => g.over, 240); t.expect(!g.won) })
test('winning opens level 2', async (t, g) => { await t.start('play', { level: 1 }); g.win({ stars: 3 }); await t.start('title'); await t.click('Play'); await t.shot('cards') })
test('fits an upright phone', async (t) => { await t.wait(2); await t.shot('phone') }, { device: 'portrait', params: { level: 2 } })
```
Files in the game's `tests` folder, run by `test` and by every `check`. They may import the game's own files (`import { WAVES } from '../data'`) and see the values the running game uses. Options: `device seed scene params quality limit`. Any error of the game fails the test.

Write one test that plays the whole game from start to win; it finds more than any amount of reading. Reach late parts by setting the state: `g.state.gold = 500`, `t.hero.hp = 1e4`, `t.hero.pos.set(0, 0, 40)`.

## Pitfalls
- `click`, `goTo`, `wait` and the rest are nothing without `await`.
- A menu or conversation stops time: `until` runs into its end. Close it with `click`, `press('interact')`.
- Pictures cost, words do not: `t.log` numbers for rules and balance, `t.shot` for looks.
- Scripts see drawn frames only in `shot`; counting frames says nothing. Speed: the last line of `check`, and `build --out`.
