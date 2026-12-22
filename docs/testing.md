# Seeing, playing and testing
> `./geco check` after every change; `./geco play` to try something; `tests/*.ts` to prove the game can be finished.

Game time runs as fast as the computer can, so a minute of play takes a second or two. Every run starts from the same seed and plays out the same way.

- `./geco check game` finds type errors, crashes and visible problems, mashes buttons, and puts computer, phone, upright phone and TV on one picture. **Look at the picture.**
- `./geco shot game --at 1,8,20 --device phone` shows an untouched run. `--view 0,20,18:0,0,0` puts the camera somewhere first (from:at).
- `./geco play game '<script>'` runs your script with `t` (the pilot) and `g` (the game):
```ts
t.move(0, 1); t.hold('sprint'); await t.wait(2); await t.shot('running')
t.release(); await t.goTo('chest'); await t.use('chest'); t.log(g.state)
await t.fight('enemy'); t.view([0, 12, 10], t.hero.pos); await t.shot('after the fight')
```
**Pilot**: `wait(s)` `until(() => cond, timeout)` · `press(…actions)` `hold` `release` `move(x, y)` `look(yaw, pitch | entity)` · `goTo(tag | entity | place)` walks around obstacles · `fight(tag)` `use(tag)` · `explore({ until, seconds })` plays by itself and says how it ended (docs: nav) · `click('Play')` a button by its text · `tap(place | x, y)` `drag` for pointer games · `start(scene, params)` · `view(from, at)` · `shot(label)` · `log(…)` · `expect(value, message)` `equal(a, b)` `near(a, b, by)`. All shots of a run come back on one sheet.

**Tests** live in the game's `tests` folder and run with `./geco test game` (and in every check):
```ts
import { test } from 'geco/test'
test('the first beacon can be lit', async (t, g) => {
  await t.use('beacon'); t.equal(g.state.lit, 1)
})
test('a careless player loses', async (t, g) => { await t.until(() => g.over, 240); t.expect(!g.won) })
test('fits an upright phone', async (t) => { await t.wait(2); await t.shot('phone') }, { device: 'portrait' })
```
Write one test that plays the whole game from start to win; it finds more than any amount of reading. To reach late parts quickly, set the state: `g.go('play', { level: 3 })`, `g.state.gold = 500`, `t.hero.hp = 1e4`. To balance a game, compare several seeds: `for (const seed of [1, 2, 3]) { await t.start('play', { seed }); t.log(await t.explore()) }`.
