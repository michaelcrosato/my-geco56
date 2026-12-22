# Minds: enemies, animals, townsfolk, waves
> `brain: 'melee'` on anything you make (character, creature, model, box) gives it a mind: it looks, listens, hunts and fights by itself.

```ts
const orc = g.character('orc', { pos: [6, 14], hp: 45, tag: 'enemy', brain: { kind: 'melee', damage: 12, signs: true } })
g.brain(g.creature('bat', { pos: [0, 9], hp: 10, tag: 'enemy' }), 'flyer')          // the same, afterwards
g.on('alert', 'enemy', (e, mood) => { if (mood === 'alert') g.sfx('growl', { at: e }) })
```

| | |
|---|---|
| **Fighters** | `melee` circles, strikes in turn, steps back · `swarm` many, from all sides (300 are fine) · `zombie` slow, never lets go · `charger` runs you down, sees stars when it hits a wall · `ambusher` waits, pounces, hides again · `coward` runs unless its friends are winning |
| **Shooters** | `ranged` keeps its distance, uses cover · `sniper` long aim, then moves on · `turret` sweeps and locks on · `flyer` circles and swoops |
| **For sneaking and fear** | `guard` walks a round, checks noises, raises the alarm · `hunter` nearly blind, hears everything · `stalker` comes closer when you look away |
| **Helpers** | `healer` mends its friends · `companion` stays with you and fights |
| **Peaceful** | `animal` grazes in herds, runs · `villager` visits `places`, greets you, flees from enemies · `wander` · `flee` |
| **`boss`** | attacks in patterns: `combo slam charge leap spin volley fan summon rest` |
| **In the air** | on vehicles that fly: `fighter bomber sniper drone wingman escort cruiser` (docs: flying) |

**Options**: `sight 16` metres, `fov`, `hearing 1`, `range`, `damage`, `cooldown`, `windup`, `speed`, `aggression 0..1`, `skill 0..1`, `patrol: [places]`, `roam: 6`, `leash: 20`, `foe: 'player'`, `calls: 12`, `jump: true`, `fly: 3` (a drone is `ranged` with `fly`), `swim: true` (sharks, fish; never leave the water). All: `./geco docs BrainOptions`.
**To show players**: `signs: true` puts ? and ! over its head, `cone: true` draws what it sees.
**Shooting**: someone with `e.arm('rifle')` aims and fires that gun, at a third of its damage unless you set `damage`; otherwise `shot: { model: 'arrow', speed: 30 }`.
**Difficulty** follows the menu option called `difficulty`, or set `g.ai.skill = 0.8`: quicker, better aim, more attackers at once (one to three). Fair by itself: every blow is announced, two never land together, the first shot misses, attackers behind the player's back warn longer.

**Events** on the entity: `alert` (calm, suspicious, alert, lost) · `see` `lose` `hear` · `windup` ({ seconds, name, at, r }) then `attack` · `crash` `mend` `greet` `scared` `phase` `summon`. **Now**: `e.brain.target`, `.sees`, `.dist`, `.level`, `.state`.
**Noise**: running, shots and `g.noise(place, 15, hero)` are heard; walls muffle; `crouch` is nearly silent.

## A stealth yard
```ts
const guard = (...patrol: Place[]) =>              // import { type Place, type Brain } from 'geco'
  g.character('guard_m_1', { pos: patrol[0], hp: 30, tag: 'enemy', brain: { kind: 'guard', patrol, sight: 10, notice: 1.2, cone: true, signs: true } })
guard([-8, -7], [8, -7], [8, 0]); guard([-8, 9], [8, 9])
hero.on('jump', () => g.noise(hero, 8))
g.on('see', 'enemy', () => g.music.mood(1))
```
## A boss
```ts
const king = g.character('toy_skeleton_king', { pos: [0, 12], hp: 600, tall: 4, tag: 'enemy' })
g.brain(king, 'boss', { damage: 18, phases: [
  { below: 1, pattern: ['combo', 'slam', 'rest'] },
  { below: 0.5, pace: 1.25, pattern: ['leap', 'volley', 'summon', meteor, 'rest'], enter: () => g.look('horror') },
] })
async function meteor(b: Brain) {
  const at = b.target.pos.clone(); g.ai.mark(at, 3, 1.2)       // the red circle that fills up
  await b.wait(1.2); g.explode(at, { r: 3, damage: 30, from: b.e })
}
king.on('summon', () => g.waves([{ enemies: '3 toy_skeleton_minion' }]))
g.hud.boss(king, 'The Bone King')
```
Always put `rest` into a pattern: that is when the player hits back.

## Waves
```ts
g.waves([{ enemies: '4 bandit_m' }, { enemies: '5 bandit_m, 2 hunter_m', group: 3 }, { enemies: '1 orc, 6 bandit_m' }], {
  spawn: (name, at) => g.character(name, { pos: at, hp: name === 'orc' ? 120 : 30, tag: 'enemy', brain: name === 'hunter_m' ? 'ranged' : name === 'orc' ? 'charger' : 'melee' }),
  onWave: (n) => g.hud.banner(`Wave ${n}`), onDone: () => g.win(),
})
```
They come out of the player's sight unless you say `at: [places]`. `most: 14` alive at once, `endless: true`. `g.spawner({ spawn: (at) => …, every: 2, most: 5, total: 20 })` keeps one coming after another.

## A mind of your own
```ts
g.brain(ghost, { sight: 9, states: {
  drift: (b) => { b.e.wander(6); if (b.sees) return 'follow' },
  follow: { enter: (b) => g.sfx('moan', { at: b.e }), tick: (b) => { b.e.chase(b.target, { near: 3 }); if (b.t > 8) return 'fade' } },
  fade: (b) => { b.e.visible = b.t % 0.4 < 0.2; if (b.t > 2) b.e.remove() },
} })
```
A state runs on every step; return a name to change. `b.t` seconds in the state, `b.attack()`, `b.shoot()`, `b.turn()` asks to be one of the few who may attack, `b.every('roar', 5)`, `b.warn(0.6)`, `b.last` where it last saw you. `states` on a ready-made kind replace those with the same name (`fight` is the main one).

## Pitfalls
- It needs a foe: the player's character, or somebody on another `team`. `foe: 'sheep'` picks a tag.
- `onAttack: (target, b) => …` replaces the blow. To add a sound, listen to `attack` instead.
- A brain moves its body. Do not steer the same entity from `update`; call `e.brain.end()` first.
