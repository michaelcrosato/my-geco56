# Matches: rounds, points, sudden death, podium
> `g.match({ to: 3, round: (n, m) => m.place(spots, make) })` runs a party or versus game: countdown, who is still in, wins, rematch.

```ts
import { game } from 'geco'
const KINDS = ['panda', 'pig', 'penguin', 'frog'] as const
game({
  title: 'Tumble Top', look: 'candy', controls: ['dash', 'jump'], players: { max: 4, bots: true, online: true },
  menu: { picks: { animal: { label: 'Animal', items: KINDS.map((id) => ({ id, model: id })) } } },
  play(g) {
    g.sky({ time: 'afternoon' })
    let top = g.cylinder({ pos: [0, -1, 0], r: 9, h: 2, mat: '#ffd98a' })
    g.match({
      to: 3, seconds: 40,
      round(n, m) {
        top.scale.setScalar(1)
        m.place([[-5, -5], [5, 5], [5, -5], [-5, 5]], (p, at) => {
          const c = g.creature(p.data.animal ?? KINDS[p.index], { pos: at, physics: 'ball', mass: 60, control: p, camera: false })
          if (p.bot) g.bot(p, 'brawler', { skill: 0.4 + n * 0.1, middle: [0, 0] })
          return c
        })
        g.camera.follow(g.players.map((p) => p.entity!), 'group')
      },
      late: () => g.tween(top.scale, { x: 0.35, z: 0.35 }, 20),              // sudden death: the ground shrinks
    })
  },
})
```
- **The arena** is whatever everybody stands on when the round begins. Whoever falls off or lands on something else is out (`die()` is called), and the game says who pushed them. Several parts, or not found? `arena: entity`, `{ at, r }`, `{ at, size: [w, d] }`, `false`.
- **Those who are out** drift over the fight as clouds and blow (`out: 'cloud'`, with more than two players), or `'ghost'`, `'bet'`, `false`.
- **A round always ends**: after `seconds` comes `late`, then a ring of fire closes in.
- **A round ends** when one player (or team) is left. Default for "still in" is a living entity; say it yourself with `still: (p) => p.data.lives > 0`.
- **Points instead**: `still: false, points: 5` and `m.point(player)`; with `seconds` the leader wins when time is up.
- **Your own rule**: `m.end(player)`, or `m.end()` for a draw. `rounds: 5` plays exactly five; `to: 3` until someone has three.
- **Teams**: `team: (p) => p.index % 2 ? 'Blue' : 'Red'`; give bodies the same `team` so that they cannot hurt each other.
- `m.place` makes new bodies every round, so nothing has to be mended. Build the arena once, outside `round`, and only reset what changes.
- `m.running` is false during the countdown: check it before your own clocks and hazards. `m.time`, `m.left`, `m.wins(p)`, `m.points(p)`.
- Events on `g`: `round` (n), `point` (player, points), `roundover` (winner, n), `matchover` (winner).
- The end shows the winner in the round, then the result panel with "Again". `done: (winner) => …` replaces that.
