# Interface: display, themes, dialogue, shops
> A title over the live game, settings, pause and end panels come by themselves. You add `g.hud`, `g.say`, `g.menu`, `g.report`, `g.win`.

```ts
g.hud.bar('health', hero)                                  // or { value, max, icon, color, segments }
g.hud.count('coins', { value: () => coins, icon: 'coin' })
g.hud.goal('Wind up the *mills*', { of: 'mill', done: (m) => m.data.turns })   // signs on what is left, 1 / 3; or () => `${wound} / 3`
g.hud.hint('[jump] twice to glide')                         // a lesson: goes once jump was used, or { done: () => glided }, or after 12 s
g.win({ stars: 3, stats: { Coins: 40 }, best: { Time: g.time } })   // or g.lose({ text })
```

## The title, settings, pause
```ts
game({ title: 'Hollowmere: The Last Lamplighter', tagline: 'One night.', look: 'storybook',
  menu: { levels: 12, inOrder: true, options: { difficulty: ['Easy', 'Hard'] }, howto: 'Press [dash] to slip past a blow.' }, play(g, { level }) { } })
```
Levels, modes, a lobby, own buttons, sliders and switches, whole screens of rows, menus all of your own: `./geco docs menus`.

## Themes
The look picks one; `theme: 'candy'` another (`clean storybook cinematic comic candy craft neon horror noir western scifi soft pixel tech`); `theme: { base: 'scifi', accent: '#2f8f6b', paper: '#10231f', title: 'bangers' }` makes one your own (`./geco find font`).

## On the display (g.hud)
Places (`at`): `top-left top top-right left right bottom-left bottom bottom-right center`.

`text(id, { value: () => '…', at: 'top', size: 'small' | 'big' | 'huge' })` · `toast(text, { icon, kind: 'good' | 'warn' | 'bad' })` · `warning('Wrong way!')`, called on every step while it is true · `banner('Wave 3', 'Fliers incoming')`, big for a second, then a line; `{ hold: true }` stops the game for a boss · `timer(id, { from: 90, done })` · `boss(entity)` · `prompt('Open', 'interact')`, `prompt(null)` · `crosshair('dot')`, `hit(kill?)` · `slots(id, { items: () => [{ icon, count, cooldown }], selected })` · `html(id, '<b>…</b>', { at })` · `hide` `show` `remove(id)`

**Calm** by itself in first person and dark looks: goal, bars and counts show for seconds when they change or Tab is held; `keep: true` keeps one there, `g.hud.calm = false` all. Touch buttons come with their use: fire with a gun, `throw` with `count('bottles')` above 0.

`standings('Round 2', g.players)`: faces, places, scores; `g.win({ scores })`, `g.report({ scores })` too; rows `{ name, score, text, portrait }`.

In the world: `marker(entity | place, { icon, label, distance })` → `{ remove() }` · `health(entity)` · `popup(at, '-20', { color, crit })` · `minimap({ range, icons: { enemy: '#f44', chest: { icon: 'chest' } } })`

`player.hud`: their part of a split screen, or a corner.

## The display makes way
Nothing lies on anything: parts of the display and thumbs first, then whoever speaks, then messages. Who finds no room stands beside it, gets smaller or waits. By itself:

| | |
|---|---|
| while somebody fights, races, aims or is hunted, messages are small, one at a time, and banners a line | `g.hud.busy = false`, `true`, `() => cooking` |
| one lesson at a time, gone once it is done | `hint(text, { done })` |
| a boss in the big bar has no bar over the head | `g.hud.hide('boss')` |
| on a split screen each part gets what is said to all; what all share stands over the seam | `player.hud` for one |
| what a small screen has no room for stays away, the map first | `check` names it |

```ts
const gauge = g.root.appendChild(document.createElement('div')); gauge.dataset.solid = ''    // your own HTML: <div data-solid>. Messages keep clear of it
gauge.style.cssText = 'position:absolute;right:20px;top:40%'; gauge.textContent = 'Fuel 80 %'
const { left, top, right, bottom } = g.hud.free()    // the part nothing covers, in pixels, for a camera or a board of your own; free(player) for theirs
```
`./geco check` fills the display to the brim on every device and says what lies on what; in a test `await t.crowd(); t.equal(t.overlaps(), [])`.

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

## Mind
- `hint`, `goal`, `warning` may be called on every step, `popup`, `toast` not.
- `12u` in your CSS grows with the screen.
- `g.ui.panel(html, { title })`: your HTML; what has `data-f` can be chosen and sends `'pick'`. `theme: { css }` adds rules.
