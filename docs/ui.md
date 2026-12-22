# Interface: title, display, menus, dialogue
> A title over the live game, settings, pause and end panels come by themselves. You add `g.hud`, `g.say`, `g.menu`, `g.report`, `g.win`.

```ts
g.hud.bar('health', hero)                                  // or { value, max, icon, color, segments }
g.hud.count('coins', { value: () => coins, icon: 'coin' })
g.hud.goal('Light the *beacons*', { of: 'beacon', done: (b) => b.data.lit })   // signs on what is left, 1 / 3; or () => `${lit} / 3`
g.hud.hint('[jump] twice to glide')                         // a lesson: goes once jump was used, or { done: () => glided }
g.hud.timer('dawn', { from: 90, done: () => g.lose() })
g.win({ stars: 3, stats: { Coins: 40 }, best: { Time: g.time } })   // or g.lose({ text })
```

## The title
```ts
game({ title: 'Hollowmere: The Last Lamplighter', tagline: 'One night.', look: 'storybook',
  menu: { levels: 12, inOrder: true, options: { difficulty: ['Easy', 'Hard'] }, howto: 'Press [dash] to slip past a blow.' }, play(g, { level }) { } })
```
| menu | |
|---|---|
| `levels` | how many, names, or `[{ id, label, facts?, scene?, params? }]` → `params.level`. Stars and records are kept and shown |
| `modes` | `['Story', 'Endless']` or `[{ id, label, text, icon, scene?, params? }]` → `params.mode` |
| `options` | your own settings; read `g.option('difficulty')` |
| `picks` | what each player chooses first: `{ car: { label, items: [{ id, model, stats, locked }] } }` → `player.data.car` |
| `items` | your own title buttons: `[{ id: 'coats', label: 'Paint box', icon: 'palette', run: (g) => g.shop({ … }) }]`; menus and `g.save` work there |
| `howto`, `credits` | extra lines |
| `words` | instead of the built-in ones: `{ play: 'Spielen' }`; a wrong name lists them all |

**Cards know the save**: `text`, `note`, `locked` and facts may be functions: `locked: (save) => save.gems >= 5 ? false : 'Find 5 gems'`, `` facts: { Star: '0:48', Gems: (save) => `${save.gems} / 3` } ``. `best: { Time: 24.6 }` in `g.win` keeps the record and shows it there (less is better for times, moves …); `g.best('Time')` reads it.

`players: { max: 4 }`: Play opens a lobby; `bots: true` fills it. Behind the title `g.demo` is true and nothing is saved.

## Themes
The look picks one; `theme: 'candy'` another (`clean storybook cinematic comic candy craft neon horror noir western scifi soft pixel tech`); `theme: { base: 'scifi', accent: '#2f8f6b', paper: '#10231f', title: 'bangers' }` makes one your own (`./geco find font`).

## On the display (g.hud)
Places (`at`): `top-left top top-right left right bottom-left bottom bottom-right center`. Things stack there; messages and signs keep clear.

`text(id, { value: () => '…', at: 'top', size: 'small' | 'big' | 'huge' })` · `toast(text, { icon, kind: 'good' | 'warn' | 'bad' })` · `banner('Wave 3', 'Fliers incoming')`, big for a second, then a strip; `await banner('Gorm', 'He wakes', { hold: true })` stops the game for a boss · `boss(entity)` · `prompt('Open', 'interact')`, `prompt(null)` · `crosshair('dot')`, `hit(kill?)` · `slots(id, { items: () => [{ icon, count, cooldown }], selected })` · `html(id, '<b>…</b>', { at })`, on a dark plate unless `plate: false` · `hide` `show` `remove(id)`

In the world: `marker(entity | place, { icon, label, distance })` → `{ remove() }` · `health(entity)`, by itself when hurt · `popup(at, '-20', { color, crit })` · `minimap({ range, icons: { enemy: '#f44', chest: { icon: 'chest' } } })`

`player.hud` is one player's: their part of a split screen, or a corner.

## Asking and telling
```ts
await g.say(guard, 'Nobody gets past me.')              // waits for a press
g.say('Radio', 'Storm from the west.', { seconds: 4 })  // in passing
if (await g.ask('Open the gate?', ['Yes', 'No']) === 0) gate.open()
const id = await g.menu({ title: 'Blacksmith', money: coins, items: [
  { id: 'sword', label: 'Bronze sword', model: 'sword_bronze', cost: 40, stats: { Power: 0.8 } },
  { id: 'tonic', label: 'Red tonic', icon: 'potion', cost: 15 } ] })
if (id === 'tonic') { coins -= 15; hero.heal(40) }                  // null: they went back
await g.shop({ keep: 'coat', money: 'gems', items: [{ id: 'red', model: 'fox' }, { id: 'gold', model: () => fox('gold'), cost: 20 }] })   // bought once, worn: g.save.coat ?? 'red'
await g.report({ title: 'Spring 3', next: 'Good morning', rows: [{ icon: 'carrot', label: 'Harvested', value: 12, kind: 'good' }, { label: 'Earned', value: 140, kind: 'total' }] })   // counts up row by row
```
The game waits meanwhile (`live: true`: it goes on). `veil: 0` leaves the scene clear. `items: ['North', 'South']` will do. In all texts `*word*` stands out, `[jump]` and `[move]` are the buttons, `:coin:` an icon.

Icons: 5,700 names, `heart coin gem key …` (`./geco find --kind icon boat, bell`). Only names in quotes in your code are packed.

## Mind
- The first `g.win` or `g.lose` decides.
- `popup`, `toast` and `g.fx` on the change, not on every step; `hint` and `goal` may be called on every step.
- Several players: `g.win({ title: 'Red wins!', scores: g.players })`; `g.menu({ player })` lets the others play on.
- `g.ui.panel(html, { title })`: your HTML in the theme's frame; what has `data-f` can be chosen and sends `'pick'`. `theme: { css }` adds rules. `scenes: { title(g) { … } }` or `menu: false` replaces the title.
