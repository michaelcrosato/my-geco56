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

**Names that need only `true`:** attack heavy punch kick shove slam melee · fire aim shoot throw grenade flare cast reload · jump roll dash slide sprint crouch rise dive up down · block hide heal lock light battery · interact grab drop place item special next prev swap skill1 … skill4 · gas brake drift boost honk lookback · build sell upgrade rotate undo speed skip · map inventory view taunt hint · confirm cancel ready restart pass. Synonyms (dodge, use, run …) work too. Each brings its buttons and label. Clashes sort themselves out; two that you give one key yourself are named by `check` if both are listened to at once. Where one of them uses something near (`interact`), it comes first.

**`controls: ['hero']`** is all that a character does by itself, on every device: `jump` (A · Space · a button) `roll`, dive (B · Q, right mouse · a button) `crouch`, slide (LT · C · a tap, or a held thumb) `interact` (X · E · a button while there is something) `sprint` (RT as far as it is pulled · Shift · the stick over its rim) `walk`, tiptoe (half a stick · Z). `['hero', 'attack', 'aim', 'fire']`: these keep their places. `{ hero: true, roll: 'rb', crouch: false }` changes one and leaves one out. `'bag'` brings the buttons of `g.bag`, `'placing'` those of `g.placing` (page `bags`).

**Your own, or a change:** `controls: { fireball: { label: 'Fireball', icon: 'fireball', key: 'Q', pad: 'y' }, attack: { label: 'Bite' } }`. Fields: `./geco docs ActionOptions`. Escape and Start always pause.

## Reading

| | |
|---|---|
| `i.dir` | where to walk in the world: the stick turned by the camera, length 0..1 |
| `i.move` | the raw stick: `x` right, `y` forward |
| `i.pressed(a)` `i.released(a)` `i.down(a)` | on this step, on this step, now |
| `i.pressed(a, 0.12)` | also when pressed a little early: for jumps and combos |
| `i.held(a)` `i.value(a)` | seconds; 0..1 for triggers |
| `i.charge(a)` | 0..1: how far it is wound up, also on the step of letting go. Cooldowns, aiming: page `abilities` |
| `i.yaw` `i.pitch` `i.look` | where they look; how far the view turned on this step |
| `i.pointer` | see below |
| `i.rumble(0.6, 0.2)` | shakes the controller or phone. Light, triggers that push back, motion: `pads` |

## The camera decides what looking means

- `'third'`, `'first'`: mouse, right stick or right thumb turn the view; in third person a click of that stick, X or two taps put it behind the hero, unless the game uses them. `pointer.ground` is where the crosshair meets the world, `pointer.over` the entity there.
- `'top'`, `'iso'`: they aim around the hero. For twin-stick shooting: `if (p.active) hero.face(p.ground); else if (i.dir.lengthSq()) hero.face(hero.pos.clone().add(i.dir))`.
- `controls: { tapToWalk: true, … }`, for `'iso'`, `'top'` and `'side'`: a tap or click walks there, uses a thing, attacks a foe. Attack moves from the mouse to a key.
- `controls: { pointer: true }`: point, tap, drag, pinch. No stick on touch. Controllers get a cursor, unless your code reads `i.move` to step from thing to thing, as `g.grid` and `g.picker` do; then `confirm` chooses.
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
`g.on('click', tag, fn)` hears taps. `i.pointer` has `x y` (0..1), `ground`, `over`, `active`, `down`, `pressed`, `released`, `tap`, `alt` (right click, long touch), `dragX dragY`, `zoom`, `turn`. When a drag is yours, say so:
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
The lobby hands out controllers, halves of the keyboard (J joins) and of a touch screen (tap a free seat). On a phone Play begins at once where one may play alone and nothing is to be chosen; a button of the title leads to the seats. From a menu of your own: `await g.ui.seats()`. With `split: true` everyone has their own view, `p.camera`. `g.input` is only the first player's.

## Touch buttons

Five buttons stand round the thumb, two above the stick; the rest opens behind *More*. List what is needed most first. What does nothing just now is not there: jump and roll at the wheel, drift on foot, unless your code asks for them. With `hero` a tapped crouch ends by itself with a leap, a slide or a sprint.

- `g.inputs.button('interact', { show: near, label: 'Open' })`, `g.inputs.button('skill1', { ready: 0.4, count: 3 })`.
- `controls: { potion: { touch: false } }`: no button.
- `g.glyph('interact')`: HTML for the key or button in use.

## Playing by code

`g.input.set({ dir: { x: 0, z: 1 }, hold: ['sprint'], press: ['jump'], yaw: 0 })`, `{ point: tower, tap: true }`. `press` and `tap` last one step, the rest stays.

## Pitfalls

- Walk by `dir`, not `move`.
- Do not listen to `keydown` or `pointerdown` yourself: bots go unheard.
- Your own HTML menus: `g.ui.screen(html, { do })` lets every device use their buttons. `controls: false`: no listeners at all. Both: page `html`.
