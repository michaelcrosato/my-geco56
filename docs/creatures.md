# Creatures
> `g.creature('fox', { pos: [2, 3] })` grows an animated animal, monster or mascot from one word. It answers to the same calls as a `g.character`.

```ts
const pet = g.creature('fox', { pos: [2, 3] })                             // alive at once: breathes, blinks, looks about
const hero = g.creature('panda', { pos: [0, 0], control: true, hp: 100 })  // played with the game's controls, camera follows
const foe = g.creature('slime', { pos: [6, 0], seed: 4, hp: 30, team: 'wild' })   // seed: another member of the kind
const odd = g.creature({ body: 'pear', eyes: 'big', eyeCount: 3, horns: 'ram', arms: 'long', color: 'teal' })
const newcomer = g.creature({ seed: 77 })                                  // nobody has seen this one; any number works
```
Grown in code: no download, any colour, one draw call for all of them.

## Kinds
**Animals** panda pig cat dog bear rabbit frog penguin chick cow fox koala tiger elephant sheep mouse monkey duck owl lion wolf horse deer raccoon squirrel hedgehog turtle giraffe unicorn dinosaur dragon · **small and wet** bee ladybug spider crab fish shark octopus bat · **monsters** slime ghost monster imp golem alien robot · **scary** shade stalker lurker · **things** mushroom cactus pumpkin snowman strawberry carrot egg

Each has a natural size; `tall: 2` sets metres. `color` recolours it and the rest follows; `colors: { main, second, belly, accent, eyes, horns }` sets them one by one. `hat`: crown party top wizard cap beanie cowboy viking halo bow flower chef helmet headphones.

Change anything on a kind, or combine from nothing: `body plan legs feet arms head neck snout nose ears horns antennae tail wings fins spikes tuft eyes eyeCount lids mouth teeth cheeks belly pattern material hat sizes extra`. `plan` is how it moves: biped quadruped hop fly float swim crawl. `material`: soft smooth fuzzy slimy metal glow stone. `sizes: { head: 1.3, arms: 1.5 }` multiplies parts. `lids: -0.8` looks mean.

## Playing and moving
With `control: true` these work if `controls` lists them: jump sprint dash roll attack heavy block. Numbers: `speed` (running), `walk`, `sprint`, `jump` (metres), `jumps: 2`, `strafe`, `mass`.

By itself it walks, gallops, hops or flies as fast as it really moves, paddles in deep water, flinches when hurt, and falls and vanishes when its `hp` run out.

| | |
|---|---|
| `move(dir, run?)` | on every step, or once; `move(null)` stops. `jump()`, `jumpUp(2)`, `dash({ dir })` |
| `await play(name, { at: [[0.3, fn]], loop, upper, seconds, speed })` | true when over, false if replaced. `stop()`. `rest = 'guard'` is what it does while it stands |
| `await strike({ damage, range, arc, push, move, hit })` | hits what is in front at the right moment, never its own `team`; gives the list, or false if not ready |
| `charge(0..1)` `blocking = true` `stun(1)` | winds up, 0 lets go · guards · sees stars |
| `look(target)` `expression('angry', seconds?)` `emote('cheer')` `say(text)` | face and feelings |
| `launch(velocity)` `ragdoll()` `push(v)` | knocked about |
| `resize(3)` `restyle({ color, hat })` `wear('crown')` `tint(color)` | changes while it lives |
| `hold('right', 'sword_bronze')` `socket('hat')` `part('head')` | carries models (right left back head), a place for three.js objects, a world position |

**Moves** swipe bite peck butt slam sting snap shoot heavy spin stomp kick guard block roar · hit hit_big dizzy die faint · cheer dance sad cry laugh angry scared love surprised think · wave talk yes no clap point bow salute · eat sleep sit crouch drive carry push pickup throw roll flip swim climb dig · appear vanish shake stretch sniff hop. Characters' names (`cast`, `chop`, `summon` …) work too. Your own: `moves: { nod: { dur: 0.6, c: { hp: '0 0 .4 .5 1 0' } } }`; channels are listed in engine/char/creature-moves.ts.

**Expressions** neutral happy joy sad angry furious surprised scared sleepy love dizzy dead star smug wink worried cheeky bored

`g.portrait('panda', { expression: 'joy', hat: 'crown' })` gives a picture for menus, as the `src` of an image.

**Events** `step` (surface) `jump` `land` (speed) `dash` `strike` (did it hit?) `hurt` `death`.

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
  c.update = () => { if (c.pos.y < -6) c.die() }
})
g.camera.follow(g.all('player'), 'group')
```

## Good to know
- `physics: 'ball'` has momentum: heavy ones shove light ones. `physics: 'none'` is a model you move yourself.
- Riders: `kart.attach(c, [0, 0.4, 0]); c.play('drive')`.
- Bosses: `tall: 4, speed: 1.5`, `expression('furious')`, `play('roar')`, then `strike({ move: 'heavy' })` or slam, spin, stomp.
- Looping moves such as `dance` run until `stop()`; do not await them.
- A new form takes about 30 ms, once: make unusual ones when the scene starts. Colours are free.
- `still()` gives a plain three.js mesh in its present pose.
