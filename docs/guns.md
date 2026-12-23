# First person: hands, guns, torch, fear, papers, hiding
> `camera: 'first'` with `hero.arm('pistol')` and `hero.torch()` gives arms with fingers round what they hold, a view with weight, a beam in the dark. Guns work in third person too.

```ts
game({ title: 'Dark Deck', look: 'horror', controls: ['fire', 'aim', 'reload', 'next', 'light', 'sprint', 'crouch', 'interact', 'journal', 'map'], play(g) {
  const hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', speed: 4, hp: 100 })
  hero.arm({ kind: 'pistol', ammo: 12, arms: { sleeve: '#4a5560', glove: '#26231f' } }); hero.torch({ battery: 180 })
  g.hide({ at: [3, 4], look: 'locker', rot: Math.PI })
  g.use(file, { label: 'Read', run: () => g.read({ title: 'Ward 6', look: 'report', text: 'He hears *everything*.', stamp: 'CONFIDENTIAL' }) })
  g.update(() => g.dread(1 - hero.dist(monster) / 10))
  hero.on('death', () => g.lose({ tip: 'Hide, and hold your breath.' }))
} })
```
## Guns
- **Kinds**: pistol revolver smg rifle shotgun sniper launcher laser plasma flame crossbow melee. Each sets damage, rate, magazine, spread, recoil, reload, zoom, sound and a built model; change any of them: `hero.arm({ kind: 'laser', damage: 30, color: '#66ff88', model: 'rifle_scifi_1' })`.
- **Any model fits the hand**: a gun's barrel points along +Z, a blade or tool stands along +Y, the grip at the origin; library weapons are made so. `hero.arm({ kind: 'melee', model: 'real_crowbar' })` is a tool that chops, `model: 'sword_1'` a blade that cuts from side to side.
- fire, aim, reload, next, prev, light and inspect work by themselves when they are in `controls`.
- `hero.gun` is the one in hand: `loaded, spare, give(12), reloading`. `hero.guns` are all of them.
- Shots make noise that creatures hear: `g.on('noise', (pos, loudness, by) => …)`. In dark looks one lights the whole room, thunders and leaves smoke and a hole; `hero.on('last_shot')`.
- `g.toss(hero, { look: 'bottle' | 'stone' | 'can' | 'flare' })` throws: it breaks, rolls or burns, and hunters go and look where it fell.
- HUD: `g.hud.crosshair('dot')`, `g.hud.text('ammo', { value: () => `${hero.gun.loaded} / ${hero.gun.spare}`, at: 'bottom-right' })`.

## Arms
Sleeves, gloves and skin come from the character played; `arms: { sleeve, glove, skin }` or `hero.sleeves({…})` changes them, `false` leaves sleeve or glove away. Without a gun the hands stay down and reach out for what is used; your own: `hero.reach(door, 'push')`, `'take'`, `'climb'`.

## Torch
`hero.torch({ power, range, cone, color, battery, dust })` returns `{ on, charge, toggle() }`. With `battery` (seconds) it shows a gauge, stutters below a fifth and goes out; `charge = 1` for a new one, `hero.on('torch_empty', …)`. It is held in the left hand, also beside a pistol; two-handed guns are then held with one.

## Hurt and afraid
- Low health shows by itself in first person and in the look horror: red edges, paler colours, heartbeat. `game({ pain: false })` turns it off.
- `g.dread(0..1, 'fear' | 'poison' | 'cold')` stays until you change it. All of it ends with healing, death, the end screen and the scene.
- Dying in first person falls to the floor and turns to the killer. Blows and checkpoints: docs horror. The end screen names it if it has a `name`; `g.lose({ by: 'the cold', tip: '…' })` says it yourself.

## Papers
`await g.read({ title, text, look, by, date, stamp, image, stained })`, look: letter, note, report, screen, photo, newspaper. The game stands still until it is put away (online it goes on). Any length: it turns in parts. What was read is in the journal: action `journal`, or `g.journal()`. `keep: false` leaves it out.
Action `map` (or `g.map()`) shows a `g.level` by itself: rooms seen, doors, locks with their keys, papers, hiding places, the goal.

## Hiding and leaning
- `const h = g.hide({ at, look: 'locker' | 'closet' | 'bed' | 'crate', rot })`, or your own thing: `g.hide({ model: wardrobe })`. Interact gets in and out; one looks out through slats, gaps or from under the bed. Inside nobody sees you, unless a hunter saw you step in, or stands before it and hears you breathe: then `hero.on('found', by => …)` and you are out. Holding sprint holds the breath, `h.breath` 0..1. `hero.hiding` says where.
- `controls: ['lean_left', 'lean_right']` lean round corners; shots start from there.
