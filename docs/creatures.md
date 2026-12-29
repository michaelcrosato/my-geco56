# Creatures
> `g.creature('fox', { pos: [2, 3] })` grows an animated animal, monster or mascot from one word. It answers to the calls of a `g.character`.

```ts
const pet = g.creature('fox', { pos: [2, 3] })                             // breathes, blinks, looks about
const hero = g.creature('panda', { pos: [0, 0], control: true, hp: 100 })  // played, the camera follows
const foe = g.creature('slime', { pos: [6, 0], seed: 4, hp: 30, team: 'wild' })   // seed: another member of the kind
const odd = g.creature({ body: 'pear', eyes: 'big', eyeCount: 3, horns: 'ram', arms: 'long', color: 'teal' })
const newcomer = g.creature({ seed: 77 })                                  // any number: somebody new
```
One draw call.

## Kinds
**Animals** panda pig cat dog bear rabbit frog penguin chick cow fox koala tiger elephant sheep mouse monkey duck owl lion wolf horse deer raccoon squirrel hedgehog turtle giraffe unicorn dinosaur dragon · **small and wet** bee ladybug spider crab fish shark octopus bat · **monsters** slime ghost monster imp golem alien robot · **scary** shade stalker lurker · **things** mushroom cactus pumpkin snowman strawberry carrot egg

Ask for another (zebra, goblin, whale …) and the error gives you its recipe. Each has a natural size; `tall: 2` sets metres. `color` recolours it and the rest follows; `colors: { main, second, belly, accent, eyes, horns, hat }` sets them one by one. `hat`: crown party top wizard cap beanie cowboy viking halo bow flower chef helmet headphones.

Change anything on a kind, or combine from nothing: `body plan legs feet arms head neck snout nose ears horns antennae tail wings fins spikes tuft eyes eyeCount lids mouth teeth cheeks belly pattern material hat sizes extra`. `plan`: biped quadruped hop fly float swim crawl. `material`: soft smooth fuzzy slimy metal glow stone. `sizes: { head: 1.3, arms: 1.5 }` multiplies parts.

## Playing and moving
With `control: true` these work if `controls` lists them: jump sprint dash roll attack heavy block. Numbers: `speed` (running), `walk`, `sprint`, `jump` (metres), `jumps: 2`, `strafe`, `mass`. `skills`, ladders, ropes: docs heroes.

By itself it walks, gallops, hops or flies as fast as it moves, paddles in deep water and gets out over edges up to its own height, flinches, and falls and vanishes at 0 `hp`.

| | |
|---|---|
| `move(dir, run?)` | every step, or once; `move(null)` stops. `jump()`, `jumpUp(2)`, `dash({ dir })` |
| `await play(name, { at: [[0.3, fn]], loop, upper, seconds, speed })` | true when over, false if replaced. `stop()`. `rest = 'guard'` is what it does while it stands |
| `await strike({ damage, range, arc, push, move, hit })` | hits what is in front, never its own `team`; gives the list, or false if not ready |
| `await reach(place, { limb, warn, damage, size, seconds })` | a giant's arm, paw, tail, neck or tentacle comes down there, however far, after a mark; while it lies there (`reaching.down`) swords hit it |
| `charge(0..1)` `blocking = true` `stun(1)` | winds up · guards · sees stars, `rooted` seconds are left |
| `look(target)` `expression('angry', seconds?)` `emote('cheer')` `say(text)` | face and feelings |
| `launch(velocity)` `ragdoll()` `push(v)` | knocked about |
| `resize(3)` `restyle({ color, hat })` `wear('crown')` `tint(color)` | changes while it lives |
| `hold('right', 'sword_bronze')` `socket('hat')` `part('mouth')` | carries models (right left back head), takes three.js objects, tells a place |

**Moves** swipe bite peck butt slam sting snap shoot heavy spin stomp kick guard block roar · hit hit_big dizzy die faint · cheer dance sad cry laugh angry scared love surprised think · wave talk yes no clap point bow salute · eat sleep sit crouch drive carry push pickup throw roll flip swim climb dig · appear vanish shake stretch sniff hop. Your own: `moves: { nod: { dur: 0.6, c: { hp: '0 0 .4 .5 1 0' } } }`, see engine/char/creature-moves.ts.

**Expressions** neutral happy joy sad angry furious surprised scared sleepy love dizzy dead star smug wink worried cheeky bored

`g.portrait('panda', { expression: 'joy', hat: 'crown' })` is a picture, for the `src` of an image.

**Events** `step` (surface) `jump` `land` (speed) `dash` `strike` (hit?) `hurt` `death`.

## Enemies
```ts
for (let i = 0; i < 6; i++) {
  const e = g.creature('imp', { pos: [g.range(-9, 9), 8], seed: i, hp: 30, team: 'foes', tag: 'enemy' })
  e.update = () => {
    if (!hero.alive || e.rooted > 0) return
    e.look(hero)
    if (e.dist(hero) > 1.6) e.move(e.dirTo(hero))
    else { e.move(null); e.strike({ damage: 8 }) }
  }
}
```

## A bumping game
```ts
g.cylinder({ pos: [0, -0.5, 0], r: 8, h: 1, mat: '#f2d9a0' })
g.players.forEach((p, i) => {
  const kinds = ['panda', 'pig', 'penguin', 'frog'] as const, a = i * 1.57
  const c = g.creature(kinds[i], { pos: [Math.sin(a) * 5, Math.cos(a) * 5], physics: 'ball', mass: 60, control: p, camera: false })
  c.on('impact', (hit: any) => { if (hit.speed > 5) g.shake(0.2) })
})
g.camera.follow(g.all('player'), 'group')
```
`physics: 'ball'`: it slides on with its swing and shoves others by mass and speed. The `dash` action adds 2.3 times `speed` at once; `impact` tells the speed of a bump. `c.vel` may be changed freely, `c.push(v)` adds to it.
A shove by rules of your own: leave out `control`, and in its `update` call `c.move(p.input.dir, true)` and `if (p.input.pressed('dash')) c.dash({ dir: p.input.dir, speed: 12 })`. Rounds, falling off, winning: docs match.

## Good to know
- Realistic horror (`real_gaunt`, `real_stilt` …, 14 with moves, voices and falls of their own): `g.character`, docs horror.
- `physics: 'ball'` has momentum, `physics: 'none'` is a model you move yourself. It stands on ground close below and holds on to edges beside it (giants: `play('hang')`).
- Riders: `kart.attach(c, [0, 0.4, 0])`.
- Bosses: `tall: 4, speed: 1.5`, `expression('furious')`, `play('roar')`, `strike({ move: 'heavy' })`. Behind the stage: `tall: 9, physics: 'none'` and `await boss.reach(hero)`.
- Never await looping moves (`dance`).
- A new form takes 30 ms, once: make unusual ones when the scene starts.
