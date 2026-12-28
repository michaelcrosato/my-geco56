# First person: hands, guns, torch, fear, papers, hiding
> `camera: 'first'` with `hero.arm('pistol')` and `hero.torch()` gives hands, a view with weight, a beam in the dark.

```ts
import { game } from 'geco'
game({ title: 'Dark Deck', look: 'horror', controls: ['fire', 'aim', 'reload', 'light', 'sprint', 'interact', 'journal', 'map'], play(g) {
  const l = g.level(`
#########
#...#...#
#...+...#
#...#...#
#########`, { style: 'bunker' })
  const hero = g.character('soldier_m', { pos: l.at(1, 1), control: true, camera: 'first', speed: 4, hp: 100 })
  hero.arm({ kind: 'pistol', ammo: 12 }); hero.torch({ battery: 180 })
  const it = g.character('real_gaunt', { pos: l.at(6, 2), hp: 80, team: 'foe', tag: 'enemy', brain: 'melee' })
  g.hide({ at: l.at(3, 3), look: 'locker' })
  g.paper({ at: l.at(2, 1), title: 'Ward 6', text: 'He hears *everything*.' })
  g.update(() => g.dread(1 - hero.dist(it) / 10)); hero.on('death', () => g.lose({ tip: 'Hide, and hold your breath.' }))
} })
```
## Guns
- **Kinds**: pistol revolver smg rifle shotgun sniper launcher laser plasma flame crossbow melee. Change any value: `hero.arm({ kind: 'laser', damage: 30, color: '#66ff88', model: 'rifle_scifi_1' })`.
- **Any model fits the hand**: a gun's barrel points along +Z, a blade or tool stands along +Y, the grip at the origin. `hero.arm({ kind: 'melee', model: 'real_crowbar' })` chops, `model: 'sword_1'` cuts.
- Scope, silencer, lamp: `fit: (gun) => { const p = g.assets.model('silencer_1').root.clone(); p.position.set(0, 0.045, 0.5); gun.add(p) }`, barrel along +Z; `zoom: 3` looks closer.
- fire, aim, reload, next, light, inspect only need to be in `controls`.
- `hero.gun`: `loaded, spare, give(12), reloading`; `hero.guns` all; `hero.on('last_shot')`.
- `g.toss(hero, { look: 'bottle' | 'stone' | 'can' | 'flare' })`: hunters go and look where it fell.
- Rounds and a dot to aim with show by themselves in dark looks; elsewhere `g.hud.crosshair('dot')`, `g.hud.count('ammo', { value: () => hero.gun.loaded, max: () => hero.gun.spare })`.

## Arms
They match the character, or `arms: { sleeve, glove, skin }`, `hero.sleeves({…})`. A reach of your own: `hero.reach(door, 'push' | 'take' | 'climb')`.

## Torch
`hero.torch({ power, range, cone, color, battery, dust })` returns `{ on, charge, toggle() }`. With `battery` (seconds) it has a gauge, stutters below a fifth and goes out; `charge = 1` for a new one, `hero.on('torch_empty', …)`.

## Hurt and afraid
- Low health shows by itself (`game({ pain: false })`: not).
- `g.dread(0..1, 'fear' | 'poison' | 'cold')` stays until you change it. `game({ dread: true })`: it follows the hunters.
- The end screen names who has a `name`; else `g.lose({ by: 'the cold', tip: '…' })`.

## Papers
`g.paper({ at, title, text, look, by, date, stamp, image, stained, then })` lies there, glints until it is read; `await g.read({…})` shows one at once. look: letter, note, report, screen, photo, newspaper; or `model: 'real_…'`, a thing turned before the eyes. Action `journal` shows all (`keep: false`: not), action `map` the `g.level`: rooms seen, doors, locks, papers, the goal.

## Hiding and leaning
- `const h = g.hide({ at, look: 'locker' | 'closet' | 'bed' | 'crate' })` goes to the nearest wall (`rot`: exactly there), or your own thing: `g.hide({ model: wardrobe })`. Interact gets in and out. Nobody sees you there, unless a hunter saw you step in or hears you breathe (hold sprint: `h.breath` 0..1): `hero.on('found', by => …)`.
- `controls: ['lean_left', 'lean_right']` lean round corners.
