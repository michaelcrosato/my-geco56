# Effects
> `g.fx('explosion', pos)` plays an effect with its sparks, smoke, light, sound and camera shake. `{ scale, color }` changes it. Only `g.explode` touches the rules.

```ts
g.fx('hit', enemy)                                   // on the side of it that the camera sees
g.fx('explosion', [4, 0, 2], { scale: 2 })
g.fx('muzzle', gunTip, { dir: hero.forward })        // the way it goes
const fire = g.fx('fire', [0, 1, 0], { on: torch })  // follows it
fire.stop()                                          // those marked ∞ run until stop(), or give seconds
g.fx('coins', chest, { to: hero })                   // they fly to the hero at the end
```
Options: `scale` `color` (the others follow) `dir` `on` `to` `amount` `seconds` `roll` (tilts sword arcs) `sfx` `shake` `light`; false switches the last three off.

| | |
|---|---|
| Blasts | explosion explosion_small explosion_huge explosion_magic shockwave pulse slam crack emp lightning |
| Fire, smoke | fire∞ torch∞ flare∞ bonfire∞ burn∞ flamethrower∞ fireball∞ embers∞ smoke∞ steam∞ puff singe smoulder |
| Hits | hit hit_slash hit_blunt hit_crit blow blow_big hit_magic hit_spark hit_wall block parry sparks blood goo swing |
| Realistic bodies | wound_dark wound_ice wound_ash wound_dust pool thud |
| Guns, engines | muzzle gun_smoke shell hit_laser∞ boost∞ jet∞ exhaust∞ skid∞ |
| Ground | dust land step push dash debris dig till sow pluck crumbs squelch skate |
| Water | splash plunge spray bow ripple drip trickle shower∞ paddle bubbles∞ wake∞ fountain∞ |
| Air around | leaves∞ petals∞ snow∞ motes∞ fireflies∞ mist∞ wind∞ gust spin feathers |
| Joy | confetti fireworks coins gems sparkle stars hearts notes∞ |
| Magic | magic heal levelup buff debuff holy frost teleport summon portal∞ aura∞ shield∞ charge∞ vortex∞ poison∞ freeze∞ |
| Signs | alert question sleep∞ dizzy∞ glitch pickup appear vanish loot∞ |

Cartoon looks draw them hard-edged, friendly ones without blood.

**Nobody gets lost in them**: no smoke or explosion hides the hero, nor an enemy near him. Both are seen through every effect; `g.render.pipeline.post.clear` says how much (0.6; 0 lets it hide them). Near an eye they fade. Smoke meant to hide is `g.mist`: guards and bots know it too.

**Around it**
```ts
g.explode(pos, { r: 5, damage: 40, push: 12, from: hero })        // effect, damage that falls off, push; returns who was hit
g.trail(arrow, { color: 'gold', width: 0.2 })                     // kinds: glow slash swing smoke tyre wind solid
g.trail(sword, { from: [0, 0.2, 0], to: [0, 1.1, 0] })            // arc of a blade: strike() draws it by itself
g.beam(tower, enemy, { kind: 'lightning' })                       // laser lightning flow tracer; seconds: 0 keeps it
g.decal('scorch', pos, { size: 3, seconds: 20 })                  // scorch crack splat pool foot paw claw hole blob · glowing: ring circle target halo rune arrow … · any texture
g.ghost(hero, { color: 'cyan', count: 5 })                        // after-images for a dash
g.shockwave(pos, { r: 6 })                                        // bends the air
const light = g.fx.beacon(shrine, { color: 'gold', tall: 120 })   // a pillar of light, seen from far away until light.stop()
g.shake(0.4, pos); g.flash('white', 0.5, 0.2); g.hitstop(0.08) /* above 0.12 it stutters */; g.slowmo(0.3, 0.8); g.rush(0.7, 1)
```

**Warn before a big attack**, then strike whoever stayed. Its rim says where, the front in it when, and `damage` how much: amber, red, teeth, a skull on what would kill. Brains do it by themselves.
```ts
async function pound(boss: any) {
  const t = g.telegraph({ shape: 'circle', at: boss.pos, size: 4, seconds: 1.1, damage: 25 })   // from: boss lets bots step out of it · cone: size, angle, dir · line: size [w, length], dir · ring: size, hole
  await t
  g.fx('slam', boss.pos, { scale: 1.4 }); g.hitstop(0.06)
  for (const p of t.inside('player')) p.hurt(t.damage, { from: boss, push: 9 })
}
```

**Your own effect** is a list of layers:
```ts
const blue = g.fx.recipe('explosion'); blue.color = '#3aa8ff'; g.fx.define('plasma', blue)
g.fx.define('honey', {
  color: '#ffb01c', sfx: 'splat', light: { power: 1, seconds: 0.2 },
  layers: [
    { sprite: 'splash', count: 4, life: 0.25, size: [0.3, 1.2], wear: [0, 1] },
    { sprite: 'drop', count: 9, turn: 'along', speed: [2, 5], lift: 2, gravity: 15, size: 0.09, land: { decal: 'splat', size: 0.4, life: 8 } },
    { swarm: 'drop', count: 200, speed: [1, 5], land: 'stain', life: [4, 8] },
  ],
})
```
`count` is a burst, `rate` is per second: for half a second, or `seconds: 3`, or `loop: true` until `stop()`. `size`, `alpha`, `power`, `heat`, `wear` run over a particle's life: `2`, `[start, end]`, or `[[0, 1], [0.2, 3], [1, 0]]`. Without `power` clouds and drops take the light of the scene; with it they shine (1 paper in the sun, 3 a strong glow). All pictures, pieces and fields: `./geco docs FxLayerOptions`. Dust thrown into shallow water becomes a splash by itself; for yours say `wet: ['splash', 0.5]`.

**By the thousand**: `swarm` in place of `sprite` makes small bits that bounce off, lie on or burst on whatever is seen and whirl up behind whoever runs by; the graphics card moves them: `{ swarm: 'leaf', rate: 40, shape: 'box', r: 6, h: 5 }`. Kinds: `spark drop rain dust shard snow leaf petal paper`, or any sprite. Say `count` or `rate`, `bounce`, `land` ('lie' 'ring' 'stain' 'gone'), `swirl`, `wind`. Weak devices show a tenth.

**Pitfalls**
- Start lasting effects once, not on every step.
- Blasts leave their own scorch mark: add none.
- For a wall, give `dir` (effects) or `normal` (decals): `const h = g.ray(from, dir); g.fx('hit_wall', h.point, { dir: h.normal })`.
- Each texture of your own in `g.decal` is a draw call more.
