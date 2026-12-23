# Interface: title, display, menus, dialogue
> A title over the live game, settings, pause and end panels come by themselves. You add `g.hud`, `g.say`, `g.menu`, `g.report`, `g.win`.

```ts
g.hud.bar('health', hero)                                  // or { value, max, icon, color, segments }
g.hud.count('coins', { value: () => coins, icon: 'coin' })
g.hud.goal('Light the *beacons*', { of: 'beacon', done: (b) => b.data.lit })   // signs on what is left, 1 / 3; or () => `${lit} / 3`
g.hud.hint('[jump] twice to glide')                         // a lesson: goes once jump was used, or { done: () => glided }, or after 12 s
g.win({ stars: 3, stats: { Coins: 40 }, best: { Time: g.time } })   // or g.lose({ text })
```

## The title
```ts
game({ title: 'Hollowmere: The Last Lamplighter', tagline: 'One night.', look: 'storybook',
  menu: { levels: 12, inOrder: true, options: { difficulty: ['Easy', 'Hard'] }, howto: 'Press [dash] to slip past a blow.' }, play(g, { level }) { } })
```
| menu | |
|---|---|
| `levels` | how many, names, or `[{ id, label, facts?, scene?, params? }]` → `params.level`. Stars and records are kept |
| `modes` | `['Story', 'Endless']` or `[{ id, label, text, icon, scene?, params?, alone? }]` → `params.mode`; `alone`: one person, no lobby, no computers |
| `options` | your own settings; read `g.option('difficulty')` |
| `picks` | what each player chooses first: `{ hero: { label, items: [{ id, label, text, model, stats, locked }] } }` → `player.data.hero`. With `model` everybody turns on a stage |
| `items` | your own title buttons: `[{ id: 'coats', label: 'Paint box', icon: 'palette', run: (g) => g.shop({ … }) }]` |
| `howto` | what it is about, then what is good to know. Moves, goal and finds have cards already; a sentence with `[dash]` goes on that button's card. Own cards: `{ title, icon, text }` |
| `credits` `words` | extra lines; instead of the built-in ones: `{ play: 'Spielen' }` |

**Cards know the save**: `text`, `note`, `locked` and `facts` may be functions: `locked: (save) => save.gems >= 5 ? false : 'Find 5 gems'`. `best: { Time: 24.6 }` in `g.win` keeps the record and shows it there (less is better for times, moves …); `g.best('Time')` reads it.

`players: { max: 4, bots: true }`: Play opens a lobby with seats, faces and your `options`. Behind the title `g.demo` is true and nothing is saved.

## Themes
The look picks one; `theme: 'candy'` another (`clean storybook cinematic comic candy craft neon horror noir western scifi soft pixel tech`); `theme: { base: 'scifi', accent: '#2f8f6b', paper: '#10231f', title: 'bangers' }` makes one your own (`./geco find font`).

## On the display (g.hud)
Places (`at`): `top-left top top-right left right bottom-left bottom bottom-right center`. Messages and signs keep clear.

`text(id, { value: () => '…', at: 'top', size: 'small' | 'big' | 'huge' })` · `toast(text, { icon, kind: 'good' | 'warn' | 'bad' })` · `warning('Wrong way!')`, called on every step while it is true · `banner('Wave 3', 'Fliers incoming')`, big for a second, then a strip; `{ hold: true }` stops the game for a boss · `timer(id, { from: 90, done })` · `boss(entity)` · `prompt('Open', 'interact')`, `prompt(null)` · `crosshair('dot')`, `hit(kill?)` · `slots(id, { items: () => [{ icon, count, cooldown }], selected })` · `html(id, '<b>…</b>', { at })` · `hide` `show` `remove(id)`

**Calm picture**, by itself in first person and in dark looks: the goal shows for 6 s, again when it changes, when somebody is lost for a minute, or while Tab is held; bars and counts for some seconds when they change, ammunition while aiming; `banner` is a small title in the corner. `keep: true` on a `bar`, `count`, `text` or `slots` keeps it there, `g.hud.calm = false` everything.
Touch buttons there wait until they have something to do: fire with a gun, map with two rooms; `throw` hides at `g.inputs.button('throw', { count: 0 })` or when your `count('bottles')` is 0.

`standings('Round 2', g.players)`: faces, places, scores and what has changed, beside the scene; `g.win({ scores })` and `g.report({ scores })` too. Rows may be `{ name, score, text, portrait }`. Races and matches do it already.

In the world: `marker(entity | place, { icon, label, distance })` → `{ remove() }` · `health(entity)` · `popup(at, '-20', { color, crit })` · `minimap({ range, icons: { enemy: '#f44', chest: { icon: 'chest' } } })`

`player.hud`: their part of a split screen, or a corner.

## Asking and telling
```ts
await g.say(guard, 'Nobody gets past me.')              // waits for a press
g.say('Radio', 'Storm from the west.', { seconds: 4 })  // in passing
if (await g.ask('Open the gate?', ['Yes', 'No']) === 0) gate.open()
const id = await g.menu({ title: 'Blacksmith', money: coins, items: [
  { id: 'sword', label: 'Bronze sword', model: 'sword_bronze', cost: 40, stats: { Power: 0.8 } },
  { id: 'tonic', label: 'Red tonic', icon: 'potion', cost: 15 } ] })
if (id === 'tonic') { coins -= 15; hero.heal(40) }                  // null: they went back
await g.shop({ keep: 'coat', money: 'gems', items: [{ id: 'red', model: 'fox' }, { id: 'gold', model: () => fox('gold'), cost: 20 }] })   // worn: g.save.coat ?? 'red'
await g.report({ title: 'Spring 3', next: 'Good morning', rows: [{ icon: 'carrot', label: 'Harvested', value: 12, kind: 'good' }, { label: 'Earned', value: 140, kind: 'total' }] })
```
The game waits meanwhile (`live: true`: it goes on). `items: ['North', 'South']` will do. Everywhere `*word*` stands out, `[jump]` and `[move]` are buttons, `:coin:` an icon.

Icons: `./geco find --kind icon boat, bell`. Only names in quotes are packed.

## Mind
- `popup`, `toast` on the change; `hint`, `goal`, `warning` on every step.
- `12u` in your CSS grows with the screen: a computer or TV is 1040 units wide.
- `g.ui.panel(html, { title })`: your HTML; what has `data-f` can be chosen and sends `'pick'`. `theme: { css }` adds rules. `menu: false`: no title.
