# Minds: enemies, animals, townsfolk, waves
> `brain: 'melee'` on anything you make (character, creature, model, box) gives it a mind: it looks, hunts and fights by itself.

```ts
const orc = g.character('orc', { pos: [6, 14], hp: 45, tag: 'enemy', brain: { kind: 'melee', damage: 12, signs: true } })
g.brain(g.creature('bat', { pos: [0, 9], hp: 10, tag: 'enemy' }), 'flyer')          // the same, afterwards
```

| | |
|---|---|
| **Fighters** | `melee` circles, strikes in turn, steps back · `swarm` many, from all sides · `zombie` slow, never lets go · `charger` runs you down, sees stars when it hits a wall · `ambusher` waits, pounces, hides again · `coward` runs unless its friends are winning |
| **Shooters** | `ranged` keeps its distance, uses cover · `sniper` long aim, then moves on · `turret` sweeps and locks on · `flyer` circles and swoops |
| **For sneaking and fear** | `guard` walks a round, checks noises, raises the alarm · `hunter` nearly blind, hears everything · `stalker` comes closer when you look away |
| **Helpers** | `healer` mends its friends · `companion` stays with you and fights |
| **Peaceful** | `animal` grazes in herds, runs · `villager` visits `places`, greets you, flees from enemies · `wander` · `flee` |
| **`boss`** | attacks in patterns: `combo spin summon rest` and all marked attacks |
| **In the air** | docs flying |

**Options**: `sight 16` metres, `fov`, `hearing 1`, `range`, `damage`, `cooldown`, `windup`, `speed`, `aggression 0..1`, `skill 0..1`, `patrol: [places]`, `roam: 6`, `leash: 20`, `foe: 'player'`, `calls: 12`, `jump: true`, `fly: 3` (a drone is `ranged` with `fly`), `swim: true` (sharks, fish). All: BrainOptions.
## Marked attacks
The ground shows where the blow will land; whoever steps out, or has a wall between, is safe. A stun, freezing or one hit worth a quarter of its health (`poise`) calls it off.
```ts
g.brain(orc, { kind: 'melee', damage: 12, attacks: ['cone', 'charge', { kind: 'ring', r: 6, windup: 1.2, afflict: 'slow' }] })
```
`cone` wide swing · `slam` heavy blow in front · `ring` wave with a safe middle · `charge` down a lane, stunned by walls · `leap` · `volley` several places in turn · `shot` aims along a line · `fan` spreads bolts · `burst` runs up and explodes.  Sizes: `./geco docs AttackOptions`. From a state: `b.use('leap')`. At most `g.ai.most` attack one target at once.

**To show players**: `signs: true` puts ? and ! over its head, `cone: true` draws what it sees.
**Shooting**: someone with `e.arm('rifle')` aims and fires that gun, at a third of its damage unless you set `damage`; otherwise `shot: { model: 'arrow', speed: 30 }`.
**Difficulty** follows the menu option called `difficulty`, or set `g.ai.skill = 0.8` (pace, aim, damage, one to three attackers at once). Fair by itself: every blow is announced, two never land together, the first shot misses.

**Events** on the entity: `alert` (calm, suspicious, alert, lost) · `see` `lose` `hear` · `windup` ({ seconds, name, at, r }) then `attack` · `crash` `mend` `greet` `scared` `phase` `summon` `broken` (an attack was called off). **Now**: `e.brain.target`, `.sees`, `.dist`, `.level`, `.state`.
**Noise**: running, shots and `g.noise(place, 15, hero)` are heard; walls muffle; `crouch` is nearly silent.

**Stealth**: `g.guard(e, { patrol: [[-8, -7], [8, -7]] })` sees by light and shares an alarm; `light: 'seek' | 'flee' | 'freeze'` on any mind: docs stealth.
**In the look horror** whoever has no gun comes in its turn, with calm between: `hunts: false` or `relentless: true` ends that (docs horror).

## A boss
```ts
const king = g.character('toy_skeleton_king', { pos: [0, 12], hp: 600, tall: 4, tag: 'enemy' })
g.brain(king, 'boss', { damage: 18, phases: [
  { below: 1, pattern: ['combo', 'slam', { kind: 'ring', r: 9 }, 'rest'] },
  { below: 0.5, pace: 1.25, pattern: ['leap', 'volley', 'summon', meteor, 'rest'], enter: () => g.look('horror') },
] })
async function meteor(b: Brain) {                              // import { type Brain } from 'geco'
  const t = b.mark({ at: b.target, size: 3, seconds: 1.2 })    // the red circle that fills up
  await t; g.fx('explosion', t.pos); b.hit(t, { damage: 30, push: 9 })
}
g.hud.boss(king, 'The Bone King')
```

## Waves
```ts
g.waves([{ enemies: '4 bandit_m' }, { enemies: '5 bandit_m, 2 hunter_m', group: 3 }], {
  spawn: (name, at) => g.character(name, { pos: at, hp: 30, tag: 'enemy', brain: name === 'hunter_m' ? 'ranged' : 'melee' }),
  onWave: (n) => g.hud.banner(`Wave ${n}`), onDone: () => g.win(),
})
```
They come out of sight, or `at: [places]`; `most: 14` at once, `endless: true`. `g.spawner({ spawn: (at) => …, every: 2, most: 5, total: 20 })` brings one after another.

## A mind of your own
```ts
g.brain(ghost, { sight: 9, states: {
  drift: (b) => { b.e.wander(6); if (b.sees) return 'follow' },
  follow: { enter: (b) => g.sfx('moan', { at: b.e }), tick: (b) => { b.e.chase(b.target, { near: 3 }); if (b.t > 8) return 'drift' } },
} })
```
Each step calls `(b, dt) => …`; return a name to change. `b.t` seconds in the state, `b.attack()`, `b.shoot()`, `b.every('roar', 5)`, `b.last` where it last saw you. `states` on a ready-made kind replace those with the same name (`fight` is the main one).

## Pitfalls
- It needs a foe: the player or another `team`. `foe: 'sheep'` picks a tag.
- `onAttack: (target, b) => …` replaces the blow; `attack` adds to it.
- A brain moves its body: call `e.brain.end()` before you steer it.
