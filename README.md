# Geco

A 3D game engine whose users are AI agents. An agent writes `games/<name>/main.ts`; Geco turns it into **one self-contained HTML file** that runs offline on phones, computers and TVs, with touch, keyboard and mouse, controllers or a remote, for one player or several, on one screen or online.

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
- **What is inside**: landscapes in 22 biomes, rooms, dungeons and cities from letters, 370 animated characters, creatures grown from a word, vehicles and races, minds and crowds, combat and guns, grids and tower defence, cutscenes, 93 effects, music that follows the action, 1,600 sounds, 14 interface themes, online play without a server, and 4,300 free models, all searchable with `./geco find`.
- **An agent sees and plays its own game**: `./geco check` puts computer, phone and TV on one picture and lists every problem with its fix; `./geco play` plays by script; `./geco test` proves the game can be finished.
- **Open underneath**: three.js, Rapier physics, WebGL2 and the page itself are all within reach, and any part can be replaced by a plugin (`./geco docs engine`).

## Layout
| | |
|---|---|
| `engine/` | the engine, TypeScript |
| `tools/` | the `geco` command |
| `assets/` | the library, with a catalogue of sources and licences |
| `docs/` | one page per topic |
| `examples/` | small games; `./geco new x --from towers` copies one |
| `pipeline/` | how the library was made; only needed to rebuild it |
| `eval/` | how the engine is measured against agents working without it |
| `tests/` | `npm test`, or `./geco test --engine` on a machine without npm |

## Licences
The code is MIT. The library is CC0, public domain, MIT, Apache-2.0 or OFL (fonts), by Quaternius, Kay Lousberg, Kenney, Poly Haven, ambientCG, Freesound's contributors, FreePD's composers and others: every source is listed in `assets/catalog/*.json`, and the credits screen of a game names those it uses.
