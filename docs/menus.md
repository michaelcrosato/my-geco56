# Menus: title, settings, pause, screens of your own
> Title, lobby, settings, pause, help and end panels come by themselves, on every device. Add entries and rows, or open whole screens with one call.

```ts
import { game, type Game } from 'geco'
const car = { grip: 0.8, paint: 'Red', lights: true }
async function garage(g: Game) {
  const id = await g.ui.sheet({ title: 'Garage', rows: [
    { label: 'Grip', slide: [0.8, 0.3, 1], get: () => car.grip, set: (v) => { car.grip = v }, reset: true },
    { label: 'Paint', pick: ['Red', 'Blue', { id: 'gold', label: 'Gold', locked: 'Win a race' }], get: () => car.paint, set: (v) => { car.paint = v } },
    { label: 'Lights', toggle: true, get: () => car.lights, set: (v) => { car.lights = v } },
    { label: 'Sell it', icon: 'coin', run: async (g) => { if (await g.ask('Really?', ['Yes', 'No']) === 0) car.paint = 'Rust' } },
    { id: 'race', label: 'To the start', icon: 'play' }] })
  if (id === 'race') g.go('play')                                                          // null: they went back
}
game({ title: 'Switchback: Mountain Rally', controls: ['jump'],
  menu: {
    levels: ['Pass', 'Quarry', 'Night run'], inOrder: true, options: { difficulty: ['Easy', 'Hard'] },
    items: [{ id: 'garage', label: 'Garage', icon: 'gear', run: garage }],                 // on the title
    pause: [{ label: 'Garage', icon: 'gear', run: garage }],                               // in the pause menu
    settings: [{ id: 'hum', label: 'Engine hum', group: 'sound', slide: [0.8, 0, 1] }],    // kept; read g.option('hum')
  },
  play(g) { g.sky(); g.plane({ size: 60, mat: 'asphalt' }); g.box({ pos: [0, 1], mat: car.paint === 'Red' ? 'red' : 'blue' }) } })
```

## The title
| menu | |
|---|---|
| `levels` | how many, names, or `[{ id, label, facts?, scene?, params? }]` → `params.level`. Stars and records are kept |
| `modes` | `['Story', 'Endless']` or `[{ id, label, text, icon, scene?, params?, alone? }]` → `params.mode`; `alone`: one person, no lobby, no computers |
| `options` | rules of a round, also set in the lobby; read `g.option('difficulty')` |
| `picks` | what each player chooses first: `{ hero: { label, items: [{ id, label, text, model, stats, locked }] } }` → `player.data.hero` |
| `figure` | who several picks make together, on every card and in lists: `({ hero, hat }) => ({ kind: hero, hat })`, or an object |
| `items` | your own buttons; what `run` opens lies over the title |
| `howto` | what it is about, then what is good to know. Moves, goal and finds have cards; a sentence with `[dash]` goes on that button's card. Own cards: `{ title, icon, text }` |
| `credits` `words` | extra lines; your own words for the built-in ones: `{ play: 'Spielen' }` |

**Cards know the save**: `text`, `note`, `locked` and `facts` may be functions: `locked: (save) => save.gems >= 5 ? false : 'Find 5 gems'`. `best: { Time: 24.6 }` in `g.win` keeps the record and shows it there; `g.best('Time')` reads it.

`players: { max: 4, bots: true }`: Play opens a lobby with seats, faces and `options`. Behind the title `g.demo` is true.

## Rows
| | |
|---|---|
| `slide: [value, least, most, step?]` | a slider with its number; `format: (n) => n + ' km/h'` |
| `pick: ['Low', 'High']` | one of several, or `[{ id, label, locked }]` |
| `toggle: true` | on or off |
| `keys: 'jump'` | changes the key or button of an action |
| `run: (g) => …` | a button; what it opens lies over the sheet |
| `text: '…'` | words to read, under their `label` |
| `id` and `label` alone | chosen, it closes the sheet and is the answer |

With all: `note` (a line below), `icon`, `group: 'Looks'` (a heading), `locked: stars < 9 && 'Needs 9 stars'`, `hidden`, `light` (runs when lit, to show it in the scene), `reset: true` (one press puts back the first value). `get` reads your value again and again, `set` hears every change; without `get` the row remembers.

## g.ui.sheet
`rows: () => […]` is asked after every change. `tabs: { Engine: […], Paint: […] }` makes pages. `at: 'right'` stands beside the scene, which moves over. `live: true`: the game goes on; `player`: in their part of the screen; `cancel: false`: no way back. A sheet has `close()` and `redraw()`. Cards with pictures and prices: `g.menu`.

In `settings` the groups `game` `sound` `controls` `picture` are ours; `g.on('option', (id, value) => …)` hears of your rows. Read and write ours as `g.settings.volume`, `music effects voices captions quality brightness hdr shake textSize sensitivity invert`.

## Menus all of your own
`menu: false`: no title, pause menu or pause button; Escape, P, Start and a phone's back button are yours, and `g.on('pause', (player) => …)` says who pressed one. With `controls: false` the engine hears no device either, until a screen of its own is open.

```ts
const el = g.ui.el.appendChild(document.createElement('div')); el.className = 'my-title'; el.innerHTML = '<button>Start</button><input type="range">'
g.paused = true
const close = g.ui.nav.over(el, { back: () => done() }), done = () => { close(); el.remove(); g.paused = false }
el.querySelector('button')!.addEventListener('click', done)
```
Every device now goes through its buttons, links and fields; what is lit has the class `ui-on`.

## Mind
- Nobody can answer behind the title: open menus from `items`, `pause` or while playing.
- A finger sends messages, lessons and panels away.
- Online the answer of a sheet reaches everybody; `set` changes that player's alone.
