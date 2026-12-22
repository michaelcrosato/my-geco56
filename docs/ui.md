# Interface: title, display, menus, dialogue
> A title over the live game, settings, pause and end panels come by themselves. You add `g.hud`, `g.say`, `g.menu`, `g.win`.

```ts
g.hud.bar('health', hero)                                  // or () => fuel / 100, or { value, max, icon: 'fuel', color, segments }
g.hud.count('coins', { value: () => coins, icon: 'coin' })  // or just () => coins
g.hud.goal('Relight the *three beacons*', () => `${lit} / 3`)
g.hud.timer('dawn', { from: 90, done: () => g.lose() })
g.win({ stars: 3, stats: { Coins: 40 }, best: { Time: g.time } })   // or g.lose({ text: 'The dark won.' })
```

## The title
```ts
game({ title: 'Hollowmere: The Last Lamplighter', tagline: 'Three beacons. One night.', look: 'storybook',
  menu: { levels: 12, inOrder: true, options: { difficulty: ['Easy', 'Normal', 'Hard'] }, howto: 'Press [dash] to slip past a blow.' }, play(g, { level }) { } })
```
| menu | |
|---|---|
| `levels` | how many, their names, or `[{ id, label, scene?, params? }]`; the scene gets `params.level`. Stars and records from `g.win` are kept and shown, `inOrder` opens them one by one, Next leads on |
| `modes` | `['Story', 'Endless']` or `[{ id, label, text, icon, scene?, params? }]` → `params.mode` |
| `options` | your own settings; read `g.option('difficulty')`. A choice may be `{ id, label, locked }` |
| `picks` | what each player chooses first, also skins and unlocks: `{ car: { label, items: [{ id, model, stats, locked }] } }` → `player.data.car` |
| `howto`, `credits` | extra lines |
| `words` | other words for the built-in ones: `{ play: 'Spielen' }`; a wrong name lists them all |

**Cards know the save**: `text`, `note` and `locked` of levels, modes, picks and choices may be functions: `locked: (save) => save.gems >= 5 ? false : 'Find 5 gems'`, `` note: (save) => `${save.rubies ?? 0} / 3` ``. `best: { Time: 24.6 }` keeps the level's record and shows it on the card (less is better for times, moves, tries …); `g.best('Time')` reads it.

With `players: { max: 4 }` Play opens a lobby where people join, each with their own device; `bots: true` fills the rest. Behind the title `g.demo` is true: bots play, and nothing is saved.

## Themes
The look picks one: natural, frost → `clean` · storybook → `storybook` · cinematic → `cinematic` · toon → `comic` · candy → `candy` · diorama → `craft` · neon → `neon` · horror → `horror` · noir → `noir` · dusty → `western` · scifi → `scifi` · dream, clay → `soft` · retro → `pixel` · blueprint → `tech`.
`theme: 'candy'` picks another. `theme: { accent: '#2f8f6b', paper: '#10231f', title: 'bangers' }` makes one your own: buttons, cards, lines and letters follow the two colours (`./geco find font`). `base: 'scifi'` starts from another.

## On the display (g.hud)
Places (`at`): `top-left top top-right left right bottom-left bottom bottom-right center`. Things stack there and keep clear of each other, notches and touch buttons.

`text(id, () => '…', …)`, `size: 'small' | 'big' | 'huge'` · `toast(text, { icon, kind: 'good' | 'warn' | 'bad' })` · `banner('Wave 3', 'Fliers incoming')` · `boss(entity)` · `prompt('Open', 'interact')`, `prompt(null)` · `crosshair('dot' | 'cross' | 'circle' | 'brackets')`, `hit(kill?)` · `slots(id, { items: () => [{ icon, count, cooldown }], selected })` · `html(id, '<b>…</b>', { at })` · `hide` `show` `remove(id)`

In the world: `marker(entity | place, { icon, label, distance })` → `{ remove() }` · `health(entity)` floats a bar over it when it is hurt · `popup(at, '-20', { color, crit })` · `minimap({ range, icons: { enemy: '#f44', chest: { icon: 'chest' } } })`

`player.hud` belongs to one player: their part of a split screen, or a corner.

## Asking and telling
```ts
await g.say(guard, 'Nobody gets past me. Press [attack] and try.')  // face, voice; waits for a press
g.say('Radio', 'Storm from the west.', { seconds: 4 })              // in passing, the game goes on
if (await g.ask('Open the gate?', ['Yes', 'No']) === 0) gate.open()

const id = await g.menu({ title: 'Blacksmith', money: coins, items: [
  { id: 'sword', label: 'Bronze sword', text: 'Twice the reach.', model: 'sword_bronze', cost: 40, stats: { Power: 0.8 } },
  { id: 'tonic', label: 'Red tonic', icon: 'potion', cost: 15 } ] })
if (id === 'tonic') { coins -= 15; hero.heal(40) }                  // null: they went back
```
The game waits while a menu is open (`live: true`: it goes on). `veil: 0` leaves the scene behind clear, `1` hides it. `items: ['North', 'South']` will do for plain choices. In all texts `*word*` stands out, `[jump]` is the button for that action, `:coin:` an icon.

## Icons
5,700 names, a thousand of them everyday words: `heart coin gem key sword shield star clock skull chest …` (`./geco find icon boat`). Only names in quotes in your code are packed.

## Mind
- Values that change are functions: `() => hero.hp`.
- The first `g.win` or `g.lose` decides; the panel changes the scene.
- Results of several players: `g.win({ title: 'Red wins!', scores: g.players })`.
- `g.menu({ player })` lets the others play on; without it everyone waits.
- Something else? `g.ui.panel(html, { title })` shows your HTML in the theme's frame; what has `data-f` can be chosen with every device and sends `'pick'`. `theme: { css }` adds rules. `scenes: { title(g) { … } }` or `menu: false` replaces the title.
