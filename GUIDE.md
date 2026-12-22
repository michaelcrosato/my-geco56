# Geco: 3D games in one HTML file

You write `games/<name>/main.ts`. The engine brings pictures, physics, animated people and creatures, landscapes, levels, effects, sound, music, menus, saving, every device (touch, keyboard, mouse, controllers, TV remotes), split screen and online play.

**Do not read `engine/`, `tools/` or `examples/` to learn it**: 300,000 tokens of dense code, more than a whole game costs. `./geco docs` answers every question, also in plain words. Trust the parts: movement, cameras, touch controls, combat, menus and bots are tuned on every device; write your own only if your idea needs it.

## Commands
```
./geco new my-game                    a small working game to change
./geco check my-game                  after every change: types, crashes, problems, random play, your tests; writes ONE picture of computer, phone, TV. Look at it.
./geco play my-game '<script>'        play it yourself: t.goTo('chest'); await t.fight('enemy'); await t.shot('boss')
                                      many at once: a.js b.js --each levels --device desktop,phone --seeds 1-3; all shots on one sheet
./geco tour my-game --device desktop,phone   every menu, level, win and loss on one sheet
./geco play my-game --auto --each levels     the computer plays: who wins, what kills, where it gets stuck
./geco docs combat ui                 pages · docs g: every call by topic · docs g.shoot Character: a call with its options, a class · docs view distance: search
./geco find old door, lantern, wolf   4,000 models, 370 characters, 190 surfaces, 1,700 sounds, 5,700 icons · ./geco look <names>: pictures of them
./geco build my-game --out game.html  the file to ship: everything inside, works offline
```

## A whole game
```ts
import { game } from 'geco'

game({
  title: 'Emberwood: The Last Beacon', tagline: 'Five embers. One night.', look: 'storybook',
  controls: ['attack', 'block', 'roll', 'jump', 'sprint', 'interact'],
  menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] }, howto: 'Raise your shield just before a blow lands to parry it.' },
  play(g) {
    const NEED = 5, s = g.state; s.embers = 0
    const world = g.world({ biome: 'autumn', time: 'golden', size: 160, flat: [{ at: [0, 0], r: 9 }] })
    g.music({ style: 'orchestral' })

    const hero = g.character('ranger_f', { pos: [0, -5], control: true, hp: 100, hold: { right: 'sword_1', left: 'shield_round' }, fight: true })
    const beacon = g.model((m) => {                                    // your own models are what makes a game yours
      m.paint('#8d8578', 'stone'); m.cylinder(1.5, 0.5, { top: 1.25, sides: 10 }).at(0, 0.25); m.around(9, 1.2, () => m.rock(0.5, 0.4).at(0, 0.6))
      m.paint('wood'); m.around(6, 0.45, () => m.cylinder(0.11, 1.3).turn(-0.6).at(0, 1))
    }).put({ pos: [0, 2] })
    const [hermitAt, ...places] = world.spots(NEED + 1, { from: 12, apart: 22, room: 3 })

    for (const at of places) {
      g.pickup({ shape: 'orb', color: '#ffb347', pos: at, get: () => {
        s.embers++; g.hud.toast(`Ember ${s.embers} of ${NEED}`, { icon: 'fire', kind: 'good' })
        if (s.embers === NEED) g.hud.goal('Light the *beacon*')
      } })
      for (let i = 0; i < 2; i++) g.character(i ? 'orc' : 'goblin', { pos: world.random({ near: at, r: 5 }), hp: i ? 45 : 25, tag: 'enemy', brain: { kind: 'melee', damage: i ? 14 : 8, roam: 5, leash: 25, signs: true } })
    }
    const hermit = g.character('monk', { name: 'Brother Ash', voice: 'george', pos: world.random({ near: [4, -3], r: 2 }), rot: 3 })   // the build records what he says
    g.use(hermit, { label: 'Talk', run: () => g.say(hermit, `The night takes what it can see. Bring me *${NEED} embers* and the beacon will burn again.`) })

    g.use(beacon, { label: 'Light the beacon', hold: 1, when: () => s.embers >= NEED, run: async () => {
      g.fx('bonfire', beacon.pos, { scale: 1.6 }); g.fx('levelup', hero); g.sky.set({ time: 'dawn' }, 4); hero.play('cheer')
      await g.wait(2.5); g.win({ text: 'The road is safe again.', stats: { Time: `${Math.round(g.time)} s`, Health: hero.hp }, stars: hero.hp > 60 ? 3 : hero.hp > 25 ? 2 : 1 })
    } })

    g.hud.bar('health', hero); g.hud.count('embers', { value: () => s.embers, max: NEED, icon: 'fire' })
    g.hud.goal('Find the *embers* in the wood', () => `${s.embers} / ${NEED}`)
    g.hud.minimap({ range: 45, icons: { enemy: '#ff5a4a', pickup: '#ffb347' } })
    g.on('death', 'enemy', (e) => g.pickup({ shape: 'heart', pos: e.pos, magnet: 3, life: 12, get: () => hero.heal(15) }))
    hero.on('death', () => g.lose({ text: 'The night took the wood.' }))
    g.update(() => g.music.mood(g.near(hero, 14, 'enemy').length ? 1 : 0.2))
    void hermitAt
  },
})
```

## What to read
One command before you write: `./geco docs models ui` plus the pages of your kind. The rest when a question comes up.

