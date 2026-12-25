# Controllers beyond their buttons
> `player.pad` colours their light, makes triggers push back, knows how they are turned and held, and plays sound out of them. A DualSense can do all of it, others shake. What is missing does nothing, so a game asks no questions first.

```ts
import { game } from 'geco'
game({ title: 'Night Archer', controls: { shoot: { pad: 'rt', key: 'mouse0', analog: true }, dash: { pad: ['b', 'swipe_left', 'swipe_right'] } }, play(g) {
  g.plane({ size: 60, mat: 'olive' }); const hero = g.box({ pos: [0, 1], size: [0.8, 1.8, 0.8], mat: 'red' }); g.player.entity = hero; g.camera.follow(hero, 'third')
  const { pad } = g.player; pad.trigger('right', { from: 0.1, force: 0.7 })        // a bowstring
  g.update((dt) => {
    hero.pos.addScaledVector(g.input.dir, 5 * dt)
    if (g.input.pressed('dash')) { hero.pos.addScaledVector(g.input.dir, 3); pad.rumble(0.7, 0.2, 0.15) }
    if (g.input.released('shoot')) { pad.speaker('bow_release'); pad.light('#ffd070') }
  })
} })
```

## What comes by itself
- The **light** has the colour of the player, or the accent of the game for one alone. It flashes when they are hurt and blinks red when less than a third of their health is left.
- **Triggers** feel like what they do: a gun gives way as its kind does, one that fires on and on buzzes as fast as it fires, an empty one is loose; pedals of vehicles push back, the brake harder.
- In a pause, in menus and when the scene ends, all of it lets go.

## player.pad
| | |
|---|---|
| `light('#ff3020')` | for as long as the scene lasts; `null` gives it back to the engine |
| `rumble(low, high, seconds)` | the heavy motor and the fine one, 0 to 1. `g.input.rumble(0.6)` is enough for a hit. Phones only know how long |
| `trigger('right', { kind, from, to, force, rate })` | `'resist'`: pushes back from `from` on, a string or a lever; `'weapon'`: gives way at `to`; `'vibrate'`: buzzes `rate` times a second. All 0 to 1. `null` gives it back, `{ force: 0 }` lets it go loose |
| `tilt` | how fast it turns, radians a second: `x` front up, `y` to the left, `z` rolls left |
| `lean` | how it is held, as a stick: `x` right, `y` away from you, -1 to 1 |
| `touch` | fingers on its pad: `[{ id, x, y }]`, 0 to 1 from the top left |
| `speaker('radio', { volume })` | out of the controller; without a speaker there, with all other sounds |
| `mic` | how loud it is, 0 to 1. 0 until the player allows it: the first time a game reads it, the settings get a switch |
| `has` | what is there just now: `if (pad.has.mic) g.hud.hint('Shout to call the dog')` |

## As buttons
`touchpad` (pressing it), `swipe_left`, `swipe_right`, `swipe_up`, `swipe_down` and `shake` stand in the `pad` list of an action, after a button that every controller has: `pad: ['b', 'swipe_left']`. Prompts show the ordinary one.

Rules go by actions. `tilt`, `lean`, `touch` and `mic` are known to this machine only: use them for looks and for your own aiming, not for anything that friends online or a replay have to see alike.

## Settings
They are there by themselves while a controller is in use: **Button signs** (automatic, PlayStation, Xbox, Nintendo), **Vibration** from 0 to 100 %, and with a DualSense its light, its triggers, and *Aim by tilting* or, at the wheel, *Steer by tilting*. By code: `g.inputs.settings.signs`, `rumble`, `light`, `triggers`, `motion`.

## Where it works
- **On a page of its own**: Chrome and Edge on computers. The browser asks once; the settings have a row for it, and a button of your own may call `await g.player.pad.connect()` from a click. After that the controller is found at every visit. The speaker needs a cable, and a page that may use the microphone.
- **In 52in1** the hub holds the controller. What the player allowed there works at once, nothing is asked, and its volumes for music and effects count on top of the game's own. *Motion aim* of the hub goes on until the game reads `tilt` or `lean`.
- **Elsewhere** (Firefox, Safari, phones, other controllers): buttons, sticks and shaking. So nothing may depend on the rest: every swipe has a button, every light a sign on the screen.

Several DualSenses at one machine are told apart by the first button each player presses.
