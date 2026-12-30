# Playing online
> `players: { max: 4, online: true }` adds "Play online" to the title: rooms with a four-letter code, a link and a QR code. Game code stays the same.

```ts
import { game } from 'geco'
game({
  title: 'Plate', controls: ['jump', 'dash'], players: { max: 4, bots: true, online: true },
  play(g) {
    g.cylinder({ pos: [0, -0.5, 0], r: 12, h: 1, mat: 'tan' })
    for (const p of g.players) {
      const e = p.entity = g.ball({ pos: [p.index * 3 - 4, 1, 0], r: 0.8, mat: p.color, body: 'dynamic', tag: 'ball' })
      e.update = () => { e.vel.addScaledVector(p.input.dir, 0.4); if (p.input.pressed('dash')) e.vel.addScaledVector(p.input.dir, 9) }
      p.think = () => p.input.set({ dir: e.dirTo(g.nearest(e, 'ball', 30, e) ?? [0, 0]), press: g.chance(0.02) ? ['dash'] : [] })
    }
    g.camera.follow(g.all('ball'), 'group')   // or g.player.entity: everyone sees their own
  },
})
```

Every machine runs the whole game from the same input and seed. Only button presses travel, so a thousand physics boxes cost nothing extra. It also means that **the rules must come out the same everywhere**.

## What the game does
- One character for each of `g.players`, moved by that `p.input`. The computer plays the empty places, and those of people who leave, with `p.think` or `g.bot(p, 'brawler')`.
- `g.player` is the person at this device, another one on every machine: for the camera and the HUD, never for rules.
- Everything a round needs is made in `play(g)`.

## Test it
`./geco net <game> [--players 3] [--ping 80] [--loss 2] [--seconds 40]` plays the game with itself on machines that differ in screen, quality, frame rate, device and view; it answers questions, restarts, lets one leave, one join late and the host vanish, and compares every step. If they drift apart it names what differed first and the line that did it. Run it before you ship.

## What pulls machines apart
| Instead of | write |
|---|---|
| `Date.now()`, `performance.now()`, `setTimeout` | `g.time`, `g.after`, `g.every`, `await g.wait()` |
| changing entities in `g.frame()` | `g.update()`, `e.update`, timers, events; only for the eye: `e.object` |
| `g.range`, `g.pick`, `g.chance` in `g.frame()` | `Math.random()` there; it has its own source |
| `g.player`, `g.input`, `g.camera` in a rule | `p.input`, and `p.input.dir`, `yaw`, `pitch` |
| screen size, quality or touch in a rule | nothing: rules cannot know the device |
| `e.object.position`, `hero.part('right')` in a rule | `e.pos`, `e.local(0.4, 1.2, 0.3)`: pictures lie between two steps |
| `let wave = 0` outside `play` | `g.state.wave`, or a variable inside `play` |
| `button.onclick = () => buy()` | `button.onclick = () => g.net.send('buy', 'sword')` |

`g.menu`, `g.ask`, `g.say`, `g.report` and `g.shop` are safe: the answer reaches everyone on the same step. Pass `player` to say who is asked; otherwise the host decides, and shops.

## Your own buttons and screens
```ts
g.on('buy', (player, what) => { if (player.data.gold >= 5) player.data.gold -= 5 })             // runs everywhere, same step
button.onclick = () => g.net.send('buy', 'sword')                                              // works offline too
const card = await g.net.choose(player, (done) => { draw(done); return () => remove() })       // your own screen, on one device
```

## People come and go
Someone who joins a running game runs through what they missed in a second or two, then takes a computer player's place. Without computer players: `g.on('join', (p) => spawn(p))`, or they watch until the next scene. When someone leaves, `p.bot` becomes true and `p.think` takes over; `g.on('leave', (p) => …)` tells you. If the host goes, the next player leads on.

Whoever loses the network, or whose phone sleeps, comes back by themselves: into the running round, in their old place, or into the lobby if it has ended. A host who is silent for three seconds is replaced and comes back as a guest; while a scene is being built there is more time. So a step or picture that takes seconds costs the host the lead: `./geco net` then says `new host`.

`players:` also takes `leave: 'remove'` (their character disappears), `late: false` (nobody joins a running game), `relay`, `ice`.

Scene parameters, `g.session`, `g.save` and `player.data` travel along: keep plain values in them. Online everybody reads the host's `g.save`, and only the host keeps what is written to it.

## Your own lobby
The built-in one offers `menu.modes`, `menu.levels` and `menu.picks`. To make your own:

| | |
|---|---|
| `await g.net.create()` | opens a room, gives the code |
| `await g.net.join('KJFB')` | false if it failed; `g.net.why` tells the player |
| `g.net.people` | `{ name, me, host, ready, seats, away, ping, data }` |
| `g.net.name = 'Ann'` `g.net.ready()` `g.net.bring({ car: 'taxi' })` | about this device; `bring` becomes `player.data` |
| `g.net.start('play', { map: 2 })` | host only, starts for everyone |
| `g.net.status` `.host` `.code` `.link` `.ping` `.delay` | what is going on |
| `g.net.watch((what, who) => redraw())` `g.net.leave()` | news; out |

## Phones as controllers
At a web address, *Play online* on a computer offers "Phones as controllers": phones that scan the code show your touch buttons and steer the menus. Without online play: `await g.net.openPads()`, then show players `g.net.pads.link`.

## Connection
Players connect directly; free public services introduce them with sealed messages. Only typed names and input are sent. Where networks forbid direct lines, those services carry the game, half a second late. For a popular game: `node tools/relay.mjs` on any server, and `relay: 'wss://your.server'`. Without internet: `node tools/relay.mjs games/x/dist/x.html` serves both to everyone in the house.

## Pitfalls
- Actions show 60 to 120 ms after the press, plus the ping. Start wind-ups and effects at once; avoid games won by single frames.
- Opened from a file there is no link or QR code: everyone opens the same file and types the code.
- Everybody needs the same version.
- The pause menu does not stop an online game.
