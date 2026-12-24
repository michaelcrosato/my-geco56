# The page: head, icon, loading screen, what is packed
> The build makes the page by itself, with an icon and a loading screen in the colours of your theme. `page` and `loading` in `game()` or files in a folder `page/` change it; a scene that takes long says what it does with `yield`.

```ts
import { game } from 'geco'
game({
  title: 'Gull Rock', tagline: 'Light the lamp before the fog.', look: 'storybook',
  page: { about: 'An island, a lamp, and a fog that listens.', icon: 'lighthouse', color: '#23495c', meta: { author: 'Ada' } },
  loading: { tips: ['The fog hears *running* feet.', 'Gulls fly up where somebody walks.'] },
  *play(g, { night = 1 }) {                                  // a generator: the page draws at every yield
    yield 'Raising the rock'                                 // said before it is done
    const world = g.world({ biome: 'island', size: 120 }), hero = g.character('ranger_f', { control: true })
    yield 'Lighting the fires'
    const places = world.spots(8, { from: 10, apart: 8 })
    for (const [i, at] of places.entries()) { g.prop('low_campfire', { pos: at, tag: 'fire' }); yield i / 8 }   // so far is this step, 0..1
    g.use(g.prop('bench', { pos: world.random({ near: hero, r: 6 }) }), { label: 'Sleep', run: () =>
      g.go('play', { night: night + 1 }, { card: { title: `Night ${night + 1}`, text: 'The fog has learned to *climb*.' } }) })
  },
})
```

## The head
`page: { about, icon, color, lang, meta }`. `icon`: a library icon (`./geco find icon lamp`), an `<svg>` or a picture in your folder; without one, the first letter of the title. `color`: the browser's own bars. `meta: { 'hub:tags': 'kart, touch' }`: more tags; a list writes one for each entry, `false` takes one of the engine's away.

| file in `page/` | |
|---|---|
| `head.html` | goes into the head: tags, styles, scripts, blocks of data |
| `first.js` `first.ts` | runs before everything else, long before the engine is there |
| `load.html` | takes the place of the loading screen |
| `end.html` | at the end of the page, after the game |
| `icon.svg` `icon.png` | the icon |

No tag stands there twice: `head.html` wins over `page`, both over the engine. Scripts, styles and pictures that these files name (`<img src="logo.png">`) are taken into the page. The build runs your files for a moment to read `page`, `loading` and `assets`: write plain texts there, nothing that needs the engine or the browser.

## The loading screen
Four steps with a bar and percent: *Reading the file* (so many megabytes of so many), *Unpacking*, *Building*, *Light and shaders*. It also speaks of a slow line and says in plain words, with a button, why a game cannot start. Sounds come last in the file: on a slow line the game begins while they are still on their way.

`loading: { tips, logo, words, css }`: `logo: 'page/logo.png'` or an `<svg>` in place of the title, `words: { read: 'Rowing out' }`, `css: '.geco-first h1 { letter-spacing: .1em }'`. `./geco tour` shows it.

Your own, in `page/load.html`, is any HTML. What has `data-load` is filled in:
```html
<img src="rock.webp"><h1>Gull Rock</h1>
<div style="width:300px;background:#0004"><div data-load="bar" style="height:8px;background:gold"></div></div>
<p><b data-load="words"></b> <span data-load="more"></span> <span data-load="percent"></span></p> <p data-load="tip"></p>
```
The bar grows to its full width. Also `step` (2 / 4), `note` (a slow line), and `--load`, 0 to 1, for your CSS. Scripts listen on the element `geco`: `geco-loading` with `detail: { step, of, part, all, words, scene }`, `geco-ready`, and `geco-fatal`, whose `detail` says why (`preventDefault()` keeps the engine's words away).

## Scenes that take long
- **A generator** `*play(g) { … }`: `yield 'words'` names the next step, `yield 0.4` says how far the present one is, `return` gives hooks as usual. Parts of it: `yield* town(g)`. From the second visit on the bar knows how long each step takes.
- **An async scene** is waited for until it is done, or waits itself: for time, for the player, or half a second for nothing that happens. A story that follows the building belongs in a function of its own that is not awaited.
- **Between scenes** the last picture stays; after half a second words and a bar show. `g.go(name, params, { card: { title, text, picture, seconds } })` shows a card from the start, long enough to be read or until a button is pressed.

## What is packed
`./geco build my-game --assets`: how large each part is, which word in which line brought it, and what `check`, `tour`, `play` and your tests never used. `build` says so by itself when that is a lot.
- `assets: ['!lab']`: here this word names no asset. `'!music:*'`, `'!cave*'`: these stay out, whoever asks for them.
- `assets: { only: ['fox', 'sfx:ui_*'] }`: nothing but these and what they need. Your own `assets` folder is always packed.
- **Physics** stays out where nothing is solid: no shapes, props, people, vehicles, land. `physics: false` takes it out where such things only stand there: a board, a puzzle, your own rules. The mouse still finds what has a `tag`; what falls, walks or drives says that it needs it.

## Pitfalls
- `first.ts` and `load.html` run before `game()`: nothing from `'geco'` there.
- `end.html` arrives last, perhaps after your code has begun: wait for `DOMContentLoaded`.
- A `yield` costs a picture (16 ms): a dozen, not a thousand.
