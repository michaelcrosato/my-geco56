# Creatures

```ts
const pet = g.creature('fox', { pos: [2, 3] })                          // alive at once: breathes, blinks, looks about
const hero = g.creature('panda', { pos: [0, 0], control: true })        // played with the usual controls, camera follows
const foe = g.creature('slime', { pos: [6, 0], seed: 4, hp: 30, team: 'wild' })   // seed: another member of the kind
const odd = g.creature({ body: 'pear', eyes: 'big', eyeCount: 3, horns: 'ram', arms: 'long', color: 'teal' })
const new_ = g.creature({ seed: 77 })                                   // a creature nobody has seen; any number works
```
Grown in code: no download, any colour, one draw call for all of them.

## Kinds
**Animals** panda pig cat dog bear rabbit frog penguin chick cow fox koala tiger elephant sheep mouse monkey duck owl lion wolf horse deer raccoon squirrel hedgehog turtle giraffe unicorn dinosaur dragon · **small and wet** bee ladybug spider crab fish shark octopus bat · **monsters** slime ghost monster imp golem alien robot · **scary** shade stalker lurker · **things** mushroom cactus pumpkin snowman strawberry carrot egg

Each has a natural size; `tall: 2` sets metres. `color` recolours it and the rest follows; `colors: { main, second, belly, accent, eyes, horns }` sets them one by one. `hat`: crown party top wizard cap beanie cowboy viking halo bow flower chef helmet headphones.

Change anything on a kind, or combine from nothing: `body plan legs feet arms head neck snout nose ears horns antennae tail wings fins spikes tuft eyes eyeCount lids mouth teeth cheeks belly pattern material hat sizes extra`. `plan` is how it moves: biped quadruped hop fly float swim crawl. `material`: soft smooth fuzzy slimy metal glow stone. `sizes: { head: 1.3, arms: 1.5 }` multiplies parts. `lids: -0.8` looks mean.

## What it does by itself
Walks, gallops, hops, flies or swims at the speed it really moves, plants its feet, leans, lands, paddles in deep water, turns to where it goes, flinches when hurt, falls and vanishes when its `hp` run out.

## What you tell it
| | |
|---|---|
| `move(dir, run?)` | every step, or once; `move(null)` stops. `jump()`, `dash(dir?)`, `facing = target` to strafe |
| `await play(name, { at: [[0.3, fn]], loop, upper, speed })` | true when over, false if replaced. `stop()` |
| `await strike({ power, range, push, move })` | its own attack; hurts what is in front at the right moment, never its own `team`; gives the list it hit |
| `charge(0..1)` | winds up, trembling; 0 lets go |
| `lookAt(target)` · `expression('angry', seconds?)` · `emote('cheer')` · `talk(seconds)` · `say(text)` | face and feelings |
| `launch(velocity)` · `ragdoll()` · `push(v)` | knocked about |
| `resize(3)` · `restyle({ color, hat })` · `wear('crown')` · `tint(color)` | change it while it lives |
| `hold('right', 'sword_iron')` · `socket('hat')` | carries models; sockets: right left back hat face neck |

**Moves** swipe bite peck butt slam sting snap shoot heavy spin stomp kick block roar · hit hit_big dizzy die faint · cheer dance sad cry laugh angry scared love surprised think · wave talk yes no clap point bow salute · eat sleep sit drive carry push pickup throw roll flip swim climb dig · appear vanish shake stretch sniff hop. `play('run')` runs on the spot. Your own: `moves: { nod: { dur: 0.6, c: { hp: '0 0 .4 .5 1 0' } } }` (channels are listed in engine/char/creature-moves.ts).

**Expressions** neutral happy joy sad angry furious surprised scared sleepy love dizzy dead star smug wink worried cheeky bored

`g.portrait('panda', { expression: 'joy', hat: 'crown' })` gives a picture for menus and speech boxes, ready for an image's `src`.

Events: `step`, `jump`, `land` ({ speed }), `dash`, `strike` (list), `hurt`, `death`. Read `speed run height r eye grounded acting made.kind`.

## Enemies
```ts
for (let i = 0; i < 6; i++) {
  const e = g.creature('imp', { pos: [g.range(-9, 9), 8], seed: i, hp: 30, team: 'foes', tag: 'enemy' })
  e.update = () => {
    if (e.acting || !hero.alive) return
    e.lookAt(hero)
    if (e.dist(hero) > 1.6) e.move(e.dirTo(hero), true)
    else { e.move(null); e.strike({ power: 8 }) }
  }
}
```

## A bumping game
`physics: 'ball'` gives weight and momentum: heavy ones shove light ones, and nobody stops at once.
```ts
const kinds = ['panda', 'pig', 'penguin', 'frog'] as const
g.cylinder({ pos: [0, -0.5, 0], r: 8, h: 1, mat: '#f2d9a0' })
g.players.forEach((p, i) => {
  const c = g.creature(kinds[i], { pos: [Math.sin(i * 1.57) * 5, Math.cos(i * 1.57) * 5], physics: 'ball', mass: 60, control: p, camera: false })
  c.on('impact', () => g.camera.shake(0.2))
  c.update = () => { if (c.pos.y < -6) c.die() }
})
g.camera.follow(g.all('player'), 'group')
```

## Good to know
- Make bosses bigger and slower: `tall: 4, speed: 1.2`, `expression('furious')`, `play('roar')`, then `strike({ move: 'heavy', range: 3 })` or `'slam'`, `'spin'`, `'stomp'`.
- `physics: 'none'` makes a model you move yourself: riders, statues, shop windows. For a driver: `kart.attach(c); c.play('drive')`.
- A new form takes about 30 ms, once; colours are free. Make unusual ones when the scene starts.
- Looping moves such as `dance` run until `stop()` or the next `play()`; do not await them.
- Fuzzy ones near the camera get real fur on strong devices, felt on others.
- `hold` and `socket` attach things; `still()` gives a plain three.js mesh in its present pose.