| Kind | Pages |
|---|---|
| adventure, survival, open land | world characters combat ai |
| dungeon, stealth, horror | levels characters combat ai |
| shooter | levels combat guns ai |
| platformer, mascots, party | heroes creatures fx |
| racing | vehicles racing fx |
| flying, space | flying sky models |
| strategy, towers, building | strategy boards world ai |
| puzzle, board, cards | boards shapes controls |
| farm, life, story | world characters story strategy |
| your own rules and hero | engine controls fx |

More pages: `heroes` your own model as hero, wall jumps, ladders, rails, time trials · `flying` dogfights · `looks` art direction · `sky` time, weather, light · `shapes` boxes, props, lamps · `assets` searching, own files · `nav` walking there, crowds · `physics` · `audio` · `camera` · `match` rounds of several players · `online` · `testing` scripts and tests · `engine` view distance, own camera, shaders, CSS, plugins.

## How it works
- `play(g)` runs when a round starts and builds everything; the round ends with `g.win()` or `g.lose()`. More scenes: `scenes: { cave(g, params) {} }` and `g.go('cave', params)`. All timers, listeners and things of a scene vanish with it.
- **Everything is an entity**: `pos` (write to it to move it), `yaw`, `vel`, `hp`, `team`, `data`, `on(event)`, `hurt`, `dist`, `dirTo`, `remove`. Give it a `tag` and find it: `g.all('enemy')`, `g.near(hero, 8, 'enemy')`, `g.on('death', 'enemy', fn)`.
- **Places**: `[x, z]` rests on the ground, `[x, y, z]` is exact; an entity or vector works too. Metres, seconds, radians. `yaw` 0 looks along +Z, the camera's usual direction; then **+X is on the LEFT** of the picture, and yaw grows to the left.
- **Time**: `g.update(dt)` for rules (always 60 a second), `g.frame` for looks. `g.after(2, fn)`, `g.every(1, fn)`, `await g.wait(1)`, `g.tween(door.pos, { y: 3 }, 0.6)`. Never `setTimeout` or `Date.now`.
- **State**: `g.state` this round, `g.session` this visit, `g.save` for good. Not in variables outside `play`: they survive a restart.
- **Real voices**: `voice: 'nova'` on a character, or `cast: { Mira: 'nova', Radio: { voice: 'fenrir', as: 'radio' } }` in `game()`, and the build records every line they say in `g.say` (box) and `g.speak` (only heard). Twenty voices: **story**.
- **Library names pack themselves** when they stand in quotes in your code. Names put together while running go into `assets: ['tree_*']`.
- **More files**: `import { THREE, type Game } from 'geco'` and `export function town(g: Game) { … }`. Never type `g` as `any`: with `Game`, one check names every wrong option in all files at once, with the right ones. So do not look option lists up in advance; guess.
- Any part can be bypassed: `g.scene` and `THREE` are three.js (page `engine`).

## What makes it good
Any game looks decent here. That is not enough: a player must want to tell a friend about it.
1. **Its own idea.** One rule nobody expects, with consequences. Two or three systems that act on each other beat ten that do not.
2. **Its own face.** Pick a `look`, three colours and an accent for what matters. Build the ten things players look at most with `g.model` and `g.creature` in one style; use the library for the rest. Name places and people.
3. **Every action answers**: a move, an effect, a sound, a bit of camera. Hits stop time for a moment, pickups fly to you, doors creak.
4. **It grows.** Something new every minute or level: an enemy, a tool, a place, a twist. It teaches by playing, warns before it hurts, gets harder, and ends in a finale.
5. **It breathes.** Things move everywhere: wind, birds, smoke, people at work, weather that turns, music that follows the danger (`g.music.mood`).
6. **Frames, not floors.** At each important spot look at what the camera sees: a landmark ahead, something close, light from the side. Fill empty ground or make it smaller.
7. **Reasons to come back**: levels with stars, difficulty, records, unlocks, a second player.

## How to work
**Every call sends your whole conversation again**, so forty calls cost half of eighty, and what you print or read is paid for in every later call. Ask for everything you know you need in one command: several pages, several searches, several plays. Send a command and the Read of its picture in one message: they run in order. Write whole files, change many things between two checks. A sheet of pictures costs about 2,000 tokens.

1. Read the pages for your kind of game in one go. Decide idea, look, levels and finale before you type.
2. Write the whole game at once in a few files, with numbers in tables at the top. `./geco check` until it says "All good", then look at `./geco tour`.
3. **Then let fresh helpers polish it.** Your conversation is heavy by now; a helper's is empty, and its eyes are fresh. Write `games/my-game/NOTES.md` (ten lines: the idea, what is finished, what is weak) and start helpers with your Agent tool, one after the other, each with one job: *"Read GUIDE.md, run `./geco brief my-game`, then … Repair what you find. Answer in ten lines."*
   - A demanding player: plays every level, lists the fifteen weakest things in looks, feel and sound, repairs them.
   - A tester: tests that win and lose the whole game, difficulty (`play --auto`), the ending, reasons to come back.
   - A designer: title, menus, display, help and results on computer, phone, upright phone and TV; controller and touch.
4. Look at the last `tour` yourself, send back what does not convince you, then `./geco build my-game --out game.html`.
5. Done when `check` says "All good", a test wins the whole game, and you would be proud of every picture: title, play, phone, TV.
