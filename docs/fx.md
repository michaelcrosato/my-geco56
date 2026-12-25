# Effects
> `g.fx('explosion', pos)` plays an effect with its sparks, smoke, light, sound and camera shake. `{ scale, color }` changes it. Everything here is only for looks, except `g.explode`.

```ts
g.fx('hit', enemy)                                   // on an entity: lands on the side the camera sees
g.fx('explosion', [4, 0, 2], { scale: 2 })
g.fx('muzzle', gunTip, { dir: hero.forward })        // the way it goes
const fire = g.fx('fire', [0, 1, 0], { on: torch })  // follows; place and dir are then relative to it
fire.stop()                                          // lasting ones (marked ∞) run until stop(), or give seconds
g.fx('coins', chest, { to: hero })                   // they fly to the hero at the end
```
Options: `scale` `color` (all other colours follow) `dir` `on` `to` `amount` `seconds` `roll` (tilts sword arcs) `sfx` `shake` `light`; false switches the last three off.

| | |
|---|---|
| Blasts | explosion explosion_small explosion_huge explosion_magic shockwave pulse slam crack emp lightning |
| Fire, smoke | fire∞ torch∞ bonfire∞ burn∞ flamethrower∞ fireball∞ embers∞ smoke∞ steam∞ puff |
| Hits | hit hit_slash hit_blunt hit_crit blow blow_big hit_magic hit_spark hit_wall block parry sparks blood goo swing |
| Realistic bodies | wound_dark wound_ice wound_ash wound_dust pool thud |
| Guns, engines | muzzle gun_smoke shell hit_laser∞ boost∞ jet∞ exhaust∞ skid∞ |
| Ground | dust land step dash debris dig crumbs squelch skate |
| Water | splash spray ripple drip bubbles∞ wake∞ fountain∞ |
| Air around | leaves∞ petals∞ snow∞ motes∞ fireflies∞ mist∞ wind∞ gust feathers |
| Joy | confetti fireworks coins gems sparkle stars hearts notes∞ |
| Magic | magic heal levelup buff debuff holy frost teleport summon portal∞ aura∞ shield∞ charge∞ vortex∞ poison∞ freeze∞ |
| Signs | alert question sleep∞ dizzy∞ glitch pickup appear vanish loot∞ |

Cartoon looks (toon, candy, clay, retro) get round, hard-edged versions by themselves. Friendly looks show stars instead of blood.

**Around it**
```ts
g.explode(pos, { r: 5, damage: 40, push: 12, from: hero })        // effect with its scorch mark + damage that falls off + push; returns who was hit
g.trail(arrow, { color: 'gold', width: 0.2 })                     // kinds: glow slash swing smoke tyre wind solid
g.trail(sword, { from: [0, 0.2, 0], to: [0, 1.1, 0] })            // the arc of a blade; t.on = false pauses it. strike() does this by itself
g.beam(tower, enemy, { kind: 'lightning' })                       // laser lightning flow tracer; seconds: 0 keeps it
g.decal('scorch', pos, { size: 3, seconds: 20 })                  // scorch crack splat pool foot paw claw hole blob · glowing: ring circle target halo rune arrow … · any texture
g.ghost(hero, { color: 'cyan', count: 5 })                        // after-images for a dash
g.shockwave(pos, { r: 6 })                                        // bends the air
g.shake(0.4, pos); g.flash('white', 0.5, 0.2); g.hitstop(0.08); g.slowmo(0.3, 0.8); g.rush(0.7, 1)
```

**Warn before a big attack**, then strike whoever stayed:
```ts
async function pound(boss: any) {
  const t = g.telegraph({ shape: 'circle', at: boss.pos, size: 4, seconds: 1.1 })   // from: boss lets bots step out of it · cone: size, angle, dir · line: size [w, length], dir · ring: size, hole
  await t
  g.fx('slam', boss.pos, { scale: 1.4 }); g.hitstop(0.06)
  for (const p of t.inside('player')) p.hurt(25, { from: boss, push: 9 })
}
```

**Your own effect** is a list of layers. Start from a built-in one, or write it:
```ts
const blue = g.fx.recipe('explosion'); blue.color = '#3aa8ff'; blue.shake = 0.2; g.fx.define('plasma', blue)
g.fx.define('honey', {
  color: '#ffb01c', sfx: 'splat', light: { power: 1, seconds: 0.2 },
  layers: [
    { sprite: 'splash', count: 4, life: 0.25, size: [0.3, 1.2], wear: [0, 1] },
    { sprite: 'drop', count: 18, turn: 'along', speed: [2, 5], lift: 2, gravity: 15, size: 0.09, land: { decal: 'splat', size: 0.4, life: 8 } },
    { sprite: 'glint', rate: 12, shape: 'ball', r: 0.6, life: 0.3, size: [0, 0.4, 0], power: 3 },
  ],
})
```
`count` is a burst, `rate` is per second: for half a second, or `seconds: 3`, or `loop: true` until `stop()`. `size`, `alpha`, `power`, `heat`, `wear` run over a particle's life: `2`, `[start, end]`, or `[[0, 1], [0.2, 3], [1, 0]]`. Without `power` clouds and drops take the light of the scene; with it they shine (1 white paper in the sun, 3 a strong glow, 6 and up burns white). Sprites: puff ball wisp flame · glow dot spark glint flare rays pillar bolt · burst ring wave slash arc cut swirl · drop splash bubble flake shard · star heart plus note skull zed arrow bang what rune hex square · orb cage, or a library flipbook (`./geco find --kind flipbook`). `mesh`: rock splinter metal glass ice gem coin leaf petal feather paper shell bone. All fields: `./geco docs FxLayerOptions`.

**Pitfalls**
- Start lasting effects once and keep what you get back. Do not call them on every step.
- For a wall, give `dir` (effects) or `normal` (decals): `const h = g.ray(from, dir); g.fx('hit_wall', h.point, { dir: h.normal })`.
- Damage belongs in your code or `g.explode`. Particles touch nothing.
- `g.hitstop` 0.05 to 0.12 is felt; more looks like a stutter.
- Thousands of particles are one draw call, but each texture of your own in `g.decal` is one more.
