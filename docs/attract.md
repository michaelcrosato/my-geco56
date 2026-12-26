# The game shows itself: attract mode, clips, films
> After ten quiet seconds on the title the computer plays short clips of the game, one after the other, until somebody touches something. Without a line from you it shows the levels and modes of the menu, with a list the best of the game. Whoever films it asks for the clips by name.

```ts
import { game } from 'geco'

game({
  title: 'Kettlewood: Supper for a Giant', look: 'storybook', controls: ['attack', 'block', 'jump', 'sprint', 'interact'], menu: { levels: ['The yard', 'The gate'] },
  attract: [
    { name: 'first blow', params: { level: 'The yard' }, skip: 1, play: (g, bot) => bot.fight('enemy'), shots: ['play', 'side', 'low'], caption: 'Every blow can be *parried*' },
    { name: 'the run', params: { level: 'The gate' }, seconds: 8, shots: [['front', 3], 'play', ['turn', 3, 'gate']],
      play: async (g, bot) => { bot.hold('sprint'); await bot.goTo([0, 20]); bot.release(); await bot.use('gate') } },
  ],
  async play(g, p) {
    g.plane({ size: [90, 0, 90], mat: 'grass_lawn' }); g.box({ pos: [0, 1, 24], size: [4, 2, 0.4], tag: 'gate' }); g.pickup({ shape: 'heart', pos: [6, 12], get: () => hero.heal(20) })
    const hero = g.character('ranger_f', { pos: [0, -5], control: true, hp: 100, fight: true, hold: { right: 'sword_1' } })
    if (p.level === 'The yard') g.character('knight_m', { pos: [2, 4], hp: 60, tag: 'enemy', hold: { right: 'sword_1' }, brain: 'melee' })
    g.use(g.find('gate')!, { label: 'Open', run: () => g.win() }); hero.on('death', () => g.lose())
    if (!g.attract.now) await g.say('Old Tom', 'The gate has not been opened in years.')
  },
})
```

## A clip
| | |
|---|---|
| `params` | what to play, as a card of the menu says it: a level (name or number), a mode, values for `menu.options` and `menu.picks`, `players: 2` for two at one machine |
| `play` | what the player does. Return the promise, or write `async` and await each step. Afterwards, and without it, the computer plays by itself |
| `skip` | seconds at the beginning that nobody sees: begin a moment before something happens |
| `seconds` | how long it is shown, 12 by default. 8 to 15 show one thing well |
| `shots` | cameras one after the other. Those without seconds share the rest |
| `caption` | one line at the bottom, for what a picture cannot say |
| `save` `seed` `scene` | what `g.save` holds in it; another run of luck; another scene than `play` |

Cameras: `play` the player's own · `front` `side` `behind` go along at eye level · `low` from the ground up, `high` from above · `turn` around once · `stand` stays where it is and looks after them · `face` close. They find a free side by themselves and keep both fighters in the picture. A third entry says whom to film: `['front', 3, 'boss']`. For a camera of your own call `g.camera.shot(…)` in `play`.

## The bot
It has the buttons of a person, nothing else: your game reacts as to a player.
- **Errands**, to be awaited: `goTo(tag | entity | place)` around obstacles, `fight(tag)` one opponent to the end, `use(tag)`, `drive({ skill: 0.9 })` in a race, `look(tag | entity | place | yaw)`, `jump()`, `wait(1.5)`, `until(() => g.state.open)`.
- **Buttons**: `press('dash')`, `hold('sprint')`, `release()`, `move(x, y)`; `bot.hero` is the character.
- **By itself**: `mission('The hens')` plays a mission; `explore({ until: 'boss', seconds: 20 })` fights, collects, uses things and looks for the way on; `command()` builds, where towers or a town are the game.
- With `players: 2` everybody has one: `play: (g, one, two) => Promise.all([one.goTo('flag'), two.fight('enemy')])`.
- With `players: { bots: true }` and no `play`, your own computer players play, as behind the title.

The same calls work in scripts and tests (`./geco docs testing`).

## What is different in a clip
- Nothing is kept: `g.save` is as for somebody new, and afterwards as before.
- The hero is hit but does not die, and heals. `g.win()` and `g.lose()` show no panel: the clip ends a moment later.
- There are no goals, hints, button signs or touch buttons. Lines of `g.say` pass by themselves, menus are answered.
- `g.attract.now` is its name, or `''`. Leave out what only a player needs: `if (!g.attract.now) await intro()`.
- Any key, button, finger or movement of the mouse ends it, and does nothing else.

The scene *behind* the title is something else: there `g.demo` is true (`./geco docs menus`).

## Looking at it, filming it
```
./geco tour my-game --clips                 three moments of every clip on one sheet, and what is wrong
./geco tour my-game --clips 'first blow'    eight moments of one
```
In the finished page `window.attract.clips` has the names, and `await window.attract.play('first blow')` plays one from its beginning, whatever is on the screen. The promise ends with it; its picture stays for some seconds more. `game.html?noui` hides the display and all words. The mouse does not disturb a clip that was asked for.

`attract: false` switches it all off. A title of your own (`g.ui.screen(html, { title: true })`, page `html`) starts it after ten seconds as well, `g.attract.loop()` at once.

## Good clips
- Four to six, each about one thing: the first blow, the finest view, a boss.
- Something moves in the first second: skip further, or give the bot more to do.
- The same seed plays the same clip: it stays good until you change the rules.
