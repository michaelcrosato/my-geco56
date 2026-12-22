# Controls
> List what the player can do in `controls`, read `g.input` in update code. Every device then works, with prompts, help, pause and changeable keys.

```ts
game({ title: 'Duel', controls: { attack: true, jump: true, dash: true }, play(g) {
  g.plane({ size: 60, mat: 'olive' })
  const hero = g.capsule({ pos: [0, 0.8, 0], body: 'kinematic' }); g.camera.follow(hero, 'third')
  g.update((dt) => { const i = g.input; hero.pos.addScaledVector(i.dir, 6 * dt); if (i.pressed('attack')) hero.scale.y = 1.2 })
} })
```
`g.character(…, { control: true })` and vehicles read this for you.

**Names that need only `true`:** attack heavy punch kick shove slam melee · fire aim shoot throw grenade cast reload · jump roll dash slide sprint crouch rise dive up down · block hide heal lock light · interact grab drop place item special next prev swap skill1 … skill4 · gas brake drift boost honk lookback · build sell upgrade rotate undo speed skip · map inventory view taunt hint · confirm cancel ready restart pass. Synonyms such as dodge, use, run, sneak, shield, push and bomb work too. Each brings key, controller button, touch button and label. Clashes sort themselves out.

**Your own, or a change:** `controls: { fireball: { label: 'Fireball', icon: 'fireball', key: 'Q', pad: 'y' }, attack: { label: 'Bite' } }`. Fields: `./geco docs ActionOptions`. Escape and Start always pause.

## Reading

| | |
|---|---|
| `i.dir` | where to walk in the world: the stick turned by the camera, length 0..1 |
| `i.move` | the raw stick: `x` right, `y` forward |
| `i.pressed(a)` `i.released(a)` `i.down(a)` | on this step, on this step, now |
| `i.pressed(a, 0.12)` | also when pressed a little early: for jumps and combos |
| `i.held(a)` `i.value(a)` | seconds; 0..1 for triggers |
| `i.yaw` `i.pitch` `i.look` | where they look; how far the view turned on this step |
| `i.pointer` | see below |
| `i.rumble(0.6, 0.2)` | shakes the controller or phone |

## The camera decides what looking means

- `'third'`, `'first'`: mouse, right stick or right thumb turn the view. `pointer.ground` is where the crosshair meets the world, `pointer.over` the entity there.
- `'top'`, `'iso'`: they aim around the hero. For twin-stick shooting: `if (p.active) hero.face(p.ground); else if (i.dir.lengthSq()) hero.face(hero.pos.clone().add(i.dir))`.
- `controls: { tapToWalk: true, … }`, for `'iso'`, `'top'` and `'side'`: a tap or click walks there, uses a thing, attacks a foe. Stick and keys go on working; attack moves from the mouse to a key.
- `controls: { pointer: true }`: point, tap, drag, pinch. No stick on touch. Controllers and remotes get a cursor, unless your code reads `i.move` to step from thing to thing, as `g.grid` and `g.picker` do; then `confirm` chooses.
- `'side'`: two-way pad, A D in hints; with your own camera `controls: { move: 'sideways' }`.
- `{ move: false, look: false, jump: true }`: on touch the whole screen is the button.

## Pointing: strategy, puzzles, boards

```ts
game({ title: 'Towers', controls: { pointer: true, speed: true }, play(g) {
  g.plane({ size: 60, mat: 'olive' }); for (const x of [-6, 0, 6]) g.cylinder({ pos: [x, 0.1, 0], r: 1.4, h: 0.2, mat: 'tan', tag: 'pad' })
  g.camera.follow([0, 0, 0], { mode: 'iso', pan: true, zoom: [20, 60], bounds: [-20, -20, 20, 20] }) // drag, pinch, wheel, keys, edges
  g.on('click', 'pad', (pad) => { pad.data.tower ??= g.cylinder({ pos: [pad.pos.x, 1.2, pad.pos.z], r: 0.8, h: 2 }) })
} })
```
`g.on('click', tag, fn)` hears taps, also near misses of a finger. `i.pointer` has `x y` (0..1), `ground`, `over`, `active`, `down`, `pressed`, `released`, `tap`, `alt` (right click, long touch), `dragX dragY`, `zoom`, `turn`. When a drag is yours, say so, and the map stays still:
```ts
if (p.pressed && p.over?.is('piece')) { held = p.over; p.taken = true }
if (p.released) held = undefined; if (held) held.pos.copy(p.ground)
```

## Several players at one machine

```ts
game({ title: 'Couch', controls: ['jump'], players: { min: 1, max: 4, bots: true }, play(g) {
  g.cylinder({ pos: [0, -0.5, 0], r: 12, h: 1, mat: 'tan' })
  for (const p of g.players) {
    const e = p.entity = g.ball({ pos: [p.index * 3 - 4, 1, 0], r: 0.8, mat: p.color, body: 'dynamic', tag: 'ball' })
    if (p.bot) p.think = () => p.input.set({ dir: e.dirTo([0, 0]), press: g.chance(0.01) ? ['jump'] : [] })
    e.update = () => { e.vel.addScaledVector(p.input.dir, 0.4); if (p.input.pressed('jump') && e.pos.y < 0.9) e.vel.y = 8 }
  }
  g.camera.follow(g.all('ball'), 'group')
} })
```
The lobby hands out controllers and keyboard halves. With `split: true` everyone has their own view, `p.camera`. `g.input` is only the first player's.

## Touch buttons and prompts

- `g.inputs.button('interact', { show: near, label: 'Open' })`, `g.inputs.button('skill1', { ready: 0.4, count: 3 })`.
- `controls: { potion: { touch: false } }`: your HUD has a button for it.
- `g.glyph('interact')` is HTML for the key or button in use.

## Playing by code

`g.input.set({ dir: { x: 0, z: 1 }, hold: ['sprint'], press: ['jump'], yaw: 0 })`, `g.input.set({ point: tower, tap: true })`. `press` and `tap` last one step, the rest stays.

## Pitfalls

- Read input in `g.update`: a press lasts one step.
- Walk by `dir`, not `move`, or the camera is ignored.
- Do not listen to `keydown` or `pointerdown` yourself: bots and online players would go unheard.
- Your own overlay: `const close = g.inputs.menu(null, { inside: element })` lets every device use its buttons and stops the game from hearing.
