# Combat, pickups and using things
> Combos, blocks and parries with `fight: true`; `g.shoot`, `g.pickup`, `g.use`, `g.zone` for the rest.

**Melee.** `fight: true` on a controlled character makes attack, heavy, block and lock work: a three-hit combo, step-in, hit-stop, knock-back, blocking, and a parry when the block goes up just in time. Tune it:
```ts
g.character('knight_m', { control: true, hp: 100, hold: { right: 'sword_long', left: 'shield_round' },
  fight: { stamina: 100, damage: 1.2, combo: [{ move: 'attack' }, { move: 'spin', damage: 18, arc: 6.3 }], heavy: { damage: 40, push: 14 } } })
```
Anyone can strike: `boss.strike({ move: 'heavy', damage: 30, range: 4, arc: 2.5, at: 0.7 })`. It hits everything with health in the arc that is not on the same team.

**Health** is on every entity: `hp: 40`, `e.hurt(10, { from, push: 6, kind: 'fire' })`, `e.heal(20)`, `e.safe = 1` (cannot be hurt for a second), `e.on('hurt', (info) => …)`, `e.on('death', …)`, `g.on('death', 'enemy', (e) => …)`. Armour, weaknesses, relics: change the number before it counts, for one or for all: `g.on('incoming', 'enemy', (e, info) => { if (info.kind === 'fire') info.amount *= 2 })`.

**Shooting.** `g.shoot({ from: hero, damage: 12 })` flies along the aim. Options: `at: target, lead, homing`, `speed` (0 hits at once), `gravity`, `spread`, `pierce`, `bounces`, `blast: 3` (explodes), `model: 'arrow'`, `color`, `hit: (target, point) => …`.

**Pickups**: walk into them. `g.pickup({ shape: 'coin', pos: [3, 4], magnet: 3, get: () => g.state.coins++ })`. Shapes: coin gem heart star orb key crystal; or `model: 'potion_red'`. `respawn: 10` brings it back.

**Using things** (needs the `interact` action): `g.use(chest, { label: 'Open', once: true, run: (who) => … })`. The prompt shows the right button for the device. `hold: 1` must be held, `when: () => hasKey` hides it.

**Zones**: `g.zone({ pos: [0, 20], r: 4, enter: (who) => …, leave, stay, by: 'player' })` or `size: [w, h, d]`.

**Checkpoints**: `g.checkpoint(shrine)` remembers the place; on death `g.after(2, () => g.respawn(hero))`.

**Breaking**: `g.shatter(crate, { from: hero.pos })`. **Explosions**: `g.explode([x, y, z], { r: 5, damage: 40 })` (docs: fx).

```ts
g.on('death', 'enemy', (e: any) => { g.pickup({ shape: 'orb', pos: e.pos, magnet: 5, get: () => hero.heal(5) }) })
hero.on('death', () => g.lose({ text: 'The valley stays dark.' }))
```
