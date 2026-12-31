# geco56

A 3D game engine whose users are AI agents. An agent writes `games/<name>/main.ts`; geco56 turns it into **one self-contained HTML file** that runs offline on phones and computers, with touch, keyboard and mouse or controllers, for one player or several, on one screen or online.

```bash
./setup
```
```bash
./geco new my-game
```
```bash
./geco check my-game
```

`./setup` works on a clean machine: it brings its own Node and browser if there are none. Everything stays inside this folder. No graphics card is needed: without one the processor draws the pictures, and a check takes a minute or two instead of seconds.

- **Agents start with [GUIDE.md](GUIDE.md)**: one short page. `./geco docs` answers the rest: pages, every call with its options, questions in plain words.
- **What is inside**: landscapes in 22 biomes, up to eight kilometres wide and with a map, rooms, dungeons, cities and houses with an outside from letters, traffic, passers-by and police for those cities, 380 animated people and creatures, more creatures grown from a word, bodies of one's own from a few lines, vehicles and races, minds and crowds, combat, guns and stealth, missions, arenas, sieges, towns, gardens and endless runs, mirrors, monitors and portals, land that burns, freezes and grows back, cutscenes, more than 100 effects, music that follows the action, 1,600 sounds, 14 interface themes, online play without a server, and 4,700 free models, all searchable with `./geco find`.
- **An agent sees and plays its own game**: `./geco check` puts computer and phone on one picture and lists every problem with its fix; `./geco play` plays by script; `./geco test` proves the game can be finished.
- **Its own renderer on WebGPU**: every thing in one buffer on the card, which picks by itself what is seen and how finely; lamps by the hundred, light that bounces, mirrors, a sea of real waves, grass and sparks that the card grows and moves. On the same Mac it draws most of the example games faster than the engine did with three.js. Browsers without WebGPU get a plainer picture through WebGL2.
- **Open underneath**: three.js, Rapier physics, the graphics card and the page itself are all within reach, and any part can be replaced by a plugin (`./geco docs engine`).

## Is it better than no engine?

Five fresh Claude Opus 5.6 agents each built one game from one of [five briefs](eval/briefs), given only this engine, its tools and its guide. Five others had got the same briefs, an empty folder and the internet. Same model, same effort, no human help, and nobody saw another's work. The pictures show the five games of the last round, f2 (engine at commit 0de1618):

![Five games: survival horror, tower defence, kart racer, party brawler, action adventure](eval/results/f2/five-games.jpg)

**What a game costs to make** (with the engine / without):

| Game | Output tokens | All tokens | Cost | Minutes |
|---|---|---|---|---|
| Survival horror | **144k** / 378k | **18.3M** / 27.2M | **$9.40** / $17.50 | **42** / 75 |
| Tower defence | **109k** / 310k | **9.2M** / 12.9M | **$6.63** / $12.10 | **31** / 50 |
| Kart racer | **101k** / 348k | **6.5M** / 13.9M | **$6.01** / $13.25 | **23** / 53 |
| Party brawler | **119k** / 283k | **11.1M** / 8.3M | **$7.17** / $10.14 | **24** / 44 |
| Action adventure | **138k** / 297k | **15.1M** / 15.3M | **$8.67** / $12.91 | **36** / 54 |
| **Mean** | **122k** / 323k (−62 %) | **12.0M** / 15.5M (−22 %) | **$7.58** / $13.18 (−43 %) | **31** / 55 (−44 %) |

"All tokens" counts the whole conversation again with every call, most of it read cheaply from the cache. That is where the engine saves least, and the brawler used more than its counterpart. In round f1, one version of the engine earlier, the means were 105k output tokens, 8.5M in all and $6.17. Single runs swing that much; besides, two agents of the last round lost time to faults of the engine: a crash after "Continue", and flames that stayed invisible after a restart. Both are repaired.

**Which one is better?** Blind judges, again fresh agents, got both games of a pair without knowing where they came from. They played them for real, on a computer, a phone screen and with a controller, and named the one they would rather own. Votes for the engine come first, the mean scores from 1 to 10 are in brackets:

| Round | Survival horror | Tower defence | Kart racer | Party brawler | Action adventure |
|---|---|---|---|---|---|
| e1 | 0 : 2 (6.5 / 7.7) | 0 : 2 (7.4 / 7.8) | **2 : 0** (7.5 / 7.2) | 1 : 1 (7.3 / 7.6) | **2 : 0** (7.7 / 6.5) |
| e2 | 0 : 2 (7.2 / 7.7) | 0 : 2 (7.7 / 8.0) | **2 : 0** (7.8 / 7.5) | **2 : 0** (7.6 / 7.4) |  |
| e3 | 0 : 2 (7.3 / 8.0) | 1 : 1 (7.6 / 7.6) | **2 : 0** (7.9 / 7.4) | **2 : 0** (7.9 / 7.5) |  |
| e4 | 0 : 2 (7.3 / 7.7) | **2 : 0** (7.8 / 7.8) |  |  |  |
| e5 | 0 : 3 (7.4 / 7.9) |  |  |  |  |
| f1 | **3 : 0** (7.8 / 7.0) | **1 : 0** (8.0 / 7.4) |  |  |  |

How to read this:
- After a lost pair the engine was improved and that game was built again, always against the same game made without it. So the adventure and the racer won in their first round, the brawler in the second, tower defence in the fourth and horror only in the sixth.
- The games of round f2 were not judged blind. The agent that made the engine played and looked at all five, on every kind of screen.
- The two games judged in round f1, and the pictures above, were built once more from the agents' unchanged sources after small repairs to the engine. Since then the engine has got a renderer of its own; the shaders that three of the games in `eval/results/f2/source` had written themselves were translated for it, with a few lines around them. In round f1 two of the three tower defence judges were stopped before they had finished.
- There is one game without the engine for each brief.
- These games ran in Chrome on one computer. The tests of the engine also run on GitHub: without a graphics card, with that of a Mac, and in Firefox. Nobody has tried a game on a real phone, in Safari or with a real controller, nor online between two homes. Sound was measured, never heard.

Every number, verdict and reply is in [eval/results](eval/results), with the source of the last five games: `./geco build eval/results/f2/source/turbo-tides --out racer.html` makes the file. [eval/run.mjs](eval/run.mjs) and [eval/judge.mjs](eval/judge.mjs) repeat the whole thing. What is still open: [pipeline/notes/NEXT.md](pipeline/notes/NEXT.md).

## Layout
| | |
|---|---|
| `engine/` | the engine, TypeScript |
| `tools/` | the `geco` command |
| `assets/` | the library, with a catalogue of sources and licences |
| `docs/` | one page per topic |
| `examples/` | small games; `./geco new x --from towers` copies one. The largest is a place to run about in, with towers and houses to take along: `./geco docs playground` |
| `pipeline/` | how the library was made; only needed to rebuild it |
| `eval/` | how the engine is measured against agents working without it |
| `tests/` | `npm test`, or `./geco test --engine` on a machine without npm |

## Licences
The code is MIT. The library is CC0, public domain, MIT, Apache-2.0 or OFL (fonts), by Quaternius, Kay Lousberg, Kenney, Poly Haven, ambientCG, MakeHuman, Polygonal Mind, Mesh2Motion, Freesound's contributors, FreePD's composers and others. Most icons are by Lorc, Delapouite and others from [game-icons.net](https://game-icons.net) under CC BY 3.0, which asks for credit: the credits screen of a game names their authors, and the other sources it uses, by itself, so leave it in. Every source is listed in `assets/catalog/*.json`; [pipeline/README.md](pipeline/README.md) says how it was fetched.
