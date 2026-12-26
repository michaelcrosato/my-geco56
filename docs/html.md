# HTML of your own: title, menus, display, input
> `menu: false` takes the engine's title, pause menu and pause button away. `g.ui.screen(html)` puts a whole screen of your HTML in their place: keys, controllers, fingers and the mouse go through its buttons, and it goes with the scene.

```ts
import { game, type Game } from 'geco'

const page = { class: 'page' }                                                            // your CSS, in theme
const settings = (g: Game) => g.ui.screen(() => `<h2>Settings</h2><label>Music <input type="range" min="0" max="1" step="0.1" value="${g.settings.music}" data-do="music"></label><button data-do="back">Back</button>`,
  { ...page, do: { music: (v) => { g.settings.music = +v } } })
async function pause(g: Game) {
  const what = await g.ui.screen('<h2>Paused</h2><button data-do="on">Go on</button><button data-do="settings">Settings</button><button data-do="out">To the title</button>', { ...page, do: { settings: () => settings(g) } })
  if (what === 'out') g.go('title')                                                       // 'on', or null: Escape, Start
}
function plate(g: Game) { g.sky({ time: 'dusk' }); g.cylinder({ pos: [0, -0.5, 0], r: 8, h: 1, mat: 'planks_oak' }); g.camera.look([0, 13, -12], [0, 0, 0]) }

game({
  title: 'Two Moons', menu: false, controls: { move: true, look: false }, players: { max: 2 },
  theme: { css: `.page{display:flex;flex-direction:column;gap:14u;align-items:center;justify-content:center;background:#0d1433cc;color:#fff;font-size:20t}
    .page h1{font:400 64t/1 var(--g-title);margin:0} .page button{font:inherit;color:#0d1433;background:#ffd76a;border:0;border-radius:12u;padding:12u 26u} .ui-short .page{flex-flow:row wrap}
    .top{position:absolute;left:var(--g-left);right:var(--g-right);top:var(--g-top);display:flex;justify-content:space-between;font-size:26t;color:#fff} .top button{pointer-events:auto;min-width:46u;min-height:46u}` },
  scenes: {
    title(g) {                                                                            // with menu: false the page opens here
      plate(g)
      g.ui.screen('<h1>Two Moons</h1><button data-do="play">Play</button><button data-do="two">Two players</button><button data-do="settings">Settings</button>', { ...page, title: true,
        do: { play: () => g.go('play'), two: async () => { if (await g.ui.seats()) g.go('play') }, settings: () => settings(g) } })
    },
  },
  play(g) {
    plate(g); g.on('pause', () => { void pause(g) })
    const top = g.ui.el.appendChild(document.createElement('div')); top.className = 'top'; top.dataset.solid = ''             // a display of your own
    top.innerHTML = '<b></b><button aria-label="Pause">II</button>'; top.querySelector('button')!.onclick = () => g.pause()    // for fingers, who have no Escape
    for (const p of g.players) p.entity = g.ball({ pos: [p.index * 4 - 2, 1, 0], r: 0.9, mat: { color: p.color, glow: p.color }, body: 'dynamic', tag: 'moon' })
    g.update(() => {
      for (const p of g.players) p.entity!.vel.addScaledVector(p.input.dir, 0.3)
      if (g.all('moon').some((m) => m.pos.y < -3)) g.win({ done: async () => { if (await g.ui.screen('<h2>Off the plate!</h2><button data-do="again">Again</button>', page)) g.restart(); else g.go('title') } })
    })
    g.frame(() => { top.firstChild!.textContent = `${Math.floor(g.time)} s` })
  },
})
```

## g.ui.screen(html, options)
| | |
|---|---|
| `data-do="play"` | on a button, slider, select, box to tick, or anything else. `do: { play: (value, el) => … }` says what it does; `value` is that of the field, or `value="3"` of a button |
| not named in `do` | the button closes the screen and is its answer: `const what = await g.ui.screen(…)`. `data-do="back"`, Escape, Start and the right button of a controller answer `null`; `back: false`: they do not |
| `class` | all of the look is yours, over the whole display. Without one it looks like the engine's menus |
| `title: true` | the scene lives on behind it, there is no way back, and after ten quiet seconds the clips of `attract` begin |
| `live` `over` | the game goes on · your screen below stays in sight |
| `() => html` | written anew in another language and by `screen.redraw()`; `fill: (el) => …` runs each time, for a canvas |
| `press: (key, player, device) => …` | hears every press first; true keeps it |

One opened from another lies over it and hides it until it closes, the engine's too: `g.menu`, `g.ui.sheet` (rows: page `menus`), `g.challenges.open()`. A question of `g.ask` leaves it in sight. What is lit has the class `ui-on`. On upright, low and small screens the display has the classes `ui-tall`, `ui-short`, `ui-phone`; the page has `ui-open` while a screen is open: `.ui-open .top { visibility: hidden }`.

An element that is there already: `const close = g.ui.nav.over(el, { back })`.

## What the engine still does
- **Pause**: `g.on('pause', (player) => …)` hears Escape, P, Start and `g.pause()`, for a button on phones. Your screen stops the world by itself.
- **Seats**: `await g.ui.seats({ max: 2 })` lets people take their places with controllers, halves of the keyboard or of a touch screen; then everybody has `p.input`. False: they went back.
- **The end**: `g.win({ best: { Time: g.time }, done: (r) => … })` keeps records and shows your screen in place of the panel. Without `done` the panel comes.
- **Settings**: read and write `g.settings.volume`, `music`, `effects`, `textSize`, `quality` …; languages: `t.langs`, `g.ui.language(id)`.
- **HTML that a scene puts into `g.ui.el` or `g.root` goes with it.** `data-solid` keeps messages off it; `g.hud.html(id, html, { at })` finds it a place.

## Input of your own
Read `g.input` first: `move`, `dir`, `pointer`, `pressed('jump')` work on every device, for bots, in clips and online. For what it cannot do:
- `controls: false`: the engine hears nothing until one of its screens, or yours, is open. Then Escape and Start are for you to hear as well.
- Listen with `addEventListener`, end it in `g.onEnd`, ask `navigator.getGamepads()` in `g.update`, and keep still while `g.ui.busy`: a screen has the buttons, and the one that closed it may still be held. `g.player.device` tells what pressed it.
- Clips and tests steer through your own code: `play: (g) => …`, or a scene parameter such as `{ auto: true }`. Scripts press real keys: `t.key`, `t.pad`, `t.touch` (page `testing`).

A whole game of this kind: `./geco new my-game --from tray`.
