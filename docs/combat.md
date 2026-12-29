# Combat, pickups and using things
> Combos, blocks and parries with `fight: true`; `g.shoot`, `g.pickup`, `g.use`, `g.zone` for the rest.

**Melee.** `fight: true` on a controlled character makes attack, heavy, block and lock work: a three-hit combo, step-in, hit-stop, knock-back, blocking, and a parry when the block goes up just in time. Tune it:
```ts
g.character('knight_m', { control: true, hp: 100, hold: { right: 'sword_long', left: 'shield_round' },
  fight: { stamina: 100, damage: 1.2, combo: [{ move: 'attack' }, { move: 'spin', damage: 18, arc: 6.3 }], heavy: { damage: 40, push: 14 } } })
```
Anyone can strike: `boss.strike({ move: 'heavy', damage: 30, range: 4, arc: 2.5, at: 0.7 })`. It hits everything with health in the arc that is not on the same team. `hit: (target, damage) => …` runs after the harm, also when that is 0 (`damage: 0` for rules of your own, a relic, a parry), never for whoever rolls or is `safe`. Order: `incoming` (change `info.amount`, `info.push`) → health → `hurt` → `death` → `hit`.

**Blows** are moves of the whole body: he steps into them, the blade stops on whom it meets, and that one gives way to that side. What he holds brings its set, the numbers stay: `attack` cuts with a blade, jabs with bare fists. Seen from behind, `skills: true` or `['attack']` adds:

| | |
|---|---|
| `[attack]` at a sprint · after a dash or a sway · out of a slide or crouch | `dash_cut` · `thrust` · `rising_cut` |
| `[attack]` in the air · with `[crouch]` | `air_cut` · `plunge` |
| `[attack]` on somebody dazed by a parry | `finish` |
| `[attack]` held after a blow, then let go | `charge`, `whirlwind` |
| `[dash]` · `[roll]` with the guard up | `quick_step` · `sway` |

`[roll]`, `[dash]`, `[jump]` cut a blow short once it has landed. Numbers as in `strike`: `skills: { attack: true, plunge: { damage: 40 }, charge: false }`. More by name: `combo: [{ move: 'jab' }, { move: 'cross' }, { move: 'haymaker' }]`.

**A blow of your own**: a recording, and where it goes as it lands, left and up, -1 to 1:
```ts
g.character('knight_m', { control: true, hold: { right: 'sword_1' }, skills: { skewer: { say: '[attack] a third time.', look: { clip: 'stab', strikes: [0, 0.3] } } },
  fight: { combo: [{ move: 'attack' }, { move: 'attack2' }, { move: 'skewer', damage: 25, lunge: 1.6 }] } })
```

**Locked on.** `lock` keeps the eyes on the foe ahead (`hero.target`, event `lock`); a flick of the stick or mouse, `next` or `prev` goes on to another. Two seconds out of sight and it lets go; tag `nolock`: never.

**Health** is on every entity: `hp: 40`, `e.hurt(10, { from, push: 6, kind: 'fire' })`, `e.heal(20)`, `e.safe = 1` (cannot be hurt for a second), `e.on('hurt', (info) => …)`, `e.on('death', …)`, `g.on('death', 'enemy', (e) => …)`. `lasts: true` never dies of a blow: at 1 health it tells `beaten`, once, for a boss who still has something to say. Armour, weaknesses, relics: change the number before it counts, for one or for all: `g.on('incoming', 'enemy', (e, info) => { if (info.kind === 'fire') info.amount *= 2 })`.

**What stays behind.** `e.afflict('burn')`, `'poison'` (adds up to three), `'slow'`, `'freeze'`, `'stun'`, `'sleep'`, `'dizzy'`, `'fear'` (page `moves`), with `{ seconds, damage, from }`: colour, effect, sound, damage and speed are done, for all that has health. Or as `afflict: 'freeze'` on `strike`, `g.shoot`, attacks. `e.afflicted('burn')`, `e.cure()`, `e.immune = ['stun']`; events `afflict`, `cure`. Fire and ice undo each other; bosses shake off `freeze` and `stun`. Their damage comes with `info.soft`. Speed and damage by factors, power-ups, aimed blows, cooldowns: page `abilities`. Shells only fire breaks, resting: page `rest`.

**Shooting.** `g.shoot({ from: hero, damage: 12 })` flies along the aim. Options: `at: target, lead, homing`, `speed` (0 hits at once), `gravity: 1` (an arc that ends `at` the place: bombs), `spread`, `pierce`, `bounces`, `blast: 3` (explodes), `model: 'arrow'`, `color`, `hit: (target, point) => …`.

**Pickups**: walk into them. `g.pickup({ shape: 'coin', pos: [3, 4], magnet: 3, get: () => g.state.coins++ })`. Shapes: coin gem heart star orb key crystal; or `model: 'potion_red'`. `respawn: 10` brings it back, `toss: chest` throws it out of there.

**Loot**: `g.loot(enemy, { coin: 5, heart: 1 }, (what, who) => { if (what === 'heart') who.heal(15); else g.state.gold++ })` scatters shapes or models that fly to the player.

**Using things** (needs `interact`): `g.use(chest, { label: 'Open', once: true, run: (who) => … })`. The prompt shows the button. `hold: 1` must be held, `when: () => hasKey` hides it, `label` may be a function.

**Zones**: `g.zone({ pos: [0, 20], r: 4, enter: (who) => …, leave, stay, by: 'player' })` or `size: [w, h, d]`.

**Checkpoints**: `g.checkpoint('The bridge')` keeps everything for "Try again" and for Continue on the title (docs horror). Foes are healed then (`{ foes: 'hurt' }`: not); `g.checkpoint(shrine)` only the place, for `g.after(2, () => g.respawn(hero))` on death.

**Breaking**: `g.shatter(crate, { from: hero.pos })`. **Explosions**: `g.explode([x, y, z], { r: 5, damage: 40 })` (docs: fx).

```ts
g.on('death', 'enemy', (e) => g.loot(e, { coin: g.int(1, 4) }, () => g.state.gold++))
g.on('hurt', 'enemy', (e, i) => { if (i.kind === 'strike' && hero.data.torch) e.afflict('burn', { from: hero }) })
hero.on('death', () => g.lose({ text: 'The valley stays dark.' }))
```
