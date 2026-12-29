# Abilities and powers
> `g.abilities(hero, { slam: { every: 6, aim: true, run: (at) => … } })` puts something on a button: aimed, wound up, with a cooldown. `who.power('chilli', { seconds: 8, speed: 1.5 })` is had for a while. `e.mod('hex', { speed: 0.6 })` changes any body.

```ts
import { game } from 'geco'
game({
  title: 'The Yard', look: 'storybook',
  controls: ['attack', 'slam', 'dash', 'heal'],
  play(g) {
    g.world({ biome: 'meadow' }); const hero = g.character('barbarian', { control: true, hp: 100, camera: 'top' })
    g.every(3, () => { if (g.count('enemy') < 8) g.brain(g.character('goblin', { pos: hero.pos.clone().add({ x: g.range(-9, 9), y: 0, z: 9 }), hp: 30, tag: 'enemy' }), 'melee') })
    g.abilities(hero, {
      slam: { every: 6, aim: { size: 3, reach: 10 }, run: (at) => { g.explode(at, { r: 3, damage: 40, from: hero, fx: 'slam' }) } },
      dash: { every: 2, charge: 0.7, run: (_at, power) => { hero.dash({ speed: 8 + 10 * power }) } },
      heal: { every: 15, when: () => hero.hp < hero.maxHp || 'You are well', run: () => { hero.heal(40) } },
    })
    g.on('death', 'enemy', (e) => g.chance(0.4) && g.pickup({ shape: 'heart', pos: e.pos, get: (who) => { who.power('Rage', { seconds: 8, speed: 1.4, dealt: 2, icon: 'fire', color: '#ff7a30' }) } }))
  },
})
```
The names are actions in `controls`, with their keys, icons and words. Called again it adds more. Without a hero: `g.abilities(g.player, …)`.

## On the button
| | |
|---|---|
| `run: (at, power, who) =>` | does it. `at`: where it was aimed, else where he stands. `power`: how far it was wound up, 0 to 1 |
| `every: 8` `stock: 2` | seconds until it is there again; how many are kept |
| `aim: true` or options | hold, aim, let go. A tap strikes at once where most is caught |
| `charge: 0.7` | seconds held until it is full; also together with `aim` |
| `when: () => s.mana > 9 \|\| 'No mana'` | may it be used? Else the reason is shown |
| `on: false` | not learnt yet, no button. Later `kit.slam.on = true` |
| `face: 'fox'` | somebody's portrait on the button |

`const kit = g.abilities(…)`: `kit.slam.left` seconds, `.ready` `.stock`, `.use(at?, power?)` by code, `.cancel()`, `.reset()`. `g.abilities.of(hero)` finds them again.

## Aiming
`{ shape: 'circle', size: 3, reach: 12 }` · `{ shape: 'line', size: [1.6, 12] }` · `{ shape: 'cone', size: 8, angle: 1.2 }`. `lead: 0.5` goes ahead of whoever moves, for what lands later. `valid: (at) => at.y > 0 || 'Not into the water'`.

| | Aim | Do it | Never mind |
|---|---|---|---|
| Mouse | hold the key, or click the button | let go, click | right button, `Esc` |
| Finger | pull out of the button | let go | back onto the button |
| Controller | hold, left stick | let go, `A` | `B` |

In a script: `const at = await g.aim({ size: 3, text: 'Where shall it rain?' })`, `null` for never mind.

Any button can be wound up without this kit: `if (g.input.released('kick')) shoot(g.input.charge('kick'))`.

## Powers and factors
`who.power(name, o)`: `seconds`, `uses` or both; `speed` `taken` `dealt` as factors; `icon` `color` `fx` for its looks; `start` and `end` run once each, `end` also when he dies. Several at once; `slot: 'hand'` allows one of its kind. The same one again starts afresh.
```ts
const snow = who.power('Snowballs', { uses: 3, icon: 'snowflake' })
if (g.input.pressed('throw') && who.power('Snowballs')?.use()) freeze(foe)
```
`e.mod(name, { speed: 0.5, taken: 2, dealt: 0, seconds: 4 })` works on anything, vehicles and foes on a road too. Factors multiply; the same name replaces, `e.mod(name, null)` ends it. One with a dial: `foe.power('Hex', { speed: 0.6, taken: 1.5, seconds: 4, icon: 'skull', dial: true })`. Burning, frost, poison: `e.afflict` (page `combat`).

## Supplies
Carried, counted, used up. The button has the number, a line explains the first.
```ts
const flares = g.supply('flare', { count: 3, max: 5 }), salt = g.supply('salt', { count: 0, label: 'Salt', icon: 'salt_shaker', hint: 'Lay a line with [salt].', run: (who, at) => { line(at) } })
flares.drop([4, 9], 2); g.on('death', 'enemy', (e) => salt.drop(e.pos)) // lie there until somebody has room
```
Known: `flare` burns where it falls, creatures heed it (docs ai: `light`) · `stone` `bottle` `can` on `throw`: hunters go and look · `battery` for the torch · `medkit` on `heal`; name them in `controls`. `toss: { seconds: 40 }`. `.count`, `.give(2)`, `.of(hero)`, `.use()`.

## What happens by itself
| | Switch |
|---|---|
| Large buttons under the thumb, a row with key caps on a computer; sweep, seconds, a note when ready | |
| The game runs at a third while somebody alone aims | `aim: { slow: 1 }` |
| The mark jumps to where it catches most, on a board to the road | `snap: false`, a tag, `'road'`, or `(at) => place` |
| Walls stop the mark | `walls: false` |
| In games made for pointing a tap keeps the mark until a click | `tap: 'go'` |
| Winding up: slower, light, a rising note, a jolt when full; a stun or a hard blow ends it | `pace: 1` |
| Aiming or winding up, people bend their knees | `pose: false`, or a move: `'cast_loop'` |
| A power is told and shown by a dial: on the display, over the head where several share a picture | `label: false` `dial: false` |
| Computer players use them, and heal when hurt | `bot: false`, or `bot: (me, foes) => foes.length > 2` |

Tests: `await t.cast('slam', 'enemy')`, `await t.cast('dash', undefined, 0.5)`. Events: `ability` (player, name, at, power), `power` and `powerend` (who, power).

## Pitfalls
- `run` decides what happens: without `from: hero` in `g.explode` it hits the hero too.
- A blow that takes a while to land: say so with `await g.telegraph({ at, size: 3 })` in `run`.
