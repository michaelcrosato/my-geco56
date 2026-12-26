# What goes round a finished game, all in one example
> Challenges, clips behind the title, numbers with sliders, texts for translators, loading words, the card for 52in1: a line or a table each in `game()`. Copy the lines you want; each works by itself, and a game without them pays nothing.

```ts
import { game, t, tune } from 'geco'
export const T = tune({ run: 7, hens: [7, 3, 20], shy: [3.2, 1, 6], seconds: [60, 20, 180, 5] })     // sliders on F2 while it runs; read T.run where it is used

game({
  title: 'Hen Hour', tagline: 'Seven hens, one pen, sixty seconds.', look: 'storybook', controls: ['sprint', 'jump'],
  menu: { howto: t`Hens run *away* from you. Walk round them, and they walk home.` },                 // a t before the backtick: this text can be translated
  page: { about: 'Drive seven hens into the pen before the sun goes down.', icon: 'chicken', color: '#c9722f' },
  loading: { tips: [t`Whoever runs scatters them.`, t`A hen in the pen stays there.`] },
  challenges: [                                                                                       // on the title, with cue, clock and records
    { id: 'one-hen', verb: 'escape', seconds: 12, goal: t`Drive one hen home`, params: { hens: 3 }, score: (g) => g.state.home, target: 1 },
    { id: 'five-hens', verb: 'solve', seconds: 45, goal: t`Five hens home by sunset`, score: (g) => g.state.home, target: 5, label: t`hens` },
  ],
  attract: [{ name: 'the pen', skip: 1, seconds: 9, shots: ['play', 'side'], caption: t`They run *away* from you`, play: (g, bot) => bot.goTo('hen') }],   // after ten quiet seconds on the title
  hub: { genre: 'Puzzle', tags: 'arcade, cozy', goal: 'Most hens in the pen', kind: 'most', seconds: 60, label: 'hens', play: ['parallel', 'ghost 2-4'] },   // rounds with others on 52in1.com
  dev: { 'All home': (g) => g.all('hen').forEach((hen) => hen.pos.set(0, 0, 14)) },                    // a button of your own beside the sliders
  *play(g, { hens = T.hens }) {                                                                        // *: every yield names a step of the loading screen
    const s = g.state; s.home = 0; yield t`Mowing the meadow`
    g.sky({ time: 'golden' }); g.plane({ size: [90, 0, 90], mat: 'grass_lawn' }); g.music({ style: 'folk' })
    const fence = g.model((m) => { m.paint('wood'); m.around(9, 3.6, (i) => { if (i < 4 || i > 5) { m.box(2.2, 0.14, 0.12).at(0, 0.7); m.box(0.16, 1, 0.16).at(1.2, 0.5) } }) }, { shape: 'mesh' })
    fence.put({ pos: [0, 14], tag: 'pen' }); const hero = g.character('ranger_f', { pos: [0, -9], control: true, speed: T.run })
    yield t`Waking the hens`
    for (let i = 0; i < hens; i++) {
      const hen = g.creature('chick', { pos: [g.range(-6, 6), g.range(-4, 4)], tall: 0.8, speed: 5, seed: i, tag: 'hen' })
      hen.update = () => {
        if (hen.dist([0, 14]) < 2.6) { s.home++; hen.update = () => {}; hen.move(null); hen.emote('cheer'); g.sfx('coin', { at: hen }); g.fx('sparkle', hen); if (s.home === hens) g.win({ best: { Time: g.time }, stats: { Hens: s.home } }) }
        else if (hen.dist(hero) < T.shy) hen.move(hero.dirTo(hen), true); else hen.move(null)
      }
    }
    if (g.challenge) return                                                                             // it has a goal and a clock of its own
    g.hud.goal(t`Drive the *hens* into the pen`, { at: g.find('pen'), value: () => `${s.home} / ${hens}` }); g.hud.timer('sun', { from: T.seconds, done: () => g.lose({ text: t`The fox came first.` }) })
  },
})
```

## What each line brings, and where more stands
| | by itself | page |
|---|---|---|
| `tune({ … })` | sliders on F2 and in the pause menu, kept on this machine, never counted in records | `dev` |
| `` t`…` `` | a list of all texts for translators, a language menu, plural forms with `t.n` | `words` |
| `challenges` | cards on the title, a large word, a fuse, how far one got, records, rounds in 52in1 | `challenges` |
| `attract` | clips while nobody touches the title. Without the line the levels and modes are shown | `attract` |
| `page` `loading` `yield` | icon, description, bar with words, percent, tips. `g.go(name, params, { card })`: a card between scenes | `page` |
| `hub` | rounds with other people in 52in1.com, over any line | `52in1` |
| `dev` | buttons of your own on the page of tools | `dev` |

- **Numbers**: `T.run` is read where it is used, each time. What only `play` reads counts from the next round on.
- **In a challenge, a clip, a round**: `g.challenge` and `g.attract.now` are set there. Leave out what only the whole game needs: `if (!g.challenge && !g.attract.now) await intro()`.
- **What counts** goes into `g.state` and is set to 0 as the scene begins; `score` reads it there.
- **Texts** in quotes in the usual places (`title`, `label`, `text`, `g.say` …) need no `t`; those with `${}` and those in HTML do.
- **Good challenges** take one glance: one thing to do, two steps from where one begins, a threat from the first second.

## The last round of work
```
./geco check my-game                                   "All good": also says which challenges can be made in time
./geco check my-game --lang en-XA                      texts without a t, texts that do not fit
./geco tour my-game --device desktop,phone             every screen; --clips: every clip
./geco play my-game --auto --each challenges           how far the computer gets
./geco hub my-game                                     every round in 52in1's own harness
./geco build my-game --out game.html                   the file, proved with real hands; --for 52in1: the package for the site
```
