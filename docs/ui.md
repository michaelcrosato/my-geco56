# Interface: title, display, menus, dialogue
> A title over the live game, settings, pause and end panels come by themselves. You add `g.hud`, `g.say`, `g.menu`, `g.win`.

All of it works with touch, mouse, keys, controllers and TV remotes, and has a face to match the look.

```ts
g.hud.bar('health', hero)                                                     // an entity, or { value: () => fuel, max: 100, icon: 'fuel' }
g.hud.count('coins', { value: () => coins, icon: 'coin' })
g.hud.goal('Relight the *three beacons*', () => `${lit} / 3`)
g.win({ stars: 3, stats: { Time: '1:23', Coins: 40 } })                       // or g.lose({ text: 'The dark won.' })
```

## Themes
The look picks one: natural, frost → `clean` · storybook → `storybook` · cinematic → `cinematic` · toon → `comic` · candy → `candy` · diorama → `craft` · neon → `neon` · horror → `horror` · noir → `noir` · dusty → `western` · scifi → `scifi` · dream, clay → `soft` · retro → `pixel` · blueprint → `tech`.
`theme: 'candy'` picks another, `theme: { accent: '#2f8f6b', title: 'bangers' }` changes one (`./geco find font`).

## The title screen
`game({ title, tagline, menu: { … } })`. "Name: second part" sets the second part small.

| menu | |
|---|---|
| `modes` | `[{ id, label, text, icon, scene?, params? }]`; up to three stand on the title itself |
| `levels`, `inOrder` | `[{ id, label }]`; the scene gets `params.level`. Stars from `g.win` are kept, `inOrder` opens them one by one, Next leads on |
| `options` | your own settings; read `g.option('difficulty')` |
| `picks` | what each player chooses first, with 3D models: `{ car: { label, items } }` → `player.data.car` |
| `howto`, `credits` | extra lines |
| `words` | other words for the built-in ones: `{ play: 'Spielen' }`; a wrong name lists them all |

With `players: { max: 4 }` Play opens a lobby where people join, each with their own device; `bots: true` fills the rest. Behind the title `g.demo` is true: bots play, and nothing is saved.

## On the display (g.hud)
Places (`at`): `top-left top top-right left right bottom-left bottom bottom-right center`. Things stack there and keep clear of each other, notches and touch buttons.

`bar` (`segments`, `label`, `number`, `width`) · `count` (`max`, `format`) · `text` (`size: 'small' | 'big' | 'huge'`) · `timer(id, { from: 60, done })` · `goal(text | null, progress?)` · `toast(text, { icon, kind: 'good' | 'warn' | 'bad' })` · `banner('Wave 3', 'Fliers incoming')` · `boss(entity, name?)` · `prompt('Open', 'interact')`, `prompt(null)` · `crosshair('dot' | 'cross' | 'circle' | 'brackets')`, `hit(kill?)` · `slots(id, { items: () => [{ icon, count, cooldown }], selected, pick })` · `html(id, '<b>…</b>', { at })` · `hide` `show` `remove(id)`

In the world: `marker(entity | place, { icon, label, color, distance })` → `{ remove() }` · `health(entity)` floats a bar over it when it is hurt · `popup(at, '-20', { color, crit })` · `minimap({ range, icons: { enemy: '#f44', chest: { icon: 'chest' } } })`

`player.hud` belongs to one player: their part of a split screen, or a corner.

## Asking and telling
```ts
await g.say(guard, 'Nobody gets past me. Press [attack] and try.')            // face, voice, typed text; waits for a press
g.say(radio, 'Storm coming in from the west.', { seconds: 4 })  // in passing, the game goes on
if (await g.ask('Open the gate?', ['Yes', 'No']) === 0) gate.open()

const id = await g.menu({ title: 'Blacksmith', money: coins, items: [
  { id: 'sword', label: 'Bronze sword', text: 'Two hands, twice the reach.', model: 'sword_bronze', cost: 40, stats: { Power: 0.8, Speed: 0.4 } },
  { id: 'potion', label: 'Red tonic', icon: 'potion', cost: 15 } ] })
if (id === 'potion') { coins -= 15; hero.heal(40) }  // null: they went back
```
The game waits while a menu is open. In all texts `*word*` stands out, `[jump]` is the button for that action, `:coin:` an icon.

## A level game, complete in its interface
```ts
game({ title: 'Lamplighter', tagline: 'Three streets before dawn', look: 'storybook', controls: ['jump'],
  menu: { inOrder: true, levels: [{ id: 'mill', label: 'Mill Lane' }, { id: 'quay', label: 'Old Quay' }],
    options: { difficulty: { label: 'Night', choices: ['Long', 'Short'], value: 'Long' } } },
  play(g, { level = 'mill' }) {
    let lit = 0; const seconds = g.option('difficulty') === 'Long' ? 90 : 60
    // … build the street, lit++ at every lamp …
    g.hud.goal('Light the lamps', () => `${lit} / 8`)
    g.hud.timer('dawn', { from: seconds, icon: 'sun', done: () => g.lose({ title: 'Dawn', stats: { Lamps: lit } }) })
    g.update(() => { if (lit === 8) g.win({ stars: g.time < 40 ? 3 : g.time < 60 ? 2 : 1, stats: { Seconds: Math.round(g.time) } }) })
  } })
```

## Icons
5,700 names, a thousand of them everyday words: `heart coin gem key sword shield star clock skull chest …` (`./geco find icon boat`). Only names in quotes in your code are packed.

## Mind
- Values that change are functions: `value: () => hero.hp`.
- The first `g.win` or `g.lose` decides. Do not change scene yourself: the panel does.
- Results of several players: `g.win({ title: 'Red wins!', scores: g.players })`.
- `g.menu({ player })` lets the others play on; without it everyone waits.
- Something else? `g.ui.panel(html, { title })` shows your HTML in the theme's frame; what has `data-f` can be chosen with every device and sends `'pick'`. `theme: { css }` adds rules. `scenes: { title(g) { … } }` or `menu: false` replaces the title.
